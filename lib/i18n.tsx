"use client";

import * as React from "react";
import { ar, es, pt } from "./i18n-more";

export type Lang = "fr" | "en" | "es" | "pt" | "ar";

/**
 * Langues proposées. `dir` compte autant que le libellé : l'arabe se lit de
 * droite à gauche, et une page qui l'ignore devient illisible.
 */
export const LANGS: { code: Lang; label: string; short: string; dir: "ltr" | "rtl" }[] = [
  { code: "fr", label: "Français",  short: "FR", dir: "ltr" },
  { code: "en", label: "English",   short: "EN", dir: "ltr" },
  { code: "es", label: "Español",   short: "ES", dir: "ltr" },
  { code: "pt", label: "Português", short: "PT", dir: "ltr" },
  { code: "ar", label: "العربية",   short: "AR", dir: "rtl" },
];

export function dirDe(lang: Lang): "ltr" | "rtl" {
  return LANGS.find((l) => l.code === lang)?.dir ?? "ltr";
}

export const TRANSLATIONS = {
  fr: {
    nav: {
      courses: "Formations",
      how: "Comment ça marche",
      testimonials: "Témoignages",
      pricing: "Tarifs",
      contact: "Contact",
      login: "Connexion",
      register: "S'inscrire gratuitement",
      dashboard: "Tableau de bord",
    },
    hero: {
      badge: "✦ Plateforme LMS propulsée par l'IA",
      line1: "Apprenez.",
      line2: "Formez.",
      line3: "Évoluez ensemble.",
      desc: "AI Darasa génère des formations complètes en quelques secondes — cours IA, voix off neurale, quiz interactifs et certificats PDF. Pour les formateurs et les apprenants.",
      searchPlaceholder: "Rechercher une formation…",
      searchBtn: "Chercher",
      ctaMain: "Créer un compte gratuit",
      ctaLogin: "Se connecter",
      ctaDashboard: "Mon tableau de bord",
    },
    features: [
      { title: "Cours IA en 30 s",     desc: "Saisissez un sujet, l'IA génère modules, leçons et quiz." },
      { title: "Voix neurale",          desc: "14 voix réalistes FR/EN synchronisées automatiquement." },
      { title: "Analytics temps réel", desc: "Progression de chaque apprenant, leçon par leçon." },
      { title: "Certificat PDF",        desc: "Généré automatiquement à 100 % de complétion du cours." },
    ],
    courses: {
      title: "Formations",
      titleAccent: "populaires",
      subtitle: "Rejoignez des milliers d'apprenants et développez vos compétences avec nos meilleures formations.",
      demo: "Exemples · Les formations réelles apparaîtront ici",
      empty: "Aucune formation ne correspond à votre recherche.",
      free: "Gratuit",
      enroll: "S'inscrire",
      details: "Voir la formation",
      module: "module",
      lesson: "leçon",
    },
    builder: {
      badge: "✦ Powered by AI",
      title: "Votre cours, de zéro à publié,",
      titleAccent: "en quelques minutes.",
      desc: "Décrivez votre sujet. AI Darasa construit la structure, rédige le contenu de chaque leçon, enregistre la voix off et génère les quiz. Vous n'avez qu'à relire et publier.",
      ctaMain: "Créer mon premier cours",
      ctaBuilder: "Voir le builder",
      features: [
        "Génération IA : titre, modules, leçons, quiz",
        "Voix off neurale (14 voix FR/EN) en 1 clic",
        "Analytics et progression par apprenant",
        "Certificat PDF automatique à 100 %",
      ],
    },
    how: {
      title: "Comment ça",
      titleAccent: "marche ?",
      subtitle: "Quatre étapes simples pour passer du zéro au certificat.",
      steps: [
        { title: "Créez votre compte",       desc: "Inscription gratuite en moins d'une minute. Choisissez votre rôle : formateur ou apprenant." },
        { title: "Choisissez une formation", desc: "Parcourez le catalogue, rejoignez l'organisation de votre formateur et commencez." },
        { title: "Apprenez à votre rythme", desc: "Suivez les leçons avec voix off, répondez aux quiz et progressez module par module." },
        { title: "Obtenez votre certificat",desc: "Terminez le cours à 100 % et téléchargez votre certificat PDF officiel." },
      ],
    },
    testimonials: {
      badge: "✦ Ils nous font confiance",
      title: "Des apprenants qui",
      titleAccent: "progressent vraiment",
      subtitle: "Rejoignez des milliers d'étudiants et de formateurs qui transforment leurs compétences avec AI Darasa.",
      community: "Rejoignez notre communauté",
      communityCount: "+2 000 apprenants",
      items: [
        { initials: "SM", name: "Sophie Marchand", role: "Développeuse Full-Stack",  gradient: "linear-gradient(135deg,#7c3aed,#2563eb)", achievement: "Cours créé en 12 minutes",        text: "La plateforme est incroyable ! Les cours générés par l'IA sont clairs et structurés. La voix off rend l'apprentissage tellement plus agréable qu'un simple texte." },
        { initials: "KB", name: "Karim Benali",    role: "Chef de projet digital",   gradient: "linear-gradient(135deg,#0891b2,#059669)", achievement: "Certificat obtenu en 3 semaines", text: "J'ai obtenu mon certificat en trois semaines. Les quiz interactifs m'ont vraiment aidé à valider mes connaissances à chaque étape du parcours." },
        { initials: "AT", name: "Aïda Traoré",     role: "Data Analyst & Formatrice", gradient: "linear-gradient(135deg,#f97316,#dc2626)", achievement: "30 étudiants formés en 1 mois",   text: "En tant que formatrice, AI Darasa m'a permis de créer mes cours en quelques heures seulement. Mes étudiants adorent l'interface intuitive !" },
      ],
    },
    profiles: {
      title: "Une plateforme",
      titleAccent: "pour chaque profil",
      trainer: {
        title: "Formateur · Admin PRO",
        subtitle: "Créez et gérez votre académie",
        features: [
          "Générez des cours complets avec l'IA en quelques secondes",
          "Éditeur drag & drop : textes, images, vidéos, quiz, iframes",
          "Voix off neurale (14 voix FR/EN) et sous-titres automatiques",
          "Gérez les inscriptions et les accès de vos étudiants",
          "Personnalisez l'interface à vos couleurs (marque blanche)",
        ],
        cta: "Créer mon espace formateur",
      },
      student: {
        title: "Apprenant · Étudiant",
        subtitle: "Apprenez à votre rythme",
        features: [
          "Accédez aux formations assignées par votre formateur",
          "Lecteur immersif avec voix off et navigation module par module",
          "Quiz interactifs avec correction et explication immédiates",
          "Suivez votre progression leçon par leçon",
          "Obtenez un certificat PDF à la fin de chaque parcours",
        ],
        cta: "Rejoindre une formation",
      },
    },
    cta: {
      badge: "✦ Commencez dès aujourd'hui — c'est gratuit",
      title: "Votre académie, vos règles,",
      titleLine2: "votre succès.",
      desc: "Créez gratuitement votre espace formateur ou rejoignez une formation existante en quelques secondes.",
      main: "Créer un compte gratuit",
      login: "Se connecter",
    },
    footer: {
      tagline: "Plateforme LMS propulsée par l'IA",
      rights: "Tous droits réservés.",
      courses: "Formations",
      contact: "Contact",
      login: "Connexion",
      register: "Inscription",
    },
  },
  en: {
    nav: {
      courses: "Courses",
      how: "How it works",
      testimonials: "Testimonials",
      pricing: "Pricing",
      contact: "Contact",
      login: "Sign in",
      register: "Get started free",
      dashboard: "Dashboard",
    },
    hero: {
      badge: "✦ AI-Powered Learning Platform",
      line1: "Learn.",
      line2: "Teach.",
      line3: "Grow together.",
      desc: "AI Darasa generates complete courses in seconds — AI courses, neural voiceover, interactive quizzes and PDF certificates. For trainers and learners.",
      searchPlaceholder: "Search for a course…",
      searchBtn: "Search",
      ctaMain: "Create free account",
      ctaLogin: "Sign in",
      ctaDashboard: "My dashboard",
    },
    features: [
      { title: "AI Course in 30s",       desc: "Enter a topic, AI generates modules, lessons and quizzes." },
      { title: "Neural Voice",            desc: "14 realistic FR/EN voices synced automatically." },
      { title: "Real-time Analytics",    desc: "Track each learner's progress, lesson by lesson." },
      { title: "PDF Certificate",        desc: "Auto-generated upon 100% course completion." },
    ],
    courses: {
      title: "Popular",
      titleAccent: "Courses",
      subtitle: "Join thousands of learners and develop your skills with our best courses.",
      demo: "Examples · Real courses will appear here",
      empty: "No course matches your search.",
      free: "Free",
      enroll: "Enroll",
      details: "View course",
      module: "module",
      lesson: "lesson",
    },
    builder: {
      badge: "✦ Powered by AI",
      title: "Your course, from zero to published,",
      titleAccent: "in minutes.",
      desc: "Describe your topic. AI Darasa builds the structure, writes each lesson, records the voiceover and generates quizzes. Just review and publish.",
      ctaMain: "Create my first course",
      ctaBuilder: "See the builder",
      features: [
        "AI generation: title, modules, lessons, quizzes",
        "Neural voiceover (14 FR/EN voices) in 1 click",
        "Analytics and progress per learner",
        "Automatic PDF certificate at 100%",
      ],
    },
    how: {
      title: "How does it",
      titleAccent: "work?",
      subtitle: "Four simple steps from zero to certificate.",
      steps: [
        { title: "Create your account",  desc: "Free signup in under a minute. Choose your role: trainer or learner." },
        { title: "Choose a course",      desc: "Browse the catalog, join your trainer's organization and get started." },
        { title: "Learn at your pace",   desc: "Follow lessons with voiceover, answer quizzes and progress module by module." },
        { title: "Get your certificate", desc: "Complete the course 100% and download your official PDF certificate." },
      ],
    },
    testimonials: {
      badge: "✦ They trust us",
      title: "Learners who",
      titleAccent: "truly progress",
      subtitle: "Join thousands of students and trainers transforming their skills with AI Darasa.",
      community: "Join our community",
      communityCount: "+2,000 learners",
      items: [
        { initials: "SM", name: "Sophie Marchand", role: "Full-Stack Developer",      gradient: "linear-gradient(135deg,#7c3aed,#2563eb)", achievement: "Course created in 12 minutes",       text: "The platform is incredible! AI-generated courses are clear and structured. The voiceover makes learning so much more enjoyable than plain text." },
        { initials: "KB", name: "Karim Benali",    role: "Digital Project Manager",  gradient: "linear-gradient(135deg,#0891b2,#059669)", achievement: "Certificate obtained in 3 weeks",  text: "I got my certificate in three weeks. The interactive quizzes really helped me validate my knowledge at each step of the journey." },
        { initials: "AT", name: "Aïda Traoré",     role: "Data Analyst & Trainer",   gradient: "linear-gradient(135deg,#f97316,#dc2626)", achievement: "30 students trained in 1 month",  text: "As a trainer, AI Darasa allowed me to create courses in just a few hours. My students love the intuitive interface!" },
      ],
    },
    profiles: {
      title: "A platform",
      titleAccent: "for every profile",
      trainer: {
        title: "Trainer · PRO Admin",
        subtitle: "Create and manage your academy",
        features: [
          "Generate complete courses with AI in seconds",
          "Drag & drop editor: text, images, videos, quizzes, iframes",
          "Neural voiceover (14 FR/EN voices) and automatic subtitles",
          "Manage enrollments and student access",
          "Customize the interface to your brand (white-label)",
        ],
        cta: "Create my trainer space",
      },
      student: {
        title: "Learner · Student",
        subtitle: "Learn at your own pace",
        features: [
          "Access courses assigned by your trainer",
          "Immersive player with voiceover and module-by-module navigation",
          "Interactive quizzes with instant correction and explanation",
          "Track your progress lesson by lesson",
          "Get a PDF certificate at the end of each course",
        ],
        cta: "Join a course",
      },
    },
    cta: {
      badge: "✦ Start today — it's free",
      title: "Your academy, your rules,",
      titleLine2: "your success.",
      desc: "Create your trainer space for free or join an existing course in seconds.",
      main: "Create free account",
      login: "Sign in",
    },
    footer: {
      tagline: "AI-Powered Learning Platform",
      rights: "All rights reserved.",
      courses: "Courses",
      contact: "Contact",
      login: "Sign in",
      register: "Sign up",
    },
  },
  es,
  pt,
  ar,
} as const;

