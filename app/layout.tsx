import { RetourHaut } from "@/components/navigation-mobile";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Caveat, Instrument_Sans, Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { BrandingProvider } from "@/components/branding-provider";
import { LangProvider } from "@/lib/i18n";
import { AutoTranslate } from "@/lib/auto-translate";
import { SITE_DESCRIPTION, SITE_IMAGE, SITE_NAME, SITE_URL } from "@/lib/seo";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });
// Les polices du site public (components/landing/darasa.css). Le tableau de
// bord garde Inter : on y lit des tableaux, pas des titres.
const titre = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], variable: "--font-titre", display: "swap" });
const texte = Instrument_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-texte", display: "swap" });
// L'annotation au stylo — deux ou trois mots par page, jamais plus.
const main = Caveat({ subsets: ["latin", "latin-ext"], variable: "--font-main", weight: ["600"], display: "swap" });

export const metadata: Metadata = {
  // Sans `metadataBase`, Next construit les images de partage en adresses
  // RELATIVES. Facebook, LinkedIn et X les rejettent : la vignette
  // disparaissait de tout lien partagé, et Next émettait un avertissement
  // à chaque construction.
  metadataBase: new URL(SITE_URL),

  // Le gabarit évite d'avoir à répéter la marque dans chaque page : une
  // page qui déclare « Formations » s'affiche « Formations | AI Darasa ».
  // `default` sert aux pages qui ne déclarent rien.
  title: {
    default: "AI Darasa — Votre académie de formation en ligne, avec l'IA",
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "formation en ligne",
    "plateforme LMS",
    "création de cours par IA",
    "e-learning",
    "certificat de formation",
    "organisme de formation",
  ],
  alternates: { canonical: SITE_URL },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "fr_FR",
    url: SITE_URL,
    title: "AI Darasa — Votre académie de formation en ligne, avec l'IA",
    description: SITE_DESCRIPTION,
    images: [{ url: SITE_IMAGE, alt: SITE_NAME }],
  },
  twitter: {
    card: "summary_large_image",
    title: "AI Darasa — Votre académie de formation en ligne, avec l'IA",
    description: SITE_DESCRIPTION,
    images: [SITE_IMAGE],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      // Autorise Google à afficher un extrait long, une grande vignette et
      // un aperçu vidéo. Sans cela il s'en tient à des extraits courts.
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  // Jeton de propriété de la Search Console.
  //
  // Écrit en clair, et non lu dans une variable d'environnement : ce jeton
  // n'est pas un secret. Sa raison d'être est justement d'être publié dans
  // le HTML, où n'importe qui peut le lire — il ne donne aucun accès, il
  // prouve seulement qu'on maîtrise le site. Le mettre dans `.env` aurait
  // ajouté une étape sur le serveur, et une étape oubliée fait échouer la
  // validation sans rien dire.
  //
  // La variable reste prioritaire, pour pouvoir valider un second compte
  // ou un domaine de recette sans toucher au code.
  verification: {
    google:
      process.env.GOOGLE_SITE_VERIFICATION ||
      "2Gm_RX2ksDzb9xOaaU1CY3h5f8AgRIQKyB1nTJRafr0",
  },
  // Icône d'onglet. `public/logo.png` n'est pas carré (1056 × 576) : les
  // navigateurs le mettent à l'échelle sans le déformer. Pour un rendu plus
  // net à 32 px, déposer un `logo-icon.png` carré dans `public/` et le
  // référencer ici à la place.
  icons: {
    icon: [{ url: "/logo.png", type: "image/png" }],
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

// La balise générée par défaut ne portait que `width=device-width`, sans
// `initial-scale`. Certains navigateurs mobiles appliquent alors leur propre
// échelle initiale : la page démarre zoomée et sa partie droite reste hors
// écran. `maximumScale` est volontairement omis pour ne pas désactiver le
// zoom des personnes qui en ont besoin.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body className={`${inter.variable} ${titre.variable} ${texte.variable} ${main.variable} font-sans`}>
        {/* Langue du visiteur, AVANT le premier affichage.
            La page arrive du serveur en français et n'est traduite qu'une
            fois le code chargé : un visiteur anglophone voyait donc du
            français pendant une seconde, à chaque page. Ce script — le même
            choix que LangProvider, en plus court — pose la langue et le sens
            de lecture tout de suite, et voile la page le temps que la
            traduction arrive. Le voile se lève seul au bout de 1,8 s : une
            page en français vaut mieux qu'une page blanche. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              '(function(){try{var c=["fr","en","es","pt","ar"],l=localStorage.getItem("ai-darasa-lang");' +
              'if(c.indexOf(l)<0){l=null;var n=navigator.languages||[navigator.language];' +
              'for(var i=0;i<n.length;i++){var p=String(n[i]||"").slice(0,2).toLowerCase();if(c.indexOf(p)>=0){l=p;break}}}' +
              'if(l&&l!=="fr"){var d=document.documentElement;d.lang=l;d.dir=l==="ar"?"rtl":"ltr";' +
              'd.classList.add("i18n-attente");setTimeout(function(){d.classList.remove("i18n-attente")},1800)}}catch(e){}})();',
          }}
        />
        {/* Données structurées.
            Elles ne changent rien à l'affichage : elles disent à Google, en
            clair, ce qu'est ce site et qui l'édite. C'est ce qui permet
            l'affichage enrichi — logo, nom de la marque, barre de recherche
            interne dans les résultats — qu'aucune balise ordinaire ne
            déclenche. Posées en `dangerouslySetInnerHTML` : le contenu est
            écrit ici, à la main, jamais construit à partir d'une saisie. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Organization",
                  "@id": `${SITE_URL}/#organisation`,
                  name: SITE_NAME,
                  url: SITE_URL,
                  logo: { "@type": "ImageObject", url: `${SITE_URL}/logo.png` },
                  description: SITE_DESCRIPTION,
                },
                {
                  "@type": "WebSite",
                  "@id": `${SITE_URL}/#site`,
                  url: SITE_URL,
                  name: SITE_NAME,
                  description: SITE_DESCRIPTION,
                  inLanguage: "fr-FR",
                  publisher: { "@id": `${SITE_URL}/#organisation` },
                  potentialAction: {
                    "@type": "SearchAction",
                    target: {
                      "@type": "EntryPoint",
                      urlTemplate: `${SITE_URL}/formations?q={search_term_string}`,
                    },
                    "query-input": "required name=search_term_string",
                  },
                },
              ],
            }),
          }}
        />
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          <LangProvider>
            {/* Traduit l'interface affichée dès qu'une autre langue est
                choisie. Inerte en français : aucun coût, aucun effet. */}
            <AutoTranslate />
            <BrandingProvider>{children}<RetourHaut /></BrandingProvider>
          </LangProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
