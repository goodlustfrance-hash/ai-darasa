import {
  boolean,
  char,
  customType,
  index,
  int,
  json,
  longtext,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varbinary,
  varchar,
} from "drizzle-orm/mysql-core";

/** LONGBLOB — jusqu'à 4 Go, rendu tel quel par mysql2 sous forme de Buffer. */
const longblob = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "longblob",
});

// ============================================================
// AI Darasa — Schéma MySQL (Hostinger Cloud) via Drizzle ORM
//
// Points clés de sécurité :
//  - Aucun mot de passe en clair : uniquement des empreintes bcrypt
//  - Sessions par jeton opaque haché, révocables et expirables
//  - Comptes en attente de validation par défaut (statut PENDING)
//  - Clés API chiffrées au repos (AES-256-GCM, voir lib/crypto.ts)
//  - Journal d'audit de toutes les décisions de validation
// ============================================================

const id = () =>
  char("id", { length: 36 })
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const fk = (col: string) => char(col, { length: 36 });

// ---------- Organisations (clients PRO, marque blanche) ----------

export const organizations = mysqlTable(
  "organizations",
  {
    id:             id(),
    name:           text("name").notNull(),
    slug:           varchar("slug", { length: 100 }).notNull(),
    logoUrl:        text("logo_url"),
    primaryColor:   text("primary_color").notNull().default("#8b5cf6"),
    secondaryColor: text("secondary_color").notNull().default("#06b6d4"),
    domain:         text("domain"),
    // Coordonnées de l'organisme — facultatives. L'adresse de contact sert
    // aussi de secours pour les notifications : sans elle, une organisation
    // dont l'Admin PRO a supprimé son compte n'était plus joignable du tout.
    address:        text("address"),
    country:        varchar("country", { length: 80 }),
    phone:          varchar("phone", { length: 40 }),
    contactEmail:   varchar("contact_email", { length: 255 }),
    /**
     * Plafond de formations par mois imposé à la main par le Super Admin.
     * `null` = on suit la formule souscrite. Il l'emporte toujours, dans les
     * deux sens : pour restreindre comme pour ouvrir en grand.
     */
    coursesLimit:   int("courses_limit"),
    /**
     * Plafond de comptes administrateurs, même principe.
     *
     * Celui-ci n'est PAS mensuel : c'est un effectif, pas une consommation.
     * Un administrateur qui part libère sa place le jour même.
     */
    adminsLimit:    int("admins_limit"),
    status:         mysqlEnum("status", ["PENDING", "ACTIVE", "REJECTED", "SUSPENDED"]).notNull().default("PENDING"),
    createdAt:      timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    slugIdx: uniqueIndex("organizations_slug_idx").on(t.slug),
  })
);

// ---------- Utilisateurs ----------

export const users = mysqlTable(
  "users",
  {
    id:               id(),
    orgId:            fk("org_id"),
    email:            varchar("email", { length: 255 }).notNull(),
    passwordHash:     text("password_hash").notNull(),
    name:             text("name").notNull(),
    role:             mysqlEnum("role", ["SUPER_ADMIN", "PRO_ADMIN", "STUDENT"]).notNull().default("STUDENT"),
    status:           mysqlEnum("status", ["PENDING", "ACTIVE", "REJECTED", "SUSPENDED"]).notNull().default("PENDING"),
    permissions:      json("permissions").$type<string[]>().notNull().default([]),
    approvedBy:       fk("approved_by"),
    approvedAt:       timestamp("approved_at"),
    rejectionReason:  text("rejection_reason"),
    requestedOrgName: text("requested_org_name"),
    lastLoginAt:      timestamp("last_login_at"),
    failedLoginCount: int("failed_login_count").notNull().default(0),
    lockedUntil:      timestamp("locked_until"),
    // Vérification de l'adresse email. Tant que `emailVerifiedAt` est nul, la
    // connexion est refusée : sans cette preuve, n'importe qui pouvait ouvrir
    // un compte au nom d'une adresse qui ne lui appartient pas, et le
    // formateur validait de bonne foi une identité jamais confirmée.
    // Le jeton est stocké HACHÉ, comme celui des sessions.
    emailVerifiedAt:  timestamp("email_verified_at"),
    emailVerificationToken:   varchar("email_verification_token", { length: 64 }),
    emailVerificationExpires: timestamp("email_verification_expires"),
    createdAt:        timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    emailIdx:  uniqueIndex("users_email_idx").on(t.email),
    orgIdx:    index("users_org_idx").on(t.orgId),
    statusIdx: index("users_status_idx").on(t.status),
  })
);

