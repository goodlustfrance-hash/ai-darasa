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

test("pagination de l'historique sans perte de messages",()=>{
  const {query:q} = setup();
  for(let i=0;i<60;i++) q(send(trainer,"e","Message "+i,null));
  const latest=q(history(learner,"e",100));
  assert.equal(latest.length,51);
  assert.equal(q(history(learner,"e",latest[49].id)).length,10);
});
