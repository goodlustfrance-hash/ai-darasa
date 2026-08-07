// ============================================================
// Polices disponibles dans l'éditeur (piles système, sans
// téléchargement externe : rendu identique hors ligne et à l'export).
// ============================================================

export interface FontOption {
  label: string;
  value: string;
  category: "Sans-serif" | "Serif" | "Monospace" | "Fantaisie";
}

export const FONTS: FontOption[] = [
  { label: "Par défaut", value: "", category: "Sans-serif" },
  { label: "Inter / Système", value: "var(--font-sans), system-ui, sans-serif", category: "Sans-serif" },
  { label: "Segoe UI", value: '"Segoe UI", Tahoma, sans-serif', category: "Sans-serif" },
  { label: "Helvetica", value: '"Helvetica Neue", Helvetica, Arial, sans-serif', category: "Sans-serif" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif", category: "Sans-serif" },
  { label: "Trebuchet", value: '"Trebuchet MS", sans-serif', category: "Sans-serif" },
  { label: "Tahoma", value: "Tahoma, sans-serif", category: "Sans-serif" },

  { label: "Georgia", value: "Georgia, serif", category: "Serif" },
  { label: "Times New Roman", value: '"Times New Roman", Times, serif', category: "Serif" },
  { label: "Garamond", value: 'Garamond, "Palatino Linotype", serif', category: "Serif" },
  { label: "Cambria", value: "Cambria, Georgia, serif", category: "Serif" },
  { label: "Book Antiqua", value: '"Book Antiqua", Palatino, serif', category: "Serif" },

  { label: "Consolas", value: 'Consolas, "Courier New", monospace', category: "Monospace" },
  { label: "Courier New", value: '"Courier New", Courier, monospace', category: "Monospace" },
  { label: "Cascadia Code", value: '"Cascadia Code", ui-monospace, monospace', category: "Monospace" },

  { label: "Impact", value: "Impact, Haettenschweiler, sans-serif", category: "Fantaisie" },
  { label: "Comic Sans", value: '"Comic Sans MS", cursive', category: "Fantaisie" },
  { label: "Brush Script", value: '"Brush Script MT", cursive', category: "Fantaisie" },
  { label: "Papyrus", value: "Papyrus, fantasy", category: "Fantaisie" },
];

export const FONT_CATEGORIES = [
  "Sans-serif",
  "Serif",
  "Monospace",
  "Fantaisie",
] as const;
