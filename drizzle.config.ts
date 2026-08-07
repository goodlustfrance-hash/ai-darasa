import type { Config } from "drizzle-kit";

// drizzle-kit ne charge pas .env automatiquement (contrairement à Next.js).
// process.loadEnvFile est natif depuis Node 20.12.
try {
  process.loadEnvFile(".env");
} catch {
  // .env absent : les variables viennent alors de l'environnement du shell
}

export default {
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
} satisfies Config;