export const pushIdentity = mysqlTable("push_identity", {
  id: int("id").primaryKey(),
  secret: text("secret").notNull(),
});

export const pushDevices = mysqlTable("push_devices", {
  endpointHash: char("endpoint_hash",{length:64}).primaryKey(),
  secret: text("secret").notNull(),
  sessionHash: varbinary("session_hash",{length:64}).notNull(),
},t=>({session:index("push_session").on(t.sessionHash)}));

export const passwordResets = mysqlTable("password_resets", {
  userId: char("user_id", {length:36}).primaryKey(),
  tokenHash: char("token_hash", {length:64}).notNull().unique(),
  accountHash: char("account_hash", {length:64}).notNull(),
  expiresAt: timestamp("expires_at").notNull(),
});

// ---------- Sessions ----------

export const sessions = mysqlTable(
  "sessions",
  {
    id:        id(),
    userId:    fk("user_id").notNull(),
    tokenHash: varchar("token_hash", { length: 255 }).notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    userAgent: text("user_agent"),
    ipAddress: text("ip_address"),
    revokedAt: timestamp("revoked_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    tokenIdx: uniqueIndex("sessions_token_idx").on(t.tokenHash),
    userIdx:  index("sessions_user_idx").on(t.userId),
  })
);

// ---------- Cours ----------

export const courses = mysqlTable(
  "courses",
  {
    id:           id(),
    orgId:        fk("org_id").notNull(),
    createdBy:    fk("created_by"),
    title:        text("title").notNull(),
    description:  text("description").notNull().default(""),
    objectives:   json("objectives").$type<string[]>().notNull().default([]),
    // longtext : `text` plafonne à 65 535 octets et MariaDB tronquait
    // silencieusement les couvertures importées en data:URL — l'image
    // s'affichait coupée en deux, sans la moindre erreur à l'enregistrement.
    coverImage:   longtext("cover_image"),
    coverGradient:text("cover_gradient"),
    /** Niveau attendu : BEGINNER, INTERMEDIATE, EXPERT. Absent = non precise. */
    level:        varchar("level", { length: 20 }),
    contentJson:  json("content_json").$type<Record<string, unknown>>().notNull().default({}),
    /**
     * Segment d'adresse lisible, unique au sein de l'organisation.
     *
     * Il forme la seconde moitié du lien public :
     * `/<slug de l'organisation>/<slug de la formation>`.
     *
     * NULLABLE, et volontairement : les formations créées avant cette
     * colonne n'en avaient pas, et une formation dont le slug manquerait
     * doit rester consultable par son identifiant plutôt que de disparaître.
     *
     * Fixé UNE FOIS, à la première écriture, puis laissé tel quel même si
     * l'intitulé change ensuite : un lien déjà partagé, déjà envoyé par
     * email ou déjà indexé ne doit pas cesser de fonctionner parce qu'on a
     * corrigé une faute dans un titre.
     */
    slug:         varchar("slug", { length: 190 }),
    isPublished:  boolean("is_published").notNull().default(false),
    createdAt:    timestamp("created_at").notNull().defaultNow(),
    updatedAt:    timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("courses_org_idx").on(t.orgId),
    // Unique par ORGANISATION, pas globalement : deux organismes ont le
    // droit de proposer chacun leur « habilitation-electrique », puisque
    // leur nom précède dans l'adresse. Index simple et non `unique()` :
    // MySQL considère deux NULL comme distincts, mais l'unicité est de
    // toute façon vérifiée à l'écriture — l'index sert surtout à retrouver
    // une formation par son slug à chaque ouverture de page.
    slugIdx: index("courses_org_slug_idx").on(t.orgId, t.slug),
  })
);

// ---------- Inscriptions ----------

