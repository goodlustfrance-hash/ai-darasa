const { test } = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const { MySqlDialect } = require("drizzle-orm/mysql-core");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
const mod = {};
const code = ts.transpileModule(readFileSync("lib/db/messages.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText;
new Function("exports","require",code)(mod,require);
const { inbox, send, markRead, history } = mod;
const dialect = new MySqlDialect();

const learner = {id:"s", name:"Léa", role:"STUDENT", status:"ACTIVE", orgId:"other"};
const trainer = {id:"t", name:"Ali", role:"PRO_ADMIN", status:"ACTIVE", orgId:"org"};

function setup() {
  const db = new DatabaseSync(":memory:");
  db.function("JSON_UNQUOTE", x => x);
  db.function("UNIX_TIMESTAMP", x => x);
  db.exec(`
    CREATE TABLE organizations(id,name);
    CREATE TABLE users(id,org_id,role,status,name);
    CREATE TABLE courses(id,org_id,title,is_published,content_json);
    CREATE TABLE enrollments(id,user_id,course_id,status,payment_confirmed_at);
    CREATE TABLE course_messages(id INTEGER PRIMARY KEY,enrollment_id,org_id,sender_name,from_student,body,lesson,sent_at DEFAULT CURRENT_TIMESTAMP,seen_at);
    CREATE TABLE course_message_files(message_id INTEGER PRIMARY KEY REFERENCES course_messages(id) ON DELETE CASCADE,file_name,mime,bytes,data);
    INSERT INTO organizations VALUES ('org','École'),('other','Autre');
    INSERT INTO users VALUES ('s','other','STUDENT','ACTIVE','Léa'),('t','org','PRO_ADMIN','ACTIVE','Ali');
    INSERT INTO courses VALUES ('c','org','Pilotage',1,'{}');
    INSERT INTO enrollments VALUES ('e','s','c','APPROVED',NULL);
  `);
  function query(q) {
    const {sql,params} = dialect.sqlToQuery(q);
    // Seule la fonction LEFT diffère sur SQLite.
    const stmt = db.prepare(sql.replace("LEFT(lastMessage.body, 100)", "substr(lastMessage.body, 1, 100)"));
    return sql.startsWith("SELECT") ? stmt.all(...params) : stmt.run(...params).changes;
  }
  return {query,db};
}

test("push : seul le destinataire avec une session valide reçoit le signal",()=>{
  const push={};
  const source=ts.transpileModule(readFileSync("lib/push.ts","utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText;
  new Function("exports","require",source)(push,k=>k==="@/lib/db/messages"?mod:k==="@/lib/crypto"?{}:require(k));
  const {query:q,db}=setup();
  db.exec(`CREATE TABLE push_devices(session_hash,secret);
    CREATE TABLE sessions(user_id,token_hash,expires_at,revoked_at);
    INSERT INTO users VALUES ('x','other','PRO_ADMIN','ACTIVE','Alex');
    INSERT INTO sessions VALUES ('t','a','2099',NULL),('s','b','2099',NULL),('x','c','2099',NULL),('s','d','2001',NULL);
    INSERT INTO push_devices VALUES ('a','formateur'),('b','élève'),('c','autre'),('d','expiré');`);
  q(send(learner,"e","Question",null));
  q(send(trainer,"e","Réponse",null));
  const to=id=>q(push.recipients(id)).map(d=>d.secret);
  assert.deepEqual(to(1),["formateur"]);
  assert.deepEqual(to(2),["élève"]);
  db.exec("UPDATE sessions SET revoked_at=CURRENT_TIMESTAMP WHERE token_hash='b';UPDATE course_messages SET seen_at=CURRENT_TIMESTAMP WHERE id=1");
  assert.deepEqual(to(1),[]);
  assert.deepEqual(to(2),[]);
  assert.equal(push.pushOrigin("https://fcm.googleapis.com/fcm/send/token"),"https://fcm.googleapis.com");
  assert.equal(push.pushOrigin("https://fcm.googleapis.com.example.org/fcm/send/token"),null);
  assert.equal(push.pushOrigin("https://push.apple.com@localhost/token"),null);
  assert.equal(push.pushOrigin("https://web.push.apple.com/QTest"),"https://web.push.apple.com");
  assert.equal(push.pushOrigin("https://web.push.apple.com.example.org/token"),null);
});

test("aller-retour, badge non lu, accusé de lecture et course avec un nouvel envoi",()=>{
  const {query:q} = setup();
  assert.equal(q(inbox(learner,false))[0].contact,"École");
  assert.equal(q(inbox(trainer,false))[0].contact,"Léa");
  assert.equal(q(send(learner,"e","Bonjour !","Chapitre 1")),1);
  assert.equal(q(inbox(trainer,true))[0].unread,1);
  assert.equal(q(inbox(learner,true))[0].unread,0);
  assert.equal(q(history(trainer,"e",100))[0].lesson,"Chapitre 1");
  q(send(learner,"e","Deuxième",null));
  assert.equal(q(markRead(trainer,"e",1)),1);
  assert.equal(q(inbox(trainer,false))[0].unread,1);
  assert.equal(q(history(learner,"e",2))[0].seen,1);
  q(send(trainer,"e","Bien reçu",null));
  assert.equal(q(inbox(learner,true))[0].unread,1);
  assert.equal(q(inbox(learner,false))[0].preview,"Bien reçu");
  assert.equal(q(markRead(learner,"e",3)),1);
  assert.equal(q(inbox(trainer,true))[0].unread,1);
});

test("aucune lecture ni écriture hors du périmètre autorisé",()=>{
  const {query:q,db} = setup();
  q(send(learner,"e","privé",null));
  function blocked(actor) {
    assert.equal(q(history(actor,"e",100)).length,0);
    assert.equal(q(inbox(actor,true))[0].unread,0);
    assert.equal(q(inbox(actor,false)).length,0);
    assert.equal(q(send(actor,"e","interdit",null)),0);
    assert.equal(q(markRead(actor,"e",100)),0);
  }
  blocked({...learner,id:"otherStudent"});
  blocked({...trainer,orgId:"other"});
  blocked({...trainer,status:"SUSPENDED"});
  blocked({...trainer,status:"PENDING"});
  blocked({...trainer,role:"SUPER_ADMIN"});
  db.exec("UPDATE courses SET content_json = '{\"price\":50}'");
  blocked(learner);
  blocked(trainer);
  db.exec("UPDATE enrollments SET payment_confirmed_at = CURRENT_TIMESTAMP");
  assert.equal(q(inbox(trainer,true))[0].unread,1);
  db.exec("UPDATE courses SET is_published=0");
  blocked(learner);
  db.exec("UPDATE courses SET is_published=1,org_id='other'");
  assert.equal(q(history({...trainer,orgId:"other"},"e",100)).length,0);
  db.exec("UPDATE courses SET org_id='org'; UPDATE enrollments SET status='REVOKED'");
  blocked(learner);
  blocked(trainer);
});

test("fichier privé lié au fil, accès révoqué et suppression en cascade",()=>{
  const {db,query:q}=setup();
  q(send(learner,"e","",null));
  db.exec("INSERT INTO course_message_files VALUES(1,'photo.jpg','image/jpeg',3,X'FFD8FF')");
  assert.equal(q(inbox(trainer,false))[0].preview,"photo.jpg");
  assert.equal(q(history(trainer,"e",2))[0].bytes,3);
  for(const actor of [trainer,learner]){
    assert.equal(q(mod.attachment(actor,"e",1))[0].data.length,3);
    assert.equal(q(mod.attachment(actor,"wrong",1)).length,0);
  }
  for(const actor of [{...trainer,orgId:"other"},{...learner,id:"other"},{...trainer,status:"SUSPENDED"}]){
    assert.equal(q(mod.attachment(actor,"e",1)).length,0);
  }
  db.exec("UPDATE enrollments SET status='REVOKED'");
  assert.equal(q(mod.attachment(learner,"e",1)).length,0);
  db.exec("DELETE FROM course_messages");
  assert.equal(db.prepare("SELECT * FROM course_message_files").all().length,0);
});

test("pagination de l'historique sans perte de messages",()=>{
  const {query:q} = setup();
  for(let i=0;i<60;i++) q(send(trainer,"e","Message "+i,null));
  const latest=q(history(learner,"e",100));
  assert.equal(latest.length,51);
  assert.equal(q(history(learner,"e",latest[49].id)).length,10);
});

test("un formateur sans abonnement actif conserve la messagerie mais pas les outils PRO",()=>{
  const React = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  const source = readFileSync("components/subscription-gate.tsx", "utf8");
  const compiled = ts.transpileModule(source, {compilerOptions:{
    module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, jsx:ts.JsxEmit.ReactJSX
  }}).outputText;
  for (const pending of [true,false]) {
    let pathname;
    const gate = {};
    const mocks = {
      "react": {...React, useEffect:()=>{}, useState:initial=>[initial===null ? false : pending,()=>{}]},
      "next/navigation": {usePathname:()=>pathname},
      "@/lib/role": {useServerRole:()=>"PRO_ADMIN"},
      "next/link": {default:"a"},
      "@/components/ui/button": {Button:({children})=>children},
      "@/components/ui/card": {Card:"div",CardContent:"div",CardHeader:"header",CardTitle:"h2",CardDescription:"p"}
    };
    new Function("exports","require",compiled)(gate, name=>mocks[name]??require(name));
    function render(route) {
      pathname=route;
      return renderToStaticMarkup(React.createElement(gate.SubscriptionGate,null,"CONTENU"));
    }
    assert.equal(render("/admin-pro/messages"),"CONTENU");
    for (const route of ["/admin-pro","/admin-pro/builder","/admin-pro/export","/admin-pro/messages-extra"]) {
      const page=render(route);
      assert.doesNotMatch(page,/CONTENU/);
      assert.match(page,pending ? /Abonnement en cours de validation/ : /Abonnement requis/);
      assert.match(page,/href="\/admin-pro\/messages"/);
    }
  }
});
