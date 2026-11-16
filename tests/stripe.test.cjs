const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const Stripe = require("stripe");

// Exécute le vrai code TypeScript sans Next ni accès réseau/base de production.
function load(file, mocks = {}) {
  const filename = path.resolve(__dirname, "..", file);
  const source = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  const localRequire = (name) => {
    if (name === "server-only") return {};
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name.startsWith("@/")) return load(`${name.slice(2)}.ts`, mocks);
    return require(name);
  };
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename })(localRequire, module, module.exports);
  return module.exports;
}

const tableNames = ["stripePayments", "stripeAccounts", "enrollments", "subscriptions", "organizations", "courses", "auditLog"];
const schema = Object.fromEntries(tableNames.map((name) => [name, new Proxy({ name }, { get: (obj, key) => key === "name" ? obj.name : { table: name, key } })]));
const orm = {
  eq: (column, value) => (row) => row[column.key] === value,
  ne: (column, value) => (row) => row[column.key] !== value,
  and: (...parts) => (row) => parts.every((part) => part(row)),
};

function database(seed) {
  let state = Object.fromEntries(tableNames.map((name) => [name, structuredClone(seed[name] ?? [])]));
  let queue = Promise.resolve();
  const db = {
    rows: (table) => state[table],
    select(projection) {
      let table, filter = () => true, limit = Infinity;
      const q = {
        from(t) { table = t.name; return q; }, where(f) { filter = f; return q; },
        for() { return q; }, limit(n) { limit = n; return q; },
        then(resolve, reject) {
          return Promise.resolve().then(() => state[table].filter(filter).slice(0, limit).map((r) => projection ? Object.fromEntries(Object.entries(projection).map(([k, c]) => [k, r[c.key]])) : { ...r })).then(resolve, reject);
        },
      };
      return q;
    },
    update(t) { return { set: (patch) => ({ where: async (filter) => { state[t.name].filter(filter).forEach((row) => Object.assign(row, patch)); } }) }; },
    insert(t) { return { values(value) {
      let duplicate;
      const q = {
        onDuplicateKeyUpdate({ set }) { duplicate = set; return q; },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            const existing = state[t.name].find((r) => t.name === "stripePayments" ? r.targetId === value.targetId : t.name === "enrollments" ? r.userId === value.userId && r.courseId === value.courseId : false);
            if (existing && duplicate) Object.assign(existing, duplicate);
            else state[t.name].push({ id: "new-id", createdAt: new Date(), status: t.name === "enrollments" ? "PENDING" : "pending", attempt: 0, ...value });
          }).then(resolve, reject);
        },
      }; return q;
    } }; },
    transaction(fn) {
      const run = queue.then(async () => {
        const before = structuredClone(state);
        try { return await fn(db); } catch (e) { state = before; throw e; }
      });
      queue = run.catch(() => {});
      return run;
    },
  };
  return db;
}

function fixture(overrides = {}) {
  const order = { targetId: "enrollment-1", kind: "course", orgId: "org-1", userId: "student-1", accountId: "acct_org", amount: 99, currency: "EUR", status: "pending", sessionId: "cs_1", attempt: 0, title: "Cours", email: "student@example.test", ...overrides.order };
  const session = { id: "cs_1", metadata: { aidarasa_target: order.targetId, kind: order.kind }, amount_total: 9900, currency: "eur", status: "complete", payment_status: "paid", customer: "cus_1", subscription: null, payment_intent: "pi_1", ...overrides.session };
  const db = database({
    stripePayments: [order],
    enrollments: [{ id: "enrollment-1", userId: "student-1", courseId: "course-1", status: "PENDING", ...overrides.enrollment }],
    subscriptions: overrides.local ? [overrides.local] : [],
    organizations: [{ id: "org-1", status: "ACTIVE" }],
    courses: [{ id: "course-1", orgId: "org-1", title: "Cours", isPublished: true, contentJson: { price: 99, currency: "EUR" } }],
    stripeAccounts: [{ orgId: "org-1", accountId: "acct_org" }],
  });
  const calls = [];
  const api = {
    checkout: { sessions: {
      retrieve: async (...args) => { calls.push(args); return session; },
      list: async () => ({ data: [session] }),
      create: async (params, options) => { calls.push({ params, options }); return { id: "cs_new", url: "https://checkout.stripe.com/pay/test" }; },
    } },
    subscriptions: { retrieve: async () => overrides.remote },
    accounts: { retrieve: async () => ({ charges_enabled: true, payouts_enabled: true, capabilities: { transfers: "active" } }) },
    paymentIntents: { retrieve: async () => ({ id: "pi_1", amount: 9900, currency: "eur", status: "succeeded", application_fee_amount: 990, transfer_data: { destination: "acct_org" }, ...overrides.intent }) },
    charges: { retrieve: async () => ({ id: "ch_1", refunded: true, payment_intent: "pi_1" }) },
  };
  const mocks = { "drizzle-orm": orm, "@/lib/db": { getDb: () => db, schema }, "@/lib/stripe": { stripe: () => api } };
  const fulfillment = load("lib/stripe-fulfillment.ts", mocks);
  return { db, session, api, calls, mocks, ...fulfillment };
}