export const enrollments = mysqlTable(
  "enrollments",
  {
    id:                  id(),
    userId:              fk("user_id").notNull(),
    courseId:            fk("course_id").notNull(),
    status:              mysqlEnum("status", ["PENDING", "APPROVED", "REVOKED"]).notNull().default("PENDING"),
    progressPercentage:  int("progress_percentage").notNull().default(0),
    completedLessonIds:  json("completed_lesson_ids").$type<string[]>().notNull().default([]),
    quizScore:           int("quiz_score"),
    // Le pourcentage seul ne dit pas sur combien de questions il porte :
    // 50 % sur deux questions et 50 % sur vingt n'ont pas le meme sens. On
    // garde donc le compte brut, qui est aussi ce que le formateur lit le
    // plus vite — « 7 justes, 3 fausses ».
    quizCorrect:         int("quiz_correct"),
    quizTotal:           int("quiz_total"),
    completed:           boolean("completed").notNull().default(false),
    grantedBy:           fk("granted_by"),
    grantedAt:           timestamp("granted_at"),
    lastActiveAt:        timestamp("last_active_at"),
    // ---- Règlement d'une formation payante ----
    // Le prix est figé au moment de la demande : le formateur reste libre de
    // changer son tarif sans rendre incompréhensibles les demandes en cours.
    amount:              int("amount"),
    currency:            varchar("currency", { length: 8 }),
    paymentMethod:       varchar("payment_method", { length: 30 }),
    paymentReference:    varchar("payment_reference", { length: 200 }),
    /** L'étudiant déclare avoir payé */
    paymentDeclaredAt:   timestamp("payment_declared_at"),
    /** Le formateur ou le Super Admin constate le règlement */
    paymentConfirmedAt:  timestamp("payment_confirmed_at"),
    createdAt:           timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    uniq:      uniqueIndex("enrollments_user_course_idx").on(t.userId, t.courseId),
    courseIdx: index("enrollments_course_idx").on(t.courseId),
  })
);

// Création additive à la première utilisation, voir lib/db/messages.ts.
export const courseMessages = mysqlTable("course_messages", {
  id: int("id", { unsigned: true }).autoincrement().primaryKey(),
  enrollmentId: fk("enrollment_id").notNull().references(() => enrollments.id, { onDelete: "cascade" }),
  orgId: fk("org_id").notNull(),
  senderName: text("sender_name").notNull(),
  fromStudent: boolean("from_student").notNull(),
  body: text("body").notNull(),
  lesson: text("lesson"),
  sentAt: timestamp("sent_at").notNull().defaultNow(),
  seenAt: timestamp("seen_at"),
}, t => ({
  thread: index("thread_idx").on(t.enrollmentId, t.orgId, t.id),
  unread: index("unread_idx").on(t.orgId, t.fromStudent, t.seenAt, t.enrollmentId),
}));

export const courseMessageFiles = mysqlTable("course_message_files", {
  messageId: int("message_id", { unsigned:true }).primaryKey().references(()=>courseMessages.id,{onDelete:"cascade"}),
  fileName: varchar("file_name",{length:255}).notNull(),
  mime: varchar("mime",{length:128}).notNull(),
  bytes: int("bytes",{unsigned:true}).notNull(),
  data: longblob("data").notNull(),
});

// Une position par inscription, indépendante des validations et du score.
export const lessonBookmarks = mysqlTable("lesson_bookmarks", {
  enrollmentId: char("enrollment_id", { length: 36 }).primaryKey(),
  position: json("position_json").$type<import("../reprise").Reprise>().notNull(),
  lecteur: varchar("lecteur", { length: 64 }).notNull(),
  ordre: int("ordre").notNull(),
});

// ---------- Certificats ----------

export const certificates = mysqlTable(
  "certificates",
  {
    id:       id(),
    userId:   fk("user_id").notNull(),
    courseId: fk("course_id").notNull(),
    serial:   varchar("serial", { length: 100 }).notNull(),
    issuedAt: timestamp("issued_at").notNull().defaultNow(),
    pdfUrl:   text("pdf_url"),
  },
  (t) => ({
    uniq:      uniqueIndex("certificates_user_course_idx").on(t.userId, t.courseId),
    serialIdx: uniqueIndex("certificates_serial_idx").on(t.serial),
  })
);

// ---------- Clés API ----------

