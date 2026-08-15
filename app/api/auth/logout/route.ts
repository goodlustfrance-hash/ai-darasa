import { NextResponse } from "next/server";
import { audit, destroySession, getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST() {
  // L'identité est relevée AVANT de détruire la session : après, il n'y a
  // plus personne à nommer. Sans cette trace, le journal montrait des
  // connexions sans jamais montrer leur fin — impossible de reconstituer la
  // durée d'un accès en examinant un incident.
  const me = await getCurrentUser();
  await destroySession();
  if (me) await audit(me.id, "user.logout", "user", me.id);
  return NextResponse.json({ ok: true });
}