test("montants EUR/USD en centimes, XOF sans décimales ; rejeter valeurs invalides", () => {
  const { stripeAmount } = load("lib/stripe-money.ts");
  assert.equal(stripeAmount(99, "EUR"), 9900);
  assert.equal(stripeAmount(19.95, "usd"), 1995);
  assert.equal(stripeAmount(25000, "XOF"), 25000);
  for (const [amount, currency] of [[0, "EUR"], [-10, "EUR"], [NaN, "EUR"], [Infinity, "USD"], [100, "XYZ"], [1e20, "EUR"]]) assert.throws(() => stripeAmount(amount, currency));
});

test("un Checkout payé ouvre l'inscription une seule fois même lors de livraisons concurrentes", async () => {
  const f = fixture();
  await Promise.all([f.fulfillCheckout("cs_1", "acct_org"), f.fulfillCheckout("cs_1", "acct_org")]);
  assert.equal(f.db.rows("enrollments")[0].status, "APPROVED");
  assert.ok(f.db.rows("enrollments")[0].paymentConfirmedAt);
  assert.equal(f.db.rows("stripePayments")[0].status, "paid");
  assert.equal(f.db.rows("auditLog").length, 1);
  assert.deepEqual(f.calls[0], ["cs_1", {}, { stripeAccount: "acct_org" }]);
});

test("un Checkout terminé mais impayé ne donne aucun accès", async () => {
  const f = fixture({ session: { payment_status: "unpaid" } });
  await f.fulfillCheckout("cs_1", "acct_org");
  assert.equal(f.db.rows("enrollments")[0].status, "PENDING");
  assert.equal(f.db.rows("stripePayments")[0].status, "pending");
});

test("un retour sur une session ouverte ne vaut pas paiement", async () => {
  const f = fixture({ session: { status: "open" } });
  await f.fulfillCheckout("cs_1", "acct_org");
  assert.equal(f.db.rows("enrollments")[0].status, "PENDING");
});

for (const [name, overrides, account] of [
  ["mauvais compte connecté", {}, "acct_intruder"],
  ["montant falsifié", { session: { amount_total: 100 } }, "acct_org"],
  ["mauvaise devise", { session: { currency: "usd" } }, "acct_org"],
]) test(`refuser ${name} sans modifier l'inscription`, async () => {
  const f = fixture(overrides);
  await assert.rejects(f.fulfillCheckout("cs_1", account));
  assert.equal(f.db.rows("enrollments")[0].status, "PENDING");
  assert.equal(f.db.rows("auditLog").length, 0);
});

test("une révocation administrative ne se rouvre pas après un paiement tardif", async () => {
  const f = fixture({ enrollment: { status: "REVOKED" } });
  await f.fulfillCheckout("cs_1", "acct_org");
  assert.equal(f.db.rows("enrollments")[0].status, "REVOKED");
  assert.equal(f.db.rows("stripePayments")[0].status, "paid");
});

test("remboursement reçu avant Checkout : paiement rapproché puis accès révoqué", async () => {
  const f = fixture();
  await f.handleStripeEvent({ type: "charge.refunded", account: "acct_org", data: { object: { id: "ch_1" } } });
  await f.fulfillCheckout("cs_1", "acct_org");
  assert.equal(f.db.rows("stripePayments")[0].status, "refunded");
  assert.equal(f.db.rows("enrollments")[0].status, "REVOKED");
  assert.equal(f.db.rows("enrollments")[0].paymentConfirmedAt, null);
});

