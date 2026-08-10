"use client";

// ============================================================
// Import de fichier — une seule porte d'entrée pour l'interface.
//
// Avec une base de données, le fichier part vers /api/media et seule son
// URL revient : le cours reste léger et s'enregistre. Sans base (mode
// démonstration), on retombe sur l'encodage en data:URL, qui vit dans le
// navigateur.
// ============================================================

export interface UploadedFile {
  url: string;
  name: string;
  size: number;
  mime: string;
}

export class UploadError extends Error {}

let dbMode: boolean | null = null;

async function useDatabase(): Promise<boolean> {
  if (dbMode !== null) return dbMode;
  try {
    const res = await fetch("/api/admin/status", { cache: "no-store" });
    const data = await res.json();
    dbMode = Boolean(data?.database?.configured);
  } catch {
    dbMode = false;
  }
  return dbMode;
}

/** Limite côté serveur (Vercel refuse les requêtes au-delà de 4,5 Mo). */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export async function uploadFile(file: File): Promise<UploadedFile> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new UploadError(
      `Fichier trop volumineux (${(file.size / 1024 / 1024).toFixed(1)} Mo, maximum 4 Mo). Compressez-le, ou hébergez-le ailleurs et collez son URL.`
    );
  }

  if (await useDatabase()) {
    const body = new FormData();
    body.append("file", file);
    const res = await fetch("/api/media", { method: "POST", body });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new UploadError(data.error ?? "Import impossible.");
    return data as UploadedFile;
  }

  // Mode démonstration : le fichier reste dans le navigateur
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new UploadError("Ce fichier n'a pas pu être lu."));
    reader.readAsDataURL(file);
  });

  return {
    url,
    name: file.name || "document",
    size: file.size,
    mime: file.type || "application/octet-stream",
  };
}
