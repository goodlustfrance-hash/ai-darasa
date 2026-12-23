const {test}=require("node:test");
const assert=require("node:assert/strict");
const {DatabaseSync}=require("node:sqlite");
const {drizzle}=require("drizzle-orm/mysql2");
const ts=require("typescript");
function load(path,imports={}) {
  const mod={};
  const code=ts.transpileModule(require("fs").readFileSync(path,"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  }).outputText;
  new Function("exports","require",code)(mod,key=>imports[key]??require(key));
  return mod;
}
const schema=load("lib/db/schema.ts"),crypto=load("lib/crypto.ts");
function fixture(role="STUDENT") {
  const db=new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE users(id,email,name,password_hash,role,status,failed_login_count,locked_until,
      email_verified_at,email_verification_token,email_verification_expires);
    CREATE TABLE sessions(user_id,revoked_at);
    INSERT INTO sessions VALUES('a',NULL),('b',NULL),('a',NULL);`);
  db.prepare("INSERT INTO users VALUES('a','a@example.org','Alice','old',?,'PENDING',4,'locked',NULL,'token','expiry')").run(role);
  // Seules les syntaxes propres à MySQL sont adaptées à SQLite.
  const client={async query({sql},params){
    const stmt=db.prepare(sql.replaceAll("DATE_ADD(NOW(), INTERVAL 30 MINUTE)","datetime('now','+30 minutes')")
      .replaceAll("NOW()","datetime('now')").replace(" ENGINE=InnoDB DEFAULT CHARSET=utf8mb4","")
      .replace("on duplicate key update","on conflict(user_id) do update set").replace(" for update",""));
    if(sql.startsWith("select")){stmt.setReturnArrays(true);return [stmt.all(...params)]}
    return [{affectedRows:stmt.run(...params).changes}];
  }};
  const orm=drizzle(client);
  // Une connexion SQLite ne traite qu'une transaction à la fois.
  const transaction=orm.transaction.bind(orm);
  let queue=Promise.resolve();
  orm.transaction=fn=>queue=queue.then(()=>transaction(fn));
  let mail=[],changed=[],allowed=true;
  const {POST}=load("app/api/auth/password-reset/route.ts",{
    "@/lib/db":{schema,getDb:()=>orm},"@/lib/crypto":crypto,
    "@/lib/auth":{hashPassword:async()=>"newHash",validatePassword:p=>p.length<10?"court":null},
    "@/lib/motdepasse-compromis":{motDePasseCompromis:async p=>p==="Compromis123"},
    "@/lib/rate-limit":{rateLimit:k=>!k.startsWith("recovery-mail:")||allowed,getIp:()=>"local"},
    "@/lib/email":{courrielConfigure:()=>true,emailResetPassword:async(to,t)=>mail.push(t),
      emailPasswordChanged:async to=>changed.push(to)}
  });
  async function post(data){
    const res=await POST(new Request("https://aidarasa.com/api/auth/password-reset",{
      method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)}));
    await new Promise(r=>setImmediate(r));
    return [res.status,await res.json()];
  }
  const request=(email="A@example.org")=>post({action:"request",email});
  const reset=(token,password="Example12345")=>post({action:"reset",token,password});
  return {db,request,reset,mail,changed,post,block:()=>allowed=false};
}
for(const role of ["STUDENT","PRO_ADMIN","SUPER_ADMIN"])test(role+" : lien unique, sessions isolées et statut conservé",async()=>{
  const {db,request,reset,mail,changed,post}=fixture(role);
  const answer=await request();
  assert.equal(answer[0],202);
  assert.deepEqual(answer,await request("missing@example.org"));
  assert.equal(mail.length,1);
  const token=mail[0];
  assert.equal(db.prepare("select token_hash from password_resets").get().token_hash,crypto.sha256(token));
  assert.equal((await post({action:"check",token}))[0],200);
  assert.equal((await reset(token,"short"))[0],400);
  assert.equal((await reset(token,"Compromis123"))[0],400);
  assert.equal(db.prepare("select email_verified_at from users").get().email_verified_at,null);
  assert.equal((await reset(token))[0],200);
  const account=db.prepare("select * from users").get();
  assert.ok(account.email_verified_at);
  assert.equal(account.email_verification_token,null);
  assert.equal(account.email_verification_expires,null);
  assert.equal((await reset(token))[0],400);
  assert.deepEqual(changed,["a@example.org"]);
  assert.equal(db.prepare("select user_id from sessions where revoked_at is null").all().map(x=>x.user_id).join(),"b");
  assert.deepEqual({...db.prepare("select role,status,password_hash,locked_until,failed_login_count from users").get()},
    {role,status:"PENDING",password_hash:"newHash",locked_until:null,failed_login_count:0});
});
test("une adresse déjà confirmée conserve sa date initiale",async()=>{
  const {db,mail,request,reset}=fixture();
  db.exec("update users set email_verified_at='2025-05-01'");
  await request();
  assert.equal((await reset(mail[0]))[0],200);
  assert.equal(db.prepare("select email_verified_at from users").get().email_verified_at,"2025-05-01");
});
test("renvoi, expiration et quota",async()=>{
  const {db,mail,reset,request,block}=fixture();
  await request();await request();block();await request();
  assert.equal(mail.length,2);
  assert.equal((await reset(mail[0]))[0],400);
  db.exec("update password_resets set expires_at='2000-01-01'");
  assert.equal((await reset(mail[1]))[0],400);
});
test("deux confirmations concurrentes ne modifient le compte qu’une fois",async()=>{
  const {mail,request,reset,changed}=fixture();
  await request();
  const results=await Promise.all([reset(mail[0]),reset(mail[0])]);
  assert.deepEqual(results.map(([status])=>status).sort(),[200,400]);
  assert.equal(changed.length,1);
});
test("un changement d’adresse ou de mot de passe invalide le lien",async()=>{
  for(const col of ["email","password_hash"]){
    const {db,mail,reset,request}=fixture();
    await request();
    db.exec("update users set "+col+"='changed'");
    assert.equal((await reset(mail[0]))[0],400);
  }
});
