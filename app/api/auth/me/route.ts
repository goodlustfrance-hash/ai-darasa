import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDbConfigured()) {
    return NextResponse.json({ demo: true });
  }

  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ user: null });
    return NextResponse.json({
      user: { role: user.role, name: user.name, email: user.email, orgId: user.orgId },
    });
  } catch {
    return NextResponse.json({ user: null });
  }
}
