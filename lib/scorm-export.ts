import type { Course } from "@/lib/types";
import { origineCanonique } from "./origine";
import { buildStandaloneHtml, type OptionsExport } from "./course-export";
import { genererAudioExport, type AvancementAudio } from "./export-audio";

// ─── SCORM 1.2 API stub (fallback quand hors LMS) ────────────────────────
const SCORM_API_JS = `/* AI Darasa — SCORM 1.2 runtime shim */
var _aiDarasaData = {};
var API = {
  LMSInitialize: function() { return "true"; },
  LMSFinish:     function() { return "true"; },
  LMSGetValue:   function(n) { return _aiDarasaData[n] || ""; },
  LMSSetValue:   function(n, v) { _aiDarasaData[n] = v; return "true"; },
  LMSCommit:     function() { return "true"; },
  LMSGetLastError:    function() { return "0"; },
  LMSGetErrorString:  function() { return ""; },
  LMSGetDiagnostic:   function() { return ""; }
};
`;

// ─── SCORM 1.2 manifest ───────────────────────────────────────────────────
function buildManifest(course: Course): string {
  const id = course.id.replace(/[^a-zA-Z0-9_-]/g, "_");
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="com.aidarasa.${id}" version="1.2"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG-${id}">
    <organization identifier="ORG-${id}">
      <title>${esc(course.title)}</title>
      <item identifier="ITEM-${id}" identifierref="RES-${id}">
        <title>${esc(course.title)}</title>
        <adlcp:masteryscore>80</adlcp:masteryscore>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES-${id}" type="webcontent" adlcp:scormtype="sco" href="index.html">
      <file href="index.html"/>
      <file href="scorm_api.js"/>
    </resource>
  </resources>
</manifest>`;
}

// ─── Minimal ZIP (STORE, aucune compression) ──────────────────────────────
function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let j = 0; j < data.length; j++) {
    crc ^= data[j];
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZip(files: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const { name, data } of files) {
    const nb = enc.encode(name);
    const checksum = crc32(data);
    const sz = data.byteLength;

    const lh = new Uint8Array(30 + nb.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true); // STORE (pas de compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, sz, true);
    lv.setUint32(22, sz, true);
    lv.setUint16(26, nb.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nb, 30);

    const ce = new Uint8Array(46 + nb.length);
    const cv = new DataView(ce.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, sz, true);
    cv.setUint32(24, sz, true);
    cv.setUint16(28, nb.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ce.set(nb, 46);

    localParts.push(lh, data);
    centralParts.push(ce);
    offset += 30 + nb.length + sz;
  }

  const cdOffset = offset;
  const cdSize = centralParts.reduce((a, p) => a + p.length, 0);

  const eocdr = new Uint8Array(22);
  const ev = new DataView(eocdr.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdOffset, true);
  ev.setUint16(20, 0, true);

  const all = [...localParts, ...centralParts, eocdr];
  const total = all.reduce((a, p) => a + p.length, 0);
  const zip = new Uint8Array(total);
  let pos = 0;
  for (const p of all) { zip.set(p, pos); pos += p.length; }
  return zip;
}

// ─── API publique ─────────────────────────────────────────────────────────

/** base64 → octets, pour écrire une piste comme vrai fichier de l'archive. */
function depuisBase64(b64: string): Uint8Array {
  const binaire = atob(b64);
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
}

export async function downloadCourseScorm(
  course: Course,
  brandName = "AI Darasa",
  marque: OptionsExport = {},
  onAvancement?: (a: AvancementAudio) => void
): Promise<void> {
  const enc = new TextEncoder();

  // Voix off fabriquée maintenant, avec la voix configurée dans l'éditeur.
  //
  // Un paquet SCORM finit dans un LMS : autre domaine, parfois réseau
  // fermé. Compter sur un appel au serveur au moment de la lecture, c'est
  // accepter que la voix off soit muette ou remplacée par celle du
  // navigateur — ce qui était exactement le cas. Les pistes deviennent donc
  // de vrais fichiers de l'archive.
  const pistes = await genererAudioExport(course, onAvancement);
  const audio: Record<string, string> = {};
  const fichiersAudio: Array<{ name: string; data: Uint8Array }> = [];
  for (const [cle, b64] of Object.entries(pistes)) {
    const nom = `audio/${cle}.mp3`;
    audio[cle] = nom;
    fichiersAudio.push({ name: nom, data: depuisBase64(b64) });
  }

  // HTML du cours + injection du tracking SCORM.
  // L'URL de l'application est indispensable : une fois le paquet déposé dans
  // un LMS, c'est la seule adresse par laquelle il peut encore joindre
  // /api/ai/tts. Sans elle, la voix off était systématiquement absente.
  const appUrl = origineCanonique();
  const baseHtml = buildStandaloneHtml(course, brandName, appUrl, { ...marque, audio });

  // Ce script cherche d'abord l'API dans les frames parentes (fournie par le LMS),
  // puis replie sur l'API locale de scorm_api.js.
  const scormScript = `<script src="scorm_api.js"></script>
<script>
(function(){
  function findAPI(w){
    var t=0;
    while(!w.API&&w.parent&&w.parent!==w&&++t<8)w=w.parent;
    return w.API||null;
  }
  var api=findAPI(window)||window.API||null;
  if(api)api.LMSInitialize("");
  var finish=document.getElementById("finish");
  if(finish){
    new MutationObserver(function(_,obs){
      if(!finish.hidden&&api){
        api.LMSSetValue("cmi.core.lesson_status","completed");
        api.LMSCommit("");
        obs.disconnect();
      }
    }).observe(finish,{attributes:true});
  }
  window.addEventListener("beforeunload",function(){if(api)api.LMSFinish("");});
})();
</script>`;

  const html = baseHtml.replace("</body>", scormScript + "\n</body>");

  const files: Array<{ name: string; data: Uint8Array }> = [
    { name: "imsmanifest.xml", data: enc.encode(buildManifest(course)) },
    { name: "scorm_api.js",    data: enc.encode(SCORM_API_JS) },
    { name: "index.html",      data: enc.encode(html) },
    ...fichiersAudio,
  ];

  const zip = buildZip(files);
  const blob = new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${course.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50)}-scorm.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