test("échec différé puis succès confirmé : aucun accès avant la confirmation", async () => {
  const f = fixture({ session: { payment_status: "unpaid" } });
  await f.handleStripeEvent({ type: "checkout.session.async_payment_failed", account: "acct_org", data: { object: { id: "cs_1" } } });
  assert.equal(f.db.rows("stripePayments")[0].status, "failed");
  assert.equal(f.db.rows("enrollments")[0].status, "PENDING");
  f.session.payment_status = "paid";
  await f.fulfillCheckout("cs_1", "acct_org");
  assert.equal(f.db.rows("enrollments")[0].status, "APPROVED");
});

function recurring(overrides = {}) {
  const end = Math.floor(Date.now() / 1000) + 30 * 86400;
  return fixture({
    order: { kind: "subscription", accountId: null, ...overrides.order },
    session: { subscription: "sub_1", ...overrides.session },
    local: { id: "enrollment-1", orgId: "org-1", period: "monthly", status: "PENDING", expiresAt: null, startedAt: null, ...overrides.local },
    remote: { id: "sub_1", metadata: { aidarasa_target: "enrollment-1", kind: "subscription" }, status: "active", customer: "cus_1", latest_invoice: { status: "paid" }, start_date: Math.floor(Date.now() / 1000), items: { data: [{ quantity: 1, current_period_end: end, price: { unit_amount: 9900, currency: "eur" } }] }, ...overrides.remote },
  });
}

test("facture payée reçue avant Checkout : activer avec l'échéance Stripe", async () => {
  const f = recurring();
  await f.syncSubscription("sub_1");
  const sub = f.db.rows("subscriptions")[0];
  assert.equal(sub.status, "ACTIVE");
  assert.ok(sub.expiresAt > new Date());
  assert.equal(f.db.rows("stripePayments")[0].customerId, "cus_1");
});

test("un renouvellement impayé n'étend jamais l'échéance", async () => {
  const expired = new Date(Date.now() - 1000);
  const f = recurring({ local: { status: "ACTIVE", expiresAt: expired }, remote: { status: "past_due", latest_invoice: { status: "open" } } });
  await f.syncSubscription("sub_1");
  assert.equal(f.db.rows("subscriptions")[0].status, "EXPIRED");
  assert.equal(f.db.rows("subscriptions")[0].expiresAt.getTime(), expired.getTime());
});

test("un ancien événement ne réactive pas un abonnement résilié dans Stripe", async () => {
  const f = recurring({ local: { status: "ACTIVE" }, remote: { status: "canceled" } });
  await f.handleStripeEvent({ type: "customer.subscription.updated", data: { object: { id: "sub_1", status: "active" } } });
  assert.equal(f.db.rows("subscriptions")[0].status, "CANCELLED");
});

test("une licence à vie payée reste sans date d'expiration", async () => {
  const f = recurring({ local: { period: "lifetime" }, session: { subscription: null } });
  await f.fulfillCheckout("cs_1", null);
  assert.equal(f.db.rows("subscriptions")[0].status, "ACTIVE");
  assert.equal(f.db.rows("subscriptions")[0].expiresAt, null);
});

test("webhook : vérifier le corps brut, rejeter signature absente/falsifiée et mauvais périmètre", async () => {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_platform";
  process.env.STRIPE_CONNECT_WEBHOOK_SECRET = "whsec_test_connect";
  const sdk = new Stripe("sk_test_placeholder");
  let processed = 0;
  const { POST } = load("app/api/stripe/webhook/route.ts", {
    "@/lib/db": { isDbConfigured: () => true },
    "@/lib/stripe": { stripe: () => sdk, stripeConfigured: () => true },
    "@/lib/stripe-fulfillment": { handleStripeEvent: async () => { processed++; } },
  });
  const payload = JSON.stringify({ id: "evt_1", type: "checkout.session.completed", data: { object: {} } });
  const request = (body, signature) => new Request("https://example.test/api/stripe/webhook", { method: "POST", body, headers: signature ? { "stripe-signature": signature } : {} });
  const sign = (secret) => sdk.webhooks.generateTestHeaderString({ payload, secret });
  assert.equal((await POST(request(payload))).status, 400);
  assert.equal((await POST(request(payload + " ", sign(process.env.STRIPE_WEBHOOK_SECRET)))).status, 400);
  assert.equal((await POST(request(payload, sign(process.env.STRIPE_CONNECT_WEBHOOK_SECRET)))).status, 400);
  assert.equal((await POST(request(payload, sign(process.env.STRIPE_WEBHOOK_SECRET)))).status, 200);
  assert.equal(processed, 1);
});

