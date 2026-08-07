import crypto from "node:crypto";

// ============================================================
// Chiffrement des secrets stockés en base (clés API des clients).
// AES-256-GCM : confidentialité + intégrité authentifiée.
// La clé maîtresse vient de ENCRYPTION_KEY (32 octets en hex ou base64).
// ============================================================

const ALGO = "aes-256-gcm";

function masterKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) {
    throw new Error(
      "ENCRYPTION_KEY manquante. Générez-la avec : node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
    );
  }
  const buf = /^[0-9a-f]{64}$/i.test(raw)
    ? Buffer.from(raw, "hex")
    : Buffer.from(raw, "base64");
  if (buf.length !== 32) {
    throw new Error("ENCRYPTION_KEY doit faire 32 octets (64 caractères hex).");
  }
  return buf;
}

/** Chiffre un secret. Format retourné : iv.tag.ciphertext (base64). */
export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, masterKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${enc.toString("base64")}`;
}

/** Déchiffre un secret produit par encryptSecret. */
export function decryptSecret(payload: string): string {
  const [ivB64, tagB64, dataB64] = payload.split(".");
  if (!ivB64 || !tagB64 || !dataB64) throw new Error("Secret chiffré illisible");
  const decipher = crypto.createDecipheriv(
    ALGO,
    masterKey(),
    Buffer.from(ivB64, "base64")
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

/** Aperçu masqué d'une clé : "sk-a…7Hq2". */
export function previewKey(key: string): string {
  if (key.length <= 10) return "•".repeat(key.length);
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}

/** Empreinte SHA-256 (jetons de session — jamais stockés en clair). */
export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/** Jeton opaque cryptographiquement sûr. */
export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}