export type T = typeof TRANSLATIONS.fr;

type Ctx = { lang: Lang; setLang: (l: Lang) => void };
const LangContext = React.createContext<Ctx>({ lang: "fr", setLang: () => {} });

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = React.useState<Lang>("fr");

  React.useEffect(() => {
    let choisie: Lang | null = null;
    try {
      const stored = localStorage.getItem("ai-darasa-lang") as Lang | null;
      if (stored && LANGS.some((l) => l.code === stored)) choisie = stored;
    } catch {}

    // Aucun choix enregistré : on suit la langue du navigateur. Un visiteur
    // hispanophone ou arabophone ne doit pas commencer par du français.
    if (!choisie && typeof navigator !== "undefined") {
      for (const pref of navigator.languages ?? [navigator.language]) {
        const code = pref.slice(0, 2).toLowerCase() as Lang;
        if (LANGS.some((l) => l.code === code)) {
          choisie = code;
          break;
        }
      }
    }

    if (choisie) appliquer(choisie);
  }, []);

  /** Met à jour l'état ET les attributs du document (langue et sens de lecture). */
  function appliquer(l: Lang) {
    setLangState(l);
    try {
      document.documentElement.lang = l;
      document.documentElement.dir = dirDe(l);
    } catch {}
  }

  function setLang(l: Lang) {
    appliquer(l);
    try {
      localStorage.setItem("ai-darasa-lang", l);
    } catch {}
  }

  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export function useLang() { return React.useContext(LangContext); }
export function useT(): T  { const { lang } = useLang(); return TRANSLATIONS[lang] as unknown as T; }