export const apiKeys = mysqlTable(
  "api_keys",
  {
    id:           id(),
    orgId:        fk("org_id"),
    provider:     varchar("provider", { length: 50 }).notNull(),
    encryptedKey: text("encrypted_key").notNull(),
    keyPreview:   text("key_preview").notNull(),
    model:        text("model"),
    isActive:     boolean("is_active").notNull().default(true),
    // Clé principale du portefeuille : elle passe devant le classement de
    // qualité pour les modalités qu'elle sait servir. Une seule par
    // portefeuille — l'écriture démarque les autres.
    isPrimary:    boolean("is_primary").notNull().default(false),
    /** Rang imposé par l'administrateur ; 0 = laisser le routeur décider */
    priority:     int("priority").notNull().default(0),
    /**
     * Rang imposé MODALITÉ PAR MODALITÉ : { "texte": 1, "image": 2 }.
     *
     * `isPrimary` et `priority` valent pour tout le portefeuille : une clé
     * mise en tête l'était pour le texte comme pour les images, alors qu'un
     * fournisseur excellent en rédaction peut être médiocre en illustration.
     * Ce champ permet de choisir séparément. 1 = servie en premier, absente
     * ou 0 = le routeur décide.
     */
    modalityRanks: json("modality_ranks").$type<Record<string, number>>(),
    createdBy:    fk("created_by"),
    createdAt:    timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    scopeIdx: index("api_keys_scope_idx").on(t.orgId, t.provider),
  })
);

// ---------- Journal d'audit ----------

export const auditLog = mysqlTable(
  "audit_log",
  {
    id:         id(),
    actorId:    fk("actor_id"),
    action:     text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId:   text("target_id"),
    metadata:   json("metadata").$type<Record<string, unknown>>(),
    ipAddress:  text("ip_address"),
    createdAt:  timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    actorIdx:   index("audit_actor_idx").on(t.actorId),
    createdIdx: index("audit_created_idx").on(t.createdAt),
  })
);

// ---------- Médias importés (images, vidéos, supports de cours) ----------
//
// Les fichiers importés étaient encodés en data:URL et rangés DANS le cours.
// Deux conséquences : la couverture dépassait la limite de la colonne et
// finissait tronquée, et l'enregistrement d'un cours portant un PDF de
// quelques mégaoctets dépassait la taille maximale d'une requête Vercel
// (4,5 Mo) — « Impossible d'enregistrer le cours ». Chaque fichier a
// désormais sa propre ligne, et le cours ne garde qu'une URL.

export const media = mysqlTable(
  "media",
  {
    id:        id(),
    orgId:     fk("org_id"),
    name:      text("name").notNull(),
    mime:      varchar("mime", { length: 150 }).notNull(),
    size:      int("size").notNull(),
    data:      longblob("data").notNull(),
    createdBy: fk("created_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("media_org_idx").on(t.orgId),
  })
);

// ---------- Abonnements des organisations ----------
//
// Une ligne par souscription, jamais écrasée : l'historique des paiements
// d'un client est ce qui permet de répondre « depuis quand » et « combien ».
// L'abonnement actif est le plus récent en statut ACTIVE dont la date de fin
// n'est pas dépassée — une licence à vie n'a pas de date de fin.

export const subscriptions = mysqlTable(
  "subscriptions",
  {
    id:        id(),
    orgId:     fk("org_id").notNull(),
    plan:      varchar("plan", { length: 40 }).notNull(),
    period:    mysqlEnum("period", ["monthly", "yearly", "lifetime"]).notNull(),
    status:    mysqlEnum("status", ["PENDING", "ACTIVE", "EXPIRED", "CANCELLED"]).notNull().default("PENDING"),
    amount:    int("amount").notNull(),
    currency:  varchar("currency", { length: 8 }).notNull().default("EUR"),
    /** Moyen de paiement annoncé par le client */
    method:    varchar("method", { length: 40 }).notNull().default("transfer"),
    /** Référence du virement ou du paiement, saisie par le client */
    reference: text("reference"),
    startedAt: timestamp("started_at"),
    /** null pour une licence à vie */
    expiresAt: timestamp("expires_at"),
    createdBy: fk("created_by"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("subscriptions_org_idx").on(t.orgId),
  })
);

// ---------- Paramètres plateforme (clé-valeur JSON) ----------

