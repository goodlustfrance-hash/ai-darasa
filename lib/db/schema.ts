import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// ============================================================
// AI Darasa — Schéma PostgreSQL (Neon) via Drizzle ORM
//
// Points clés de sécurité :
//  - Aucun mot de passe en clair : uniquement des empreintes bcrypt
//  - Sessions par jeton opaque haché, révocables et expirables
//  - Comptes en attente de validation par défaut (statut PENDING)
//  - Clés API chiffrées au repos (AES-256-GCM, voir lib/crypto.ts)
//  - Journal d'audit de toutes les décisions de validation
// ============================================================

export const userRole = pgEnum("user_role", ["SUPER_ADMIN", "PRO_ADMIN", "STUDENT"]);

/** PENDING : inscrit, en attente de validation. ACTIVE : validé. */
export const accountStatus = pgEnum("account_status", [
  "PENDING",
  "ACTIVE",
  "REJECTED",
  "SUSPENDED",
]);

export const enrollmentStatus = pgEnum("enrollment_status", [
  "PENDING",
  "APPROVED",
  "REVOKED",
]);

// ---------- Organisations (clients PRO, marque blanche) ----------

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    logoUrl: text("logo_url"),
    primaryColor: text("primary_color").notNull().default("#8b5cf6"),
    secondaryColor: text("secondary_color").notNull().default("#06b6d4"),
    /** Domaine autorisé pour l'intégration iframe */
    domain: text("domain"),
    status: accountStatus("status").notNull().default("PENDING"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    slugIdx: uniqueIndex("organizations_slug_idx").on(t.slug),
  })
);

// ---------- Utilisateurs ----------

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id").references(() => organizations.id, { onDelete: "set null" }),
    email: text("email").notNull(),
    /** Empreinte bcrypt — le mot de passe n'est jamais stocké en clair */
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    role: userRole("role").notNull().default("STUDENT"),
    status: accountStatus("status").notNull().default("PENDING"),

    /** Droits accordés par le validateur (ex. ["courses:write","students:approve"]) */
    permissions: jsonb("permissions").$type<string[]>().notNull().default([]),

    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),

    /** Nom de l'organisation demandée à l'inscription (avant création) */
    requestedOrgName: text("requested_org_name"),

    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    failedLoginCount: integer("failed_login_count").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    emailIdx: uniqueIndex("users_email_idx").on(t.email),
    orgIdx: index("users_org_idx").on(t.orgId),
    statusIdx: index("users_status_idx").on(t.status),
  })
);

// ---------- Sessions (jetons opaques hachés) ----------

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 du jeton : une fuite de base ne permet pas de rejouer la session */
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    ipAddress: text("ip_address"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tokenIdx: uniqueIndex("sessions_token_idx").on(t.tokenHash),
    userIdx: index("sessions_user_idx").on(t.userId),
  })
);

// ---------- Cours ----------

export const courses = pgTable(
  "courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    objectives: jsonb("objectives").$type<string[]>().notNull().default([]),
    coverImage: text("cover_image"),
    coverGradient: text("cover_gradient"),
    /** Thème + voix off + modules/leçons/blocs sérialisés */
    contentJson: jsonb("content_json").$type<Record<string, unknown>>().notNull().default({}),
    isPublished: boolean("is_published").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    orgIdx: index("courses_org_idx").on(t.orgId),
  })
);

// ---------- Inscriptions (accès aux formations, validées par l'Admin PRO) ----------

export const enrollments = pgTable(
  "enrollments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    status: enrollmentStatus("status").notNull().default("PENDING"),
    progressPercentage: integer("progress_percentage").notNull().default(0),
    completedLessonIds: jsonb("completed_lesson_ids").$type<string[]>().notNull().default([]),
    quizScore: integer("quiz_score"),
    completed: boolean("completed").notNull().default(false),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "set null" }),
    grantedAt: timestamp("granted_at", { withTimezone: true }),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uniq: uniqueIndex("enrollments_user_course_idx").on(t.userId, t.courseId),
    courseIdx: index("enrollments_course_idx").on(t.courseId),
  })
);

// ---------- Certificats ----------

export const certificates = pgTable(
  "certificates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    serial: text("serial").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    pdfUrl: text("pdf_url"),
  },
  (t) => ({
    uniq: uniqueIndex("certificates_user_course_idx").on(t.userId, t.courseId),
    serialIdx: uniqueIndex("certificates_serial_idx").on(t.serial),
  })
);

// ---------- Clés API (chiffrées au repos) ----------

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** NULL = clés de la plateforme (Super Admin) */
    orgId: uuid("org_id").references(() => organizations.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(), // anthropic | openai | gemini | elevenlabs | kie | replicate
    /** Chiffrement AES-256-GCM — voir lib/crypto.ts */
    encryptedKey: text("encrypted_key").notNull(),
    /** 4 premiers + 4 derniers caractères, pour l'affichage */
    keyPreview: text("key_preview").notNull(),
    /** Modèle préféré pour ce fournisseur */
    model: text("model"),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    scopeIdx: uniqueIndex("api_keys_scope_idx").on(t.orgId, t.provider),
  })
);

// ---------- Journal d'audit ----------

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(), // user.approved, org.created, apikey.updated…
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    actorIdx: index("audit_actor_idx").on(t.actorId),
    createdIdx: index("audit_created_idx").on(t.createdAt),
  })
);

export type DbUser = typeof users.$inferSelect;
export type DbOrganization = typeof organizations.$inferSelect;
export type DbCourse = typeof courses.$inferSelect;
export type DbEnrollment = typeof enrollments.$inferSelect;
