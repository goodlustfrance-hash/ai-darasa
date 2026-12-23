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
});
