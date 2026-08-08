// Informations de contact éditables — stockées en localStorage

export interface ContactEmail {
  id:    string;
  label: string;
  email: string;
}

export interface ContactPhone {
  id:     string;
  label:  string;
  number: string;
}

export interface ContactInfo {
  companyName:  string;
  emails:       ContactEmail[];
  phones:       ContactPhone[];
  address:      string;
  city:         string;
  country:      string;
  postalCode:   string;
  mapUrl:       string;
  responseTime: string;
  linkedin:     string;
  twitter:      string;
}

const STORAGE_KEY = "ai-darasa-contact-info";

export const DEFAULT_CONTACT: ContactInfo = {
  companyName:  "AI Darasa",
  emails: [
    { id: "e1", label: "Contact général", email: "contact@aidarasa.com" },
    { id: "e2", label: "Support technique", email: "support@aidarasa.com" },
  ],
  phones: [
    { id: "p1", label: "Principal", number: "+33 1 23 45 67 89" },
  ],
  address:      "123 Avenue de l'Innovation",
  city:         "Paris",
  country:      "France",
  postalCode:   "75001",
  mapUrl:       "",
  responseTime: "Sous 24h ouvrées",
  linkedin:     "",
  twitter:      "",
};

export function loadContactInfo(): ContactInfo {
  if (typeof window === "undefined") return DEFAULT_CONTACT;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONTACT;
    return { ...DEFAULT_CONTACT, ...JSON.parse(raw) } as ContactInfo;
  } catch {
    return DEFAULT_CONTACT;
  }
}

export function saveContactInfo(info: ContactInfo): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(info));
  } catch {}
}

export function resetContactInfo(): void {
  if (typeof window === "undefined") return;
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
}