test("Checkout : montant navigateur ignoré, charge directe et session ouverte réutilisée", async () => {
  const f = fixture({ session: { status: "expired", payment_status: "unpaid" } });
  class PaymentError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
  const { POST } = load("app/api/stripe/checkout/route.ts", {
    ...f.mocks,
    "@/lib/auth": { requireUser: async () => ({ id: "student-1", email: "student@example.test", role: "STUDENT" }) },
    "@/lib/rate-limit": { rateLimit: () => true },
    "@/lib/stripe": { stripe: () => f.api, PaymentError, paymentOrigin: () => "https://example.test", checkPaymentOrigin: () => {}, paymentError: (e) => Response.json({ error: e.message }, { status: e.status ?? 500 }) },
  });
  const request = () => new Request("https://example.test/api/stripe/checkout", { method: "POST", body: JSON.stringify({ kind: "course", courseId: "course-1", amount: 1, accountId: "acct_intruder" }) });
  const res = await POST(request());
  assert.equal(res.status, 200, JSON.stringify(await res.json()));
  const created = f.calls.find((c) => c.params);
  assert.equal(created.params.line_items[0].price_data.unit_amount, 9900);
  assert.equal(created.options.stripeAccount, "acct_org");
  assert.equal(created.options.idempotencyKey, "aidarasa-checkout-enrollment-1-1");
  f.session.id = "cs_new"; f.session.status = "open"; f.session.url = "https://checkout.stripe.com/pay/test";
  const retry = await POST(request());
  assert.equal(retry.status, 200);
  assert.equal(f.calls.filter((c) => c.params).length, 1);
});

test("refuser une origine étrangère et une URL de production non HTTPS", () => {
  const config = load("lib/stripe.ts", { "@/lib/auth": { AuthError: class extends Error {} } });
  process.env.NEXT_PUBLIC_APP_URL = "https://example.test";
  assert.doesNotThrow(() => config.checkPaymentOrigin(new Request("https://example.test", { headers: { origin: "https://example.test" } })));
  assert.throws(() => config.checkPaymentOrigin(new Request("https://example.test", { headers: { origin: "https://evil.test" } })));
  assert.throws(() => config.checkPaymentOrigin(new Request("https://example.test")));
  process.env.NEXT_PUBLIC_APP_URL = "http://example.test";
  assert.throws(() => config.paymentOrigin());
});

test("un étudiant ne peut pas consulter le paiement d'un autre", async () => {
  const f = fixture();
  let fulfillmentCalled = false;
  class PaymentError extends Error { constructor(message, status) { super(message); this.status = status; } }
  const { POST } = load("app/api/stripe/status/route.ts", {
    ...f.mocks,
    "@/lib/auth": { requireUser: async () => ({ id: "another-student", role: "STUDENT", orgId: "org-1" }) },
    "@/lib/rate-limit": { rateLimit: () => true },
    "@/lib/stripe": { checkPaymentOrigin: () => {}, PaymentError, paymentError: (e) => Response.json({}, { status: e.status }) },
    "@/lib/stripe-fulfillment": { fulfillCheckout: async () => { fulfillmentCalled = true; } },
  });
  const res = await POST(new Request("https://example.test", { method: "POST", body: JSON.stringify({ target: "enrollment-1" }) }));
  assert.equal(res.status, 404);
  assert.equal(fulfillmentCalled, false);
});

test("un organisme ne peut pas régler l'abonnement d'un autre", async () => {
  const f = recurring();
  class PaymentError extends Error { constructor(message, status) { super(message); this.status = status; } }
  const { POST } = load("app/api/stripe/checkout/route.ts", {
    ...f.mocks,
    "@/lib/auth": { requireUser: async () => ({ id: "pro-2", role: "PRO_ADMIN", orgId: "org-2", organization: { status: "ACTIVE" } }) },
    "@/lib/rate-limit": { rateLimit: () => true },
    "@/lib/stripe": { stripe: () => f.api, checkPaymentOrigin: () => {}, PaymentError, paymentError: (e) => Response.json({}, { status: e.status }) },
  });
  const res = await POST(new Request("https://example.test", { method: "POST", body: JSON.stringify({ kind: "subscription", subscriptionId: "enrollment-1" }) }));
  assert.equal(res.status, 409);
  assert.equal(f.calls.length, 0);
});

