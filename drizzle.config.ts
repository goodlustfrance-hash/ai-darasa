import type { Config } from "drizzle-kit";

try {
  process.loadEnvFile(".env");
} catch {
  // .env absent : les variables viennent de l'environnement du shell
}

export default {
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "mysql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
} satisfies Config;
