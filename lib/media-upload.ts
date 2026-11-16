"use client";

import { MAX_UPLOAD_BYTES, MAX_UPLOAD_BYTES_DEMO, enMo } from "./limites-upload";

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

// Réexporté pour ne pas casser les appelants : la valeur, elle, vit
// désormais dans un seul fichier — voir lib/limites-upload.ts.
export { MAX_UPLOAD_BYTES };

export async function uploadFile(file: File): Promise<UploadedFile> {
  const avecBase = await useDatabase();
  // Deux plafonds distincts : sans base, le fichier finit encodé dans le
  // navigateur, où la place est bien plus étroite.
  const plafond = avecBase ? MAX_UPLOAD_BYTES : MAX_UPLOAD_BYTES_DEMO;

  if (file.size > plafond) {
    throw new UploadError(
      `Fichier trop volumineux (${enMo(file.size)}, maximum ${enMo(plafond)}). ` +
        (avecBase
          ? // Surtout pas « compressez-le » : c'est ce conseil qui a produit
            // des PowerPoint recompressés, illisibles par la visionneuse.
            `Hébergez-le ailleurs — Google Drive, OneDrive, Canva — et collez son lien de partage.`
          : `Le mode démonstration range les fichiers dans le navigateur, dont l'espace est limité.`)
    );
  }

  if (avecBase) {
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

/**
 * Range une image encodée (`data:`) comme un fichier importé, et rend son
 * adresse.
 *
 * Les illustrations produites par l'IA reviennent encodées. Posées telles
 * quelles dans le cours, elles en faisaient partie : huit images d'un à
 * deux mégaoctets pèsent, une fois encodées, plus de dix mégaoctets de JSON
 * — renvoyés en entier à chaque enregistrement, à chaque ouverture du cours
 * par un étudiant, et à deux doigts de la limite de 25 Mo du serveur. Un
 * diaporama illustré par leçon l'aurait franchie.
 *
 * Rangée à part, l'image ne coûte au cours qu'une adresse de quelques
 * dizaines d'octets, et le navigateur la met en cache une fois pour toutes.
 *
 * Ne lève jamais : en cas d'échec — mode démonstration saturé, réseau — on
 * rend l'image encodée d'origine. Une illustration lourde vaut mieux qu'une
 * illustration perdue.
 */
export async function rangerImage(dataUrl: string, nom = "illustration"): Promise<string> {
  if (!dataUrl.startsWith("data:")) return dataUrl;
  try {
    const blob = await (await fetch(dataUrl)).blob();
    const ext = (blob.type.split("/")[1] ?? "png").replace("jpeg", "jpg").replace(/[^a-z0-9]/g, "");
    const propre = nom.replace(/[^A-Za-z0-9À-ÿ _-]+/g, " ").trim().slice(0, 60) || "illustration";
    const { url } = await uploadFile(new File([blob], `${propre}.${ext || "png"}`, { type: blob.type }));
    return url;
  } catch {
    return dataUrl;
  }
}
