import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

// ============================================================
// À qui écrire quand on s'adresse à une organisation ?
//
// Aux Admin PRO actifs, et à l'adresse de contact de l'organisation. Cette
// seconde adresse n'est pas un doublon : une organisation peut n'avoir aucun
// administrateur actif — compte suspendu, supprimé, ou pas encore validé — et
// sans elle le courrier ne partait nulle part.
// ============================================================

export interface ContactsOrg {
  nom: string;
  emails: string[];
}

export async function destinatairesOrg(
  db: NonNullable<ReturnType<typeof getDb>>,
  orgId: string
): Promise<ContactsOrg> {
  const [org] = await db
    .select({
      name: schema.organizations.name,
      contactEmail: schema.organizations.contactEmail,
    })
    .from(schema.organizations)
    .where(eq(schema.organizations.id, orgId))
    .limit(1);

  const admins = await db
    .select({ email: schema.users.email })
    .from(schema.users)
    .where(
      and(
        eq(schema.users.orgId, orgId),
        eq(schema.users.role, "PRO_ADMIN"),
        eq(schema.users.status, "ACTIVE")
      )
    );

  const emails = [...admins.map((a) => a.email), org?.contactEmail ?? ""]
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes("@"));

  return {
    nom: org?.name ?? "Organisation",
    emails: emails.filter((e, i) => emails.indexOf(e) === i),
  };
}
