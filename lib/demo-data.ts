import type { Course, Enrollment, Organization, User } from "./types";

// ============================================================
// Données de démonstration — utilisées quand DATABASE_URL n'est pas
// configuré (.env absent) pour explorer l'app immédiatement.
// Images : Unsplash (libres d'utilisation).
// ============================================================

const img = (id: string, w = 1200) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=60`;

export const demoOrganizations: Organization[] = [
  {
    id: "org-darasa",
    name: "AI Darasa",
    logo_url: null,
    primary_color: "#8b5cf6",
    secondary_color: "#06b6d4",
    domain: null,
    created_at: "2026-01-15T09:00:00Z",
  },
  {
    id: "org-acme",
    name: "Acme Formation",
    logo_url: null,
    primary_color: "#f97316",
    secondary_color: "#eab308",
    domain: "acme-formation.fr",
    created_at: "2026-03-02T14:30:00Z",
  },
  {
    id: "org-novatech",
    name: "NovaTech Academy",
    logo_url: null,
    primary_color: "#10b981",
    secondary_color: "#3b82f6",
    domain: "novatech.io",
    created_at: "2026-05-21T10:00:00Z",
  },
];

export const demoUsers: User[] = [
  { id: "u-super", org_id: null, role: "SUPER_ADMIN", email: "owner@aidarasa.com", name: "Awa Diallo" },
  { id: "u-pro", org_id: "org-acme", role: "PRO_ADMIN", email: "admin@acme-formation.fr", name: "Karim Benali" },
  { id: "u-student", org_id: "org-acme", role: "STUDENT", email: "sam@exemple.fr", name: "Sam Lefèvre" },
];

export const demoCourses: Course[] = [
  {
    id: "course-ia-gen",
    org_id: "org-acme",
    title: "Maîtriser l'IA Générative en entreprise",
    description:
      "Un parcours complet pour comprendre, utiliser et déployer les modèles d'IA générative dans un contexte professionnel : prompts, RAG, agents et gouvernance.",
    objectives: [
      "Comprendre le fonctionnement des grands modèles de langage",
      "Rédiger des prompts efficaces et reproductibles",
      "Concevoir un pipeline RAG sur des documents internes",
      "Évaluer les risques et mettre en place une gouvernance IA",
    ],
    cover_gradient: "from-violet-500 via-purple-500 to-cyan-400",
    cover_image: img("photo-1620712943543-bcc4688e7485"),
    is_published: true,
    created_at: "2026-06-10T08:00:00Z",
    modules: [
      {
        id: "mod-1",
        course_id: "course-ia-gen",
        title: "Fondamentaux des LLMs",
        order: 0,
        lessons: [
          {
            id: "les-1-1",
            module_id: "mod-1",
            title: "Qu'est-ce qu'un grand modèle de langage ?",
            text_content:
              "Un grand modèle de langage (LLM) est un réseau de neurones entraîné sur d'immenses corpus de textes pour prédire le mot suivant d'une séquence. Cette capacité, en apparence simple, fait émerger des compétences remarquables : raisonnement, synthèse, traduction, génération de code.\n\nL'architecture dominante est le Transformer, introduit en 2017. Son mécanisme d'attention permet au modèle de pondérer l'importance de chaque mot du contexte, quelle que soit sa position dans la phrase.\n\nDans cette leçon, nous verrons comment le pré-entraînement, le fine-tuning et l'alignement (RLHF) transforment un simple prédicteur statistique en assistant utile et sûr.",
            audio_url: null,
            subtitles_vtt_fr:
              "WEBVTT\n\n00:00:00.000 --> 00:00:06.000\nUn grand modèle de langage est un réseau de neurones\n\n00:00:06.000 --> 00:00:12.000\nentraîné pour prédire le mot suivant d'une séquence.",
            subtitles_vtt_en:
              "WEBVTT\n\n00:00:00.000 --> 00:00:06.000\nA large language model is a neural network\n\n00:00:06.000 --> 00:00:12.000\ntrained to predict the next word in a sequence.",
            attachments: [
              {
                id: "att-1",
                name: "Attention Is All You Need (article fondateur).pdf",
                url: "https://arxiv.org/pdf/1706.03762",
              },
              {
                id: "att-2",
                name: "Fiche récap — Vocabulaire des LLMs.pdf",
                url: "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf",
              },
            ],
            blocks: [
              { id: "b1", type: "heading", content: "Qu'est-ce qu'un LLM ?", level: 1 },
              {
                id: "b2",
                type: "text",
                content:
                  "Un grand modèle de langage (LLM) est un réseau de neurones entraîné sur d'immenses corpus de textes pour prédire le mot suivant d'une séquence. Cette capacité fait émerger des compétences remarquables : raisonnement, synthèse, traduction, génération de code.",
              },
              {
                id: "b2i",
                type: "image",
                url: img("photo-1677442136019-21780ecad995"),
                caption: "Les réseaux de neurones transforment le texte en représentations mathématiques.",
              },
              {
                id: "b3",
                type: "video",
                url: "https://www.youtube.com/embed/zjkBMFhNj_g",
                title: "Introduction aux LLMs (Andrej Karpathy)",
              },
              {
                id: "b4",
                type: "code",
                language: "python",
                content:
                  "from transformers import pipeline\n\ngenerator = pipeline('text-generation')\nprint(generator('L\\'IA générative permet de'))",
              },
              {
                id: "b5",
                type: "quiz",
                title: "Vérifiez vos acquis",
                questions: [
                  {
                    id: "q1",
                    question: "Quelle architecture est à la base des LLMs modernes ?",
                    options: ["Les réseaux convolutifs (CNN)", "Le Transformer", "Les arbres de décision", "Les chaînes de Markov"],
                    correct_index: 1,
                    explanation:
                      "Le Transformer (2017) et son mécanisme d'attention sont au cœur de tous les LLMs modernes comme GPT, Claude ou Gemini.",
                  },
                  {
                    id: "q2",
                    question: "Que fait fondamentalement un LLM lors de la génération ?",
                    options: [
                      "Il cherche la réponse dans une base de données",
                      "Il prédit le token suivant le plus probable",
                      "Il exécute des règles logiques codées à la main",
                      "Il copie des textes de son corpus",
                    ],
                    correct_index: 1,
                    explanation:
                      "Un LLM génère du texte token par token, en prédisant à chaque étape le token le plus probable compte tenu du contexte.",
                  },
                ],
              },
            ],
            order: 0,
          },
          {
            id: "les-1-2",
            module_id: "mod-1",
            title: "Tokens, contexte et température",
            text_content:
              "Les LLMs ne lisent pas des mots mais des tokens : des fragments de texte issus d'un vocabulaire fixe. La fenêtre de contexte définit la quantité de texte que le modèle peut considérer simultanément.\n\nLa température contrôle la créativité : proche de 0, le modèle est déterministe et factuel ; proche de 1, il devient créatif mais moins fiable.",
            audio_url: null,
            subtitles_vtt_fr: null,
            subtitles_vtt_en: null,
            blocks: [
              { id: "b6", type: "heading", content: "Tokens et paramètres de génération", level: 1 },
              {
                id: "b7",
                type: "text",
                content:
                  "Les LLMs ne lisent pas des mots mais des tokens. La température contrôle le compromis entre créativité et fiabilité des réponses.",
              },
              {
                id: "b7i",
                type: "image",
                url: img("photo-1555949963-aa79dcee981c"),
                caption: "Chaque phrase est découpée en tokens avant d'être traitée par le modèle.",
              },
              {
                id: "b7v",
                type: "video",
                url: "https://www.youtube.com/embed/kCc8FmEb1nY",
                title: "Construire GPT à partir de zéro — comprendre les tokens (Karpathy)",
              },
            ],
            order: 1,
          },
        ],
      },
      {
        id: "mod-2",
        course_id: "course-ia-gen",
        title: "Prompt Engineering avancé",
        order: 1,
        lessons: [
          {
            id: "les-2-1",
            module_id: "mod-2",
            title: "Structurer un prompt professionnel",
            text_content:
              "Un prompt efficace suit une structure : rôle, contexte, tâche, contraintes, format de sortie. Nous verrons les techniques few-shot, chain-of-thought et l'usage des délimiteurs.",
            audio_url: null,
            subtitles_vtt_fr: null,
            subtitles_vtt_en: null,
            blocks: [
              { id: "b8", type: "heading", content: "Anatomie d'un prompt efficace", level: 1 },
              {
                id: "b9",
                type: "text",
                content:
                  "Un prompt professionnel définit un rôle, un contexte, une tâche précise, des contraintes et un format de sortie attendu.",
              },
              {
                id: "b9i",
                type: "image",
                url: img("photo-1516321318423-f06f85e504b3"),
                caption: "Itérer sur ses prompts : la clé d'un résultat professionnel.",
              },
              {
                id: "b10",
                type: "quiz",
                title: "Quiz — Prompt Engineering",
                questions: [
                  {
                    id: "q3",
                    question: "Quelle technique consiste à fournir des exemples dans le prompt ?",
                    options: ["Zero-shot", "Few-shot", "Fine-tuning", "RAG"],
                    correct_index: 1,
                    explanation:
                      "Le few-shot prompting fournit quelques exemples entrée/sortie pour guider le modèle vers le format et le style attendus.",
                  },
                ],
              },
            ],
            order: 0,
          },
        ],
      },
      {
        id: "mod-3",
        course_id: "course-ia-gen",
        title: "RAG et données d'entreprise",
        order: 2,
        lessons: [
          {
            id: "les-3-1",
            module_id: "mod-3",
            title: "Concevoir un pipeline RAG",
            text_content:
              "Le Retrieval-Augmented Generation combine recherche documentaire et génération : les documents pertinents sont retrouvés par similarité vectorielle puis injectés dans le contexte du modèle.",
            audio_url: null,
            subtitles_vtt_fr: null,
            subtitles_vtt_en: null,
            blocks: [
              { id: "b11", type: "heading", content: "Le pipeline RAG", level: 1 },
              {
                id: "b12",
                type: "text",
                content:
                  "Le RAG ancre les réponses du modèle dans vos documents : découpage, vectorisation, recherche par similarité, puis génération augmentée.",
              },
              {
                id: "b12v",
                type: "video",
                url: "https://www.youtube.com/embed/T-D1OfcDW1M",
                title: "What is Retrieval-Augmented Generation? (IBM)",
              },
              {
                id: "b12i",
                type: "image",
                url: img("photo-1544383835-bda2bc66a55d"),
                caption: "Vos documents internes deviennent la source de vérité du modèle.",
              },
            ],
            order: 0,
          },
        ],
      },
    ],
  },
  {
    id: "course-nocode",
    org_id: "org-acme",
    title: "Automatisation No-Code pour PME",
    description:
      "Connectez vos outils métiers et automatisez vos processus répétitifs sans écrire une ligne de code.",
    objectives: [
      "Cartographier ses processus automatisables",
      "Construire des workflows multi-outils",
      "Mesurer le ROI de l'automatisation",
    ],
    cover_gradient: "from-orange-500 via-amber-500 to-yellow-400",
    cover_image: img("photo-1460925895917-afdab827c52f"),
    is_published: true,
    created_at: "2026-07-01T08:00:00Z",
    modules: [
      {
        id: "mod-nc-1",
        course_id: "course-nocode",
        title: "Cartographier ses processus",
        order: 0,
        lessons: [
          {
            id: "les-nc-1",
            module_id: "mod-nc-1",
            title: "Identifier les tâches automatisables",
            text_content:
              "Toute tâche répétitive, basée sur des règles et impliquant un transfert de données entre outils est candidate à l'automatisation.",
            audio_url: null,
            subtitles_vtt_fr: null,
            subtitles_vtt_en: null,
            blocks: [
              { id: "bn1", type: "heading", content: "Les critères d'automatisation", level: 1 },
              {
                id: "bn2",
                type: "text",
                content:
                  "Fréquence, règles claires, volume : les trois critères qui font d'une tâche une bonne candidate à l'automatisation.",
              },
              {
                id: "bn2i",
                type: "image",
                url: img("photo-1454165804606-c3d57bc86b40"),
                caption: "Cartographiez vos processus avant d'automatiser.",
              },
              {
                id: "bn3",
                type: "quiz",
                title: "Quiz — Processus automatisables",
                questions: [
                  {
                    id: "qn1",
                    question: "Quel processus est le MEILLEUR candidat à l'automatisation ?",
                    options: [
                      "Une négociation commerciale complexe",
                      "La copie hebdomadaire de données d'un formulaire vers un tableur",
                      "Un entretien annuel d'évaluation",
                      "Une décision stratégique d'investissement",
                    ],
                    correct_index: 1,
                    explanation:
                      "Répétitive, basée sur des règles simples et fréquente : la copie de données coche les trois critères d'automatisation.",
                  },
                ],
              },
            ],
            order: 0,
          },
        ],
      },
    ],
  },
  {
    id: "course-cyber",
    org_id: "org-novatech",
    title: "Cybersécurité : les fondamentaux",
    description:
      "Adoptez les bons réflexes de sécurité numérique au quotidien : phishing, mots de passe, protection du poste de travail.",
    objectives: ["Reconnaître le phishing", "Gérer ses mots de passe", "Sécuriser son poste de travail"],
    cover_gradient: "from-emerald-500 via-teal-500 to-blue-500",
    cover_image: img("photo-1550751827-4bd374c3f58b"),
    is_published: true,
    created_at: "2026-07-20T08:00:00Z",
    modules: [
      {
        id: "mod-cy-1",
        course_id: "course-cyber",
        title: "Reconnaître les menaces",
        order: 0,
        lessons: [
          {
            id: "les-cy-1",
            module_id: "mod-cy-1",
            title: "Détecter un email de phishing",
            text_content:
              "Le phishing reste le vecteur d'attaque numéro un en entreprise. Un email frauduleux joue sur l'urgence, imite une marque connue et pousse à cliquer sur un lien ou ouvrir une pièce jointe.\n\nLes signaux d'alerte : expéditeur approximatif, fautes d'orthographe, lien dont l'URL réelle diffère du texte affiché, demande inhabituelle d'identifiants ou de paiement.",
            audio_url: null,
            subtitles_vtt_fr: null,
            subtitles_vtt_en: null,
            blocks: [
              { id: "bc1", type: "heading", content: "Le phishing en pratique", level: 1 },
              {
                id: "bc2",
                type: "text",
                content:
                  "Un email frauduleux joue sur l'urgence, imite une marque connue et pousse à cliquer. Vérifiez toujours l'expéditeur réel et survolez les liens avant de cliquer.",
              },
              {
                id: "bc2i",
                type: "image",
                url: img("photo-1563986768609-322da13575f3"),
                caption: "90 % des cyberattaques commencent par un simple email.",
              },
              {
                id: "bc3",
                type: "quiz",
                title: "Sauriez-vous repérer l'attaque ?",
                questions: [
                  {
                    id: "qc1",
                    question: "Quel indice trahit le plus souvent un email de phishing ?",
                    options: [
                      "Un logo en haute définition",
                      "Une adresse d'expéditeur qui imite un domaine légitime",
                      "Une signature professionnelle",
                      "Un objet court",
                    ],
                    correct_index: 1,
                    explanation:
                      "Les attaquants utilisent des domaines proches du légitime (ex : support@arnaque-banque.fr au lieu de @banque.fr). Vérifiez toujours l'adresse réelle.",
                  },
                ],
              },
            ],
            order: 0,
          },
        ],
      },
    ],
  },
];

export const demoEnrollments: Enrollment[] = [
  {
    id: "enr-1",
    user_id: "u-student",
    course_id: "course-ia-gen",
    progress_percentage: 50,
    completed_lesson_ids: ["les-1-1", "les-1-2"],
    completed: false,
  },
  {
    id: "enr-2",
    user_id: "u-student",
    course_id: "course-nocode",
    progress_percentage: 100,
    completed_lesson_ids: ["les-nc-1"],
    completed: true,
  },
];

export function getDemoCourse(courseId: string): Course | undefined {
  return demoCourses.find((c) => c.id === courseId);
}

export function countLessons(course: Course): number {
  return course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
}