test("un échec de traitement webhook renvoie 500 pour permettre la reprise Stripe", async () => {
  const sdk = new Stripe("sk_test_placeholder");
  const { POST } = load("app/api/stripe/webhook/route.ts", {
    "@/lib/db": { isDbConfigured: () => true },
    "@/lib/stripe": { stripe: () => sdk, stripeConfigured: () => true },
    "@/lib/stripe-fulfillment": { handleStripeEvent: async () => { throw new Error("Temporary database failure"); } },
  });
  const payload = JSON.stringify({ id: "evt_retry", type: "invoice.paid", data: { object: {} } });
  const signature = sdk.webhooks.generateTestHeaderString({ payload, secret: process.env.STRIPE_WEBHOOK_SECRET });
  const res = await POST(new Request("https://example.test", { method: "POST", body: payload, headers: { "stripe-signature": signature } }));
  assert.equal(res.status, 500);
});

test("aucune commission AI Darasa : prix intégral à l'organisme en EUR, USD et XOF", () => {
  const { courseSettlement } = load("lib/stripe-money.ts");
  assert.deepEqual(courseSettlement(100, "EUR"), { total: 10000, commission: 0, organization: 10000 });
  assert.deepEqual(courseSettlement(19.95, "USD"), { total: 1995, commission: 0, organization: 1995 });
  assert.deepEqual(courseSettlement(25000, "XOF"), { total: 25000, commission: 0, organization: 25000 });
  for (const currency of ["EUR", "USD", "XOF"]) {
    for (const amount of [1, 9, 99, 100, 9999]) {
      const result = courseSettlement(amount, currency);
      assert.equal(result.commission + result.organization, result.total);
    }
  }
});

function checkoutHandler(f, me = { id: "student-1", email: "student@example.test", role: "STUDENT" }) {
  class PaymentError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
  return load("app/api/stripe/checkout/route.ts", {
    ...f.mocks,
    "@/lib/auth": { requireUser: async () => me },
    "@/lib/rate-limit": { rateLimit: () => true },
    "@/lib/stripe": { stripe: () => f.api, PaymentError, paymentOrigin: () => "https://example.test", checkPaymentOrigin: () => {}, paymentError: (e) => Response.json({ error: e.message }, { status: e.status ?? 500 }) },
  }).POST;
}

test("nouvelle formation : encaissement plateforme, destination serveur et commission non modifiables par l'étudiant", async () => {
  const f = fixture();
  f.db.rows("stripePayments").length = 0;
  const post = checkoutHandler(f);
  const response = await post(new Request("https://example.test", { method: "POST", body: JSON.stringify({ kind: "course", courseId: "course-1", amount: 1, commission: 990, destinationAccountId: "acct_intruder" }) }));
  assert.equal(response.status, 200, JSON.stringify(await response.json()));
  const create = f.calls.find(c => c.params);
  assert.equal(create.options.stripeAccount, undefined);
  assert.equal(create.params.payment_intent_data.application_fee_amount, undefined);
  assert.deepEqual(create.params.payment_intent_data.transfer_data, { destination: "acct_org" });
  assert.equal(create.params.payment_intent_data.on_behalf_of, undefined);
  assert.equal(f.db.rows("stripePayments")[0].accountId, null);
  assert.equal(f.db.rows("stripePayments")[0].destinationAccountId, "acct_org");
  assert.equal(f.db.rows("stripePayments")[0].applicationFeeAmount, 0);
});

test("refuser le paiement si les transferts du bénéficiaire ne sont pas actifs", async () => {
  const f = fixture();
  f.api.accounts.retrieve = async () => ({ payouts_enabled: true, capabilities: { transfers: "pending" } });
  const response = await checkoutHandler(f)(new Request("https://example.test", { method: "POST", body: JSON.stringify({ kind: "course", courseId: "course-1" }) }));
  assert.equal(response.status, 409);
  assert.equal(f.calls.length, 0);
});

