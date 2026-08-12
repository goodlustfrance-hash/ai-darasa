// Formations en vedette affichées sur la homepage quand il n'y a pas de vraies formations

export interface FeaturedCourse {
  id:             string;
  title:          string;
  description:    string;
  category:       string;
  modules:        number;
  lessons:        number;
  cover_gradient: string;
  cover_image?:   string;
  price?:         number;
  currency?:      string;
}

export const DEFAULT_FEATURED: FeaturedCourse[] = [
  { id: "d1", title: "Intelligence Artificielle & Machine Learning", description: "Maîtrisez les fondamentaux de l'IA et du ML appliqués aux métiers.", modules: 5, lessons: 24, cover_gradient: "from-violet-600 to-blue-500",  category: "IA & Data"      },
  { id: "d2", title: "Développement Web Full-Stack Moderne",          description: "React, Node.js, bases de données et déploiement cloud.",          modules: 4, lessons: 18, cover_gradient: "from-blue-500 to-cyan-400",    category: "Développement"  },
  { id: "d3", title: "Design UX/UI Professionnel",                    description: "Créez des interfaces utilisateur modernes et accessibles.",         modules: 6, lessons: 30, cover_gradient: "from-pink-500 to-purple-500",  category: "Design"         },
];

export const GRADIENT_OPTIONS = [
  { label: "Violet → Bleu",  value: "from-violet-600 to-blue-500"  },
  { label: "Bleu → Cyan",    value: "from-blue-500 to-cyan-400"    },
  { label: "Rose → Violet",  value: "from-pink-500 to-purple-500"  },
  { label: "Vert → Teal",    value: "from-emerald-500 to-teal-400" },
  { label: "Orange → Ambre", value: "from-orange-500 to-amber-400" },
  { label: "Rouge → Rose",   value: "from-red-500 to-pink-500"     },
  { label: "Indigo → Bleu",  value: "from-indigo-600 to-blue-500"  },
  { label: "Teal → Vert",    value: "from-teal-500 to-green-400"   },
  // Mêmes fonds neutres que dans le Course Builder : un visuel sur fond
  // blanc n'a pas à être noyé sous un dégradé.
  { label: "Blanc",          value: "from-white to-white"           },
  { label: "Transparent",    value: "from-transparent to-transparent" },
];

const KEY = "ai-darasa-featured-courses";

export function loadFeaturedCourses(): FeaturedCourse[] {
  if (typeof window === "undefined") return DEFAULT_FEATURED;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_FEATURED;
    return JSON.parse(raw) as FeaturedCourse[];
  } catch {
    return DEFAULT_FEATURED;
  }
}

export function saveFeaturedCourses(courses: FeaturedCourse[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(courses));
    window.dispatchEvent(new Event("featured-courses-changed"));
  } catch {}
}

export function resetFeaturedCourses(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event("featured-courses-changed"));
}
