const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");

function load(path, imports={}) {
  const mod = {};
  const js = ts.transpileModule(readFileSync(path,"utf8"), {
    compilerOptions:{ module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 }
  }).outputText;
  new Function("exports","require",js)(mod,key=>imports[key]??require(key));
  return mod;
}
const common = load("lib/message-files.ts");
const {inspectFile,serveFile} = load("lib/db/message-files.ts",{"../message-files":common});

test("format, contenu, taille et nom de fichier",()=>{
  assert.equal(inspectFile("test.exe",Buffer.from("hello")),null);
  assert.equal(inspectFile("test.svg",Buffer.from("<svg/>")),null);
  assert.equal(inspectFile("test.pdf",Buffer.from("hello")),null);
  assert.equal(inspectFile("test.jpg",Buffer.from("<html>")),null);
  assert.equal(inspectFile("test.docx",Buffer.from("PK")),null);
  assert.equal(inspectFile("test.txt",Buffer.alloc(0)),null);
  assert.equal(inspectFile("test.txt",Buffer.alloc(common.MAX_FILE+1)),null);
  assert.equal(inspectFile("test.txt",Buffer.from("a\0b")),null);
  assert.match(inspectFile("photo.WEBP",readFileSync("public/images/premium/atelier.webp")).mime,/image\/webp/);
  const f=inspectFile("../Test\r\n.pdf",Buffer.from("%PDF-1.7"));
  assert.doesNotMatch(f.fileName,/[\/\r\n]/);
  assert.equal(f.mime,"application/pdf");
  const res=serveFile(f,null,false);
  assert.match(res.headers.get("content-disposition"),/^attachment/);
  assert.match(res.headers.get("cache-control"),/no-store/);
  assert.equal(res.headers.get("x-content-type-options"),"nosniff");
});

test("lecture audio par plages d’octets, y compris fin du fichier",async()=>{
  const f=inspectFile("test.wav",Buffer.from("RIFF1234WAVEabcd"));
  assert.equal(f.mime,"audio/wav");
  const res=serveFile(f,"bytes=8-11",false);
  assert.equal(res.status,206);
  assert.equal(res.headers.get("content-range"),"bytes 8-11/16");
  assert.equal(await res.text(),"WAVE");
  assert.equal(await serveFile(f,"bytes=-4",false).text(),"abcd");
  assert.equal(serveFile(f,"bytes=16-",false).status,416);
  assert.equal(serveFile(f,"bytes=10-1",false).status,416);
  assert.equal(serveFile(f,null,false).status,200);
  assert.match(serveFile(f,null,true).headers.get("content-disposition"),/^attachment/);
});

test("un envoi multipart passe par une transaction et n'accepte pas de fichier déguisé",async()=>{
  const me={role:"STUDENT",status:"ACTIVE",id:"student"};
  const writes=[];
  const pushed=[];
  const db={transaction:async fn=>fn({
    execute:async command=>{writes.push(command);return [{affectedRows:1,insertId:42}]},
    insert:()=>({values:async v=>writes.push(v)})
  })};
  const route=load("app/api/messages/route.ts",{
    "@/lib/push":{notifyMessage:async(_,id)=>pushed.push([id,writes.length])},
    "@/lib/auth":{getCurrentUser:async()=>me},
    "@/lib/db":{getDb:()=>db,schema:{courseMessageFiles:{}}},
    "@/lib/db/acces-cours":{},
    "@/lib/db/messages":{ensureMessages:async()=>{},send:(_me,thread,body)=>({thread,body})},
    "@/lib/message-files":common,"@/lib/db/message-files":{inspectFile,serveFile},
    "@/lib/rate-limit":{rateLimit:()=>true}
  });
  async function upload(name,header="1"){
    const form=new FormData();
    form.set("thread","abc");
    form.set("file",new File(["Cours"],name));
    const req=new Request("https://aidarasa.com/api/messages",{method:"POST",body:form,
      headers:{"X-Darasa-Upload":header,"Content-Length":"500"}});
    return (await route.POST(req)).status;
  }
  assert.equal(await upload("document.txt","0"),403);
  assert.equal(await upload("document.pdf"),415);
  assert.equal(writes.length,0);
  assert.equal(await upload("document.txt"),204);
  assert.deepEqual(writes[0],{thread:"abc",body:""});
  assert.equal(writes[1].messageId,42);
  assert.equal(writes[1].data.toString(),"Cours");
  assert.deepEqual(pushed,[[42,2]]);
  me.status="SUSPENDED";
  assert.equal(await upload("document.txt"),403);
});
