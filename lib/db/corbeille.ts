import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { audit, type SessionUser } from "@/lib/auth";
import { idsMediaDans, supprimerMediasOrphelins, idsEncoreUtilises } from "./menage-medias";
import { effacerLiens } from "./liens-courts";
import { effacerEnvois } from "./exercices";

const c = schema.courses;
const retention = 30 * 86400000;
export const actif = sql`JSON_EXTRACT(${c.contentJson}, '$._trashAt') IS NULL`;
const archived = sql`JSON_EXTRACT(${c.contentJson}, '$._trashAt') IS NOT NULL AND ${c.isPublished}=0`;
export function canManage(me: SessionUser) {
  return me.status === "ACTIVE" && (me.role === "SUPER_ADMIN" ||
    (me.role === "PRO_ADMIN" && !!me.orgId && me.permissions.includes("courses:write")));
}
function scope(me: SessionUser) {
  if (!canManage(me)) return sql`FALSE`;
  return me.role === "SUPER_ADMIN" ? undefined : eq(c.orgId, me.orgId!);
}

// Le marqueur est écrit exclusivement ici. Les inscriptions et liens restent
// attachés à la ligne, mais la publication cesse immédiatement.
export async function archive(me: SessionUser, id: string) {
  const [res] = await getDb()!.update(c).set({isPublished:false,
    contentJson:sql`JSON_SET(${c.contentJson}, '$._trashAt', ${Date.now()})`
  }).where(and(eq(c.id,id), actif, scope(me)));
  if (!res.affectedRows) return Response.json({error:"Introuvable"},{status:404});
  await audit(me.id,"course.trashed","course",id);
  return Response.json({ok:true});
}
export async function listTrash(me: SessionUser) {
  const db = getDb()!;
  const rows = await db.select({id:c.id,title:c.title,content:c.contentJson,cover:c.coverImage,
    bytes:sql<number>`LENGTH(${c.contentJson}) + LENGTH(COALESCE(${c.coverImage},''))`
  }).from(c).where(and(archived,scope(me)));
  if (!rows.length) return {items:[],bytes:0};
  // Seuls les médias exclusivement référencés par cette corbeille sont comptés.
  const used = await idsEncoreUtilises(rows.map(r=>r.id));
  const candidates = new Set<string>();
  const items = rows.map(r=>{
    idsMediaDans(r.content,r.cover).forEach(id=>candidates.add(id));
    const at=Number(r.content._trashAt);
    return {id:r.id,title:r.title,at,expires:at+retention,bytes:Number(r.bytes)};
  });
  const media = await db.select({id:schema.media.id,size:schema.media.size}).from(schema.media);
  const bytes = items.reduce((s,r)=>s+r.bytes,0) +
    media.reduce((s,m)=>s+(candidates.has(m.id) && !used.has(m.id) ? Number(m.size) : 0),0);
  return {items:items.sort((a,b)=>b.at-a.at),bytes};
}

export async function changeTrash(me: SessionUser | null,id:string,at:number,restore:boolean) {
  if (!Number.isSafeInteger(at) || at < 1 || (!me && (restore || at+retention>Date.now()))) return false;
  const db=getDb()!;
  const condition=and(eq(c.id,id),archived,me ? scope(me) : undefined,
    sql`JSON_UNQUOTE(JSON_EXTRACT(${c.contentJson}, '$._trashAt')) = ${String(at)}`);
  const [row]=await db.select().from(c).where(condition);
  if (!row) return false;
  if(restore && at+retention>Date.now()) {
    const [res]=await db.update(c).set({contentJson:sql`JSON_REMOVE(${c.contentJson}, '$._trashAt')`,isPublished:false}).where(condition);
    if (!res.affectedRows) return false;
  } else {
    if(restore) return false;
    const [res]=await db.delete(c).where(condition);
    if (!res.affectedRows) return false;
    await effacerEnvois(db,{courseId:id});
    await effacerLiens(db,id);
    await supprimerMediasOrphelins(idsMediaDans(row.contentJson,row.coverImage)).catch(()=>console.error("trash media"));
  }
  await audit(me?.id ?? null,restore?"course.restored":"course.deleted","course",id);
  return true;
}
export async function sweepTrash() {
  const db=getDb();
  if (!db) return;
  const rows=await db.select({id:c.id,at:sql<string>`JSON_UNQUOTE(JSON_EXTRACT(${c.contentJson}, '$._trashAt'))`}).from(c).where(archived);
  for (const r of rows) if (Number(r.at)+retention<=Date.now()) {
    await changeTrash(null,r.id,Number(r.at),false).catch(()=>console.error("trash purge failed"));
  }
}