export const platformSettings = mysqlTable(
  "platform_settings",
  {
    key:       varchar("key", { length: 100 }).primaryKey(),
    value:     json("value").$type<unknown>().notNull(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  }
);

// ---------- Réponses aux exercices pratiques ----------
//
// Une ligne par ENVOI, jamais écrasée après correction : quand le formateur
// demande une reprise, l'apprenant rend une nouvelle version (tentative 2), et
// la première reste lisible avec sa correction. Tant que personne ne l'a lue,
// en revanche, l'apprenant corrige sa réponse sur place.
//
// La consigne et le titre de la leçon sont recopiés à l'envoi : le formateur
// doit lire ce à quoi l'apprenant a répondu, même si la leçon a été réécrite
// depuis.

export const exerciseSubmissions = mysqlTable(
  "exercise_submissions",
  {
    id:          id(),
    orgId:       fk("org_id").notNull(),
    courseId:    fk("course_id").notNull(),
    // Identifiants internes au contenu du cours, pas des clés de table.
    lessonId:    varchar("lesson_id", { length: 80 }).notNull(),
    blockId:     varchar("block_id", { length: 80 }).notNull(),
    userId:      fk("user_id").notNull(),
    attempt:     int("attempt").notNull().default(1),
    lessonTitle: text("lesson_title").notNull(),
    prompt:      longtext("prompt").notNull(),
    answer:      longtext("answer").notNull(),
    status:      mysqlEnum("status", ["SUBMITTED", "VALIDATED", "TO_REVISE"]).notNull().default("SUBMITTED"),
    feedback:    longtext("feedback"),
    reviewedBy:  fk("reviewed_by"),
    reviewedAt:  timestamp("reviewed_at"),
    createdAt:   timestamp("created_at").notNull().defaultNow(),
    updatedAt:   timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => ({
    orgIdx:  index("exercise_submissions_org_idx").on(t.orgId, t.status),
    userIdx: index("exercise_submissions_user_idx").on(t.userId, t.courseId),
  })
);

// ------------------------------------------------------------
// Liens courts de lecture — « /l/<code> ».
//
// Un lien par formation, créé par le formateur pour l'envoyer par courriel ou
// par messagerie. Qui a le code lit la formation sans compte : le code est
// donc tiré au hasard, et désactiver le lien efface sa ligne.
//
// Table créée par l'application (lib/db/liens-courts.ts), jamais par
// `drizzle-kit push`.
// ------------------------------------------------------------

export const shareLinks = mysqlTable(
  "share_links",
  {
    code:      varchar("code", { length: 16 }).primaryKey(),
    courseId:  fk("course_id").notNull(),
    orgId:     fk("org_id").notNull(),
    createdBy: fk("created_by").notNull(),
    // Avec suivi : l'apprenant s'inscrit et le formateur voit sa progression.
    // Sans : lecture libre, rien n'est enregistré.
    suivi:     boolean("suivi").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => ({
    courseIdx: index("share_links_course_idx").on(t.courseId),
  })
);

export type DbUser             = typeof users.$inferSelect;
export type DbOrganization     = typeof organizations.$inferSelect;
export type DbCourse           = typeof courses.$inferSelect;
export type DbEnrollment       = typeof enrollments.$inferSelect;
export type DbSubscription     = typeof subscriptions.$inferSelect;

// Tables additionnelles : les règlements manuels existants restent indépendants.
export const stripeAccounts = mysqlTable("stripe_accounts", {
  orgId: fk("org_id").primaryKey(),
  accountId: varchar("account_id", { length: 255 }).notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => ({ accountIdx: uniqueIndex("stripe_accounts_account_idx").on(t.accountId) }));

export const stripePayments = mysqlTable("stripe_payments", {
  // Une commande par inscription / demande d'abonnement, verrouillable en transaction.
  targetId: fk("target_id").primaryKey(),
  kind: mysqlEnum("kind", ["course", "subscription"]).notNull(),
  orgId: fk("org_id").notNull(),
  userId: fk("user_id").notNull(),
  accountId: varchar("account_id", { length: 255 }),
  /** Bénéficiaire d'un paiement encaissé par AI Darasa ; accountId reste null. */
  destinationAccountId: varchar("destination_account_id", { length: 255 }),
  /** Commission figée en unités mineures (centimes pour EUR/USD). */
  applicationFeeAmount: int("application_fee_amount"),
  amount: int("amount").notNull(),
  currency: varchar("currency", { length: 8 }).notNull(),
  title: text("title").notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  attempt: int("attempt").notNull().default(0),
  sessionId: varchar("session_id", { length: 255 }),
  customerId: varchar("customer_id", { length: 255 }),
  subscriptionId: varchar("subscription_id", { length: 255 }),
  paymentIntentId: varchar("payment_intent_id", { length: 255 }),
  status: mysqlEnum("status", ["pending", "paid", "failed", "refunded"]).notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => ({
  sessionIdx: uniqueIndex("stripe_payments_session_idx").on(t.sessionId),
  subscriptionIdx: uniqueIndex("stripe_payments_subscription_idx").on(t.subscriptionId),
  orgIdx: index("stripe_payments_org_idx").on(t.orgId),
}));
