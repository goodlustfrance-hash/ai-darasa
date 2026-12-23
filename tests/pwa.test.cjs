const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const ts=require("typescript");

test("Application autonome et icônes aux dimensions déclarées",()=>{
  const mod={};
  const js=ts.transpileModule(fs.readFileSync("app/manifest.ts","utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText;
  new Function("exports",js)(mod);
  const manifest=mod.default();
  assert.equal(manifest.display,"standalone");
  assert.equal(manifest.start_url,"/");
  assert.deepEqual(manifest.icons.map(i=>i.sizes),["192x192","512x512"]);
  for(const i of [...manifest.icons,{src:"/darasa-180.png",sizes:"180x180"}]){
    const buf=fs.readFileSync("public"+i.src);
    assert.equal(buf.readUInt32BE(16)+"x"+buf.readUInt32BE(20),i.sizes);
  }
});

test("Simulation sans page ouverte : affichage et clic sur une alerte",async()=>{
  const events={},shown=[],opened=[];
  const self={navigator:{language:"fr-FR"},addEventListener:(name,fn)=>events[name]=fn,
    registration:{showNotification:async(title,data)=>shown.push({title,...data})},
    clients:{openWindow:async url=>opened.push(url)}};
  vm.runInNewContext(fs.readFileSync("public/push-sw.js","utf8"),{self});
  let pending;
  const event={waitUntil:p=>pending=p,notification:{close(){}}};
  events.push(event);
  await pending;
  assert.equal(shown.length,1);
  assert.equal(shown[0].body,"Nouveau message");
  events.notificationclick(event);
  await pending;
  assert.deepEqual(opened,["/api/push/open"]);
  for(const thread of ["eleve-A","eleve-B","//other.test"]){
    events.push({...event,data:{json:()=>({thread})}});
    await pending;
    events.notificationclick({waitUntil:event.waitUntil,notification:{...shown.at(-1),close(){}}});
    await pending;
  }
  assert.notEqual(shown[1].tag,shown[2].tag);
  assert.deepEqual(opened.slice(1),["/api/push/open?thread=eleve-A","/api/push/open?thread=eleve-B","/api/push/open"]);
});

test("Clic après connexion et sélection dans la liste autorisée",async()=>{
  let user=null;
  function load(file){
    const mod={};
    const js=ts.transpileModule(fs.readFileSync(file,"utf8"),{
      compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
    }).outputText;
    new Function("exports","require",js)(mod,()=>({getCurrentUser:async()=>user}));
    return mod;
  }
  const {GET}=load("app/api/push/open/route.ts");
  const go=async(query="eleve-B")=>(await GET(new Request("https://aidarasa.com/api/push/open?thread="+query))).headers.get("Location");
  assert.equal(new URL(await go(),"https://aidarasa.com").searchParams.get("next"),"/api/push/open?thread=eleve-B");
  user={role:"PRO_ADMIN"};
  assert.equal(await go(),"/admin-pro/messages?thread=eleve-B");
  user={role:"STUDENT"};
  assert.equal(await go(),"/student/messages?thread=eleve-B");
  assert.equal(await go("%2F%2Fevil.test"),"/student/messages");
  const {threadTarget}=load("lib/message-target.ts");
  const rows=[{courseId:"c",id:"eleve-A"},{courseId:"c",id:"eleve-B"}];
  assert.equal(threadTarget(rows,"eleve-B"),"eleve-B");
  assert.equal(threadTarget(rows,"autre"),"missing");
});