for (const fee of [null, 0]) test(`paiement sans commission (${fee}) : ouvrir le cours une seule fois et journaliser le prix intégral`, async () => {
  const f = fixture({ order: { accountId: null, destinationAccountId: "acct_org", applicationFeeAmount: 0 }, intent: { application_fee_amount: fee } });
  await Promise.all([f.fulfillCheckout("cs_1", null), f.fulfillCheckout("cs_1", null)]);
  assert.equal(f.db.rows("enrollments")[0].status, "APPROVED");
  assert.ok(f.db.rows("enrollments")[0].paymentConfirmedAt);
  assert.equal(f.db.rows("auditLog").length, 1);
  assert.equal(f.db.rows("auditLog")[0].metadata.commissionMinor, 0);
  assert.equal(f.db.rows("auditLog")[0].metadata.organizationMinor, 9900);
});

test("refuser une commission prélevée sur une commande sans commission", async () => {
  const f = fixture({ order: { accountId: null, destinationAccountId: "acct_org", applicationFeeAmount: 0 } });
  await assert.rejects(f.fulfillCheckout("cs_1", null));
  assert.equal(f.db.rows("enrollments")[0].status, "PENDING");
  assert.equal(f.db.rows("auditLog").length, 0);
});

test("ancienne commande : conserver la commission enregistrée lors d'une reprise", async () => {
  const f = fixture({ order: { accountId: null, destinationAccountId: "acct_org", applicationFeeAmount: 990 }, session: { status: "expired" } });
  const response = await checkoutHandler(f)(new Request("https://example.test", { method: "POST", body: JSON.stringify({ kind: "course", courseId: "course-1" }) }));
  assert.equal(response.status, 200, JSON.stringify(await response.json()));
  assert.equal(f.calls.find(c => c.params).params.payment_intent_data.application_fee_amount, 990);
  assert.equal(f.db.rows("stripePayments")[0].applicationFeeAmount, 990);
});

test("ancienne commande avec commission confirmée : ouvrir le cours et journaliser la répartition", async () => {
  const f = fixture({ order: { accountId: null, destinationAccountId: "acct_org", applicationFeeAmount: 990 } });
  await Promise.all([f.fulfillCheckout("cs_1", null), f.fulfillCheckout("cs_1", null)]);
  assert.equal(f.db.rows("enrollments")[0].status, "APPROVED");
  assert.equal(f.db.rows("auditLog").length, 1);
  assert.equal(f.db.rows("auditLog")[0].metadata.commissionMinor, 990);
  assert.equal(f.db.rows("auditLog")[0].metadata.organizationMinor, 8910);
  assert.deepEqual(f.calls[0], ["cs_1", {}, {}]);
});

for (const [name, intent] of [
  ["bénéficiaire", { transfer_data: { destination: "acct_intruder" } }],
  ["commission", { application_fee_amount: 0 }],
  ["statut", { status: "processing" }],
]) test(`refuser une répartition dont le ${name} ne correspond pas à la commande`, async () => {
  const f = fixture({ order: { accountId: null, destinationAccountId: "acct_org", applicationFeeAmount: 990 }, intent });
  await assert.rejects(f.fulfillCheckout("cs_1", null));
  assert.equal(f.db.rows("enrollments")[0].status, "PENDING");
});

test("remboursement d'une destination charge : accès révoqué et ancien webhook incapable de le rouvrir", async () => {
  const f = fixture({ order: { accountId: null, destinationAccountId: "acct_org", applicationFeeAmount: 990 } });
  await f.handleStripeEvent({ type: "charge.refunded", data: { object: { id: "ch_1" } } });
  await f.fulfillCheckout("cs_1", null);
  assert.equal(f.db.rows("stripePayments")[0].status, "refunded");
  assert.equal(f.db.rows("enrollments")[0].status, "REVOKED");
});

for (const period of ["monthly", "lifetime"]) test(`abonnement ${period} : pas de reversement ni commission de formation`, async () => {
  const f = recurring({ local: { period, amount: 99, currency: "EUR", plan: "pro" }, session: { status: "expired", subscription: null } });
  const post = checkoutHandler(f, { id: "pro-1", email: "pro@example.test", role: "PRO_ADMIN", orgId: "org-1", organization: { status: "ACTIVE" } });
  const response = await post(new Request("https://example.test", { method: "POST", body: JSON.stringify({ kind: "subscription", subscriptionId: "enrollment-1" }) }));
  assert.equal(response.status, 200, JSON.stringify(await response.json()));
  const create = f.calls.find(c => c.params);
  assert.equal(create.params.payment_intent_data?.transfer_data, undefined);
  assert.equal(create.params.payment_intent_data?.application_fee_amount, undefined);
  assert.equal(create.options.stripeAccount, undefined);
});
