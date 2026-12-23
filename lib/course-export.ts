"use client";

import { blockStyleToInline } from "./block-style";
import { enTexte } from "./normaliser-blocs";
import { origineCanonique } from "./origine";
import { sanitizeHtml } from "./sanitize";
import { DEFAULT_VOICE_SETTINGS } from "./speech";
import type { Course, LessonBlock } from "./types";
import { localeDeVoix } from "./voices";
import { sourceVideo, videoAffichable } from "./video";
import {
  FORMATS_VIDEO,
  SEUILS_FORMAT,
  adresseAvecVignette,
  formatVideo,
  rayon,
  titreVideoAffiche,
  toutesLesImages,
} from "./medias-bloc";
import { genererAudioExport, type AvancementAudio } from "./export-audio";
import { cleAudio } from "./export-voix";
import { cadreDiapos, sourceDiapos } from "./slides";
import { paroleDuDiaporama } from "./diaporama";

// ============================================================
// Export du cours en page HTML autonome (un seul fichier).
// Contient uniquement le cours — aucun dashboard, aucune
// dépendance externe : quiz interactifs, voix off, progression.
// ============================================================

/**
 * Ce que le fichier exporté exécute quand une vidéo sans format choisi a livré
 * ses dimensions : il pose sur le cadre la classe du format le plus proche.
 * Écrit à partir des mêmes frontières que le lecteur (lib/medias-bloc.ts).
 */
const DEVINER_FORMAT =
  "var r=this.videoWidth/this.videoHeight,c=" +
  SEUILS_FORMAT.map((s) => `r<${s.sous}?'${s.format}':`).join("") +
  "'';if(c)this.parentNode.classList.add('f-'+c)";

/** Les cadres vidéo, forme par forme — les mêmes proportions et largeurs que le lecteur. */
const CSS_FORMATS_VIDEO = FORMATS_VIDEO.filter((f) => f.id !== "paysage")
  .map(
    (f) =>
      `  .frame.f-${f.id}{width:100%;max-width:${f.largeurMax}px;margin-left:auto;margin-right:auto}\n` +
      `  .frame.f-${f.id} iframe,.frame.f-${f.id} video{aspect-ratio:${f.l}/${f.h}}`
  )
  .join("\n");

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderBlock(block: LessonBlock, cle = "", origineExport = ""): string {
  const style = blockStyleToInline(block.style);
  const styleAttr = style ? ` style="${style}"` : "";
  // `data-audio` désigne la piste embarquée. Sans elle, le lecteur retombe
  // sur l'appel au serveur, puis sur la voix du navigateur.
  const voiceAttr = block.voice ? ` data-voice="1"${cle ? ` data-audio="${cle}"` : ""}` : "";

  switch (block.type) {
    case "heading":
      return `<h${block.level} class="blk h${block.level}"${styleAttr}${voiceAttr} data-speech="${esc(block.content)}">${
        block.html ? sanitizeHtml(block.html) : esc(block.content)
      }</h${block.level}>`;
    case "text": {
      // Même précaution qu'à l'affichage : un `content` structuré par le
      // modèle plutôt que rédigé en texte ferait échouer l'export entier.
      const texte = enTexte(block.content);
      return `<div class="blk txt"${styleAttr}${voiceAttr} data-speech="${esc(texte)}">${
        block.html
          ? sanitizeHtml(block.html)
          : texte
              .split("\n\n")
              .map((p) => `<p>${esc(p)}</p>`)
              .join("")
      }</div>`;
    }
    case "image": {
      // Les images d'un même bloc partagent la ligne, comme dans le lecteur.
      // `flex:1 1 0` leur donne des largeurs égales, `min-width` les fait
      // passer à la ligne sur un écran étroit.
      const images = toutesLesImages(block);
      const r = rayon(block.arrondi);
      const vignettes = images
        .map(
          (img) => `<figure style="flex:1 1 0;min-width:8rem;margin:0">
          <img src="${esc(img.url)}" alt="${esc(img.caption ?? "")}" style="border-radius:${r}px" />
          ${img.caption ? `<figcaption${styleAttr}>${esc(img.caption)}</figcaption>` : ""}
        </figure>`
        )
        .join("");
      const parole = images.map((i) => i.caption ?? "").filter(Boolean).join(". ");
      return `<div class="blk"${block.style?.align ? ` style="text-align:${block.style.align}"` : ""}${voiceAttr} data-speech="${esc(parole)}">
        <div style="display:flex;flex-wrap:wrap;gap:.75rem">${vignettes}</div>
      </div>`;
    }
    case "video": {
      // Même traduction que dans le lecteur : un lien de partage FlexClip,
      // Vimeo ou Loom devient son adresse d'intégration. Sans cela, l'export
      // affichait un cadre vide là où la plateforme montrait la vidéo.
      // Emplacement laissé à compléter, ou ancien lecteur « recherche »
      // de YouTube qui n'affiche plus rien : rien à montrer.
      if (!videoAffichable(block.url)) return "";
      const source = sourceVideo(block.url);
      // Même cadre que dans le lecteur : à la forme de la vidéo. Sans format
      // choisi, un fichier dit lui-même la sienne dès que son en-tête est lu.
      const forme = block.format ? ` f-${formatVideo(block.format).id}` : "";
      const etroit = block.style?.maxWidth ? `;max-width:${Number(block.style.maxWidth)}px` : "";
      const devine = block.format ? "" : ` onloadedmetadata="${DEVINER_FORMAT}"`;
      // Le titre, au-dessus de la vidéo — comme dans le lecteur.
      const titre = titreVideoAffiche(block.title);
      const legende = titre
        ? `<figcaption class="titre-video"${block.style?.color ? ` style="color:${esc(block.style.color)}"` : ""}>${esc(titre)}</figcaption>`
        : "";
      return `<figure class="blk">${legende}<div class="frame${forme}" style="border-radius:${rayon(block.arrondi)}px${etroit}">${
        source.kind === "fichier"
          ? `<video controls playsinline preload="metadata" src="${esc(adresseAvecVignette(source.src))}"${devine}></video>`
          : `<iframe src="${esc(source.src)}" title="${esc(block.title ?? "Vidéo")}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>`
      }</div></figure>`;
    }
    case "pdf":
      return `<div class="blk doc">
        <div class="doc-head">${esc(block.title ?? "Document PDF")}</div>
        <iframe src="${esc(block.url)}" title="${esc(block.title ?? "PDF")}"></iframe>
      </div>`;
    case "slides": {
      // L'adresse est rendue absolue dès l'export : le fichier téléchargé
      // s'ouvre depuis le disque ou depuis un LMS, où un chemin relatif ne
      // mène nulle part — et où la visionneuse Microsoft, qui va chercher
      // le document elle-même, a de toute façon besoin d'une adresse
      // complète.
      const src = sourceDiapos(block.url, block.format ?? "auto", origineExport);
      // Le cadre a la forme des diapositives, comme dans le lecteur : une
      // hauteur fixe laissait la visionneuse combler le reste de noir.
      const mesures = cadreDiapos(block);
      const cadre = mesures.largeurMax
        ? ` style="max-width:${mesures.largeurMax}px;margin-left:auto;margin-right:auto"`
        : "";
      const visionneuse = `<iframe src="${esc(src)}" title="${esc(block.title ?? "Diapositives")}"${
        mesures.aspectRatio ? "" : ` style="height:${mesures.hauteur}px"`
      } allowfullscreen loading="lazy"></iframe>`;
      // Le titre porte la mise en forme choisie par le formateur, ici comme
      // dans le lecteur : un cours exporté doit ressembler au cours en ligne.
      const titreStyle = style ? ` style="${style}"` : "";
      return `<div class="blk doc"${cadre}>
        ${block.title ? `<div class="doc-head"${titreStyle}>${esc(block.title)}</div>` : ""}
        ${
          !src
            ? ""
            : mesures.aspectRatio
              ? `<div class="diapos" style="aspect-ratio:${mesures.aspectRatio};padding-bottom:${mesures.barre}px">${visionneuse}</div>`
              : visionneuse
        }
      </div>`;
    }
    case "code":
      return `<div class="blk doc">
        <div class="doc-head mono">${esc(block.language)}</div>
        <pre class="code"><code>${esc(block.content)}</code></pre>
      </div>`;
    case "embed": {
      const embedStyle = [
        `height:${block.height ?? 400}px`,
        block.width ? `width:${block.width}px;max-width:100%` : "",
      ].filter(Boolean).join(";");
      return `<div class="blk doc"${block.width ? ` style="width:${block.width}px;max-width:100%"` : ""}>
        ${block.title ? `<div class="doc-head">${esc(block.title)}</div>` : ""}
        <iframe class="embed" srcdoc="${esc(block.html)}" sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation" style="${embedStyle}"></iframe>
      </div>`;
    }
    case "quote": {
      const pied =
        block.author || block.role
          ? `<footer class="q-foot">
              ${block.avatar ? `<img class="q-ava" src="${esc(block.avatar)}" alt="" />` : ""}
              <span>${block.author ? `<b>${esc(block.author)}</b>` : ""}${
                block.role ? `<span class="q-role">${esc(block.role)}</span>` : ""
              }</span>
            </footer>`
          : "";
      return `<blockquote class="blk quote"${styleAttr}${voiceAttr} data-speech="${esc(block.content)}">
        <p>${esc(block.content)}</p>
        ${pied}
      </blockquote>`;
    }
    case "accordion": {
      // <details> plutôt qu'un script : le repli marche hors ligne, au
      // clavier, et exactement comme dans le lecteur. `name` referme les
      // autres volets là où le navigateur le gère.
      const nom = block.exclusif === false ? "" : ` name="acc-${esc(block.id)}"`;
      const volets = block.items
        .map(
          (v) => `<details class="acc-item"${nom}>
            <summary>${esc(v.title)}<span class="acc-chev">⌄</span></summary>
            <div class="acc-body">${sanitizeHtml(v.content)}</div>
          </details>`
        )
        .join("");
      const lu = block.items.map((v) => v.title).join(". ");
      return `<div class="blk acc"${styleAttr}${voiceAttr} data-speech="${esc(lu)}">${volets}</div>`;
    }
    case "kpi": {
      const cartes = block.items
        .map(
          (c) => `<div class="kpi-card">
            ${c.icon ? `<div class="kpi-ico">${esc(c.icon)}</div>` : ""}
            <p class="kpi-val">${esc(c.value)}${
              c.suffix ? `<span class="kpi-suf">${esc(c.suffix)}</span>` : ""
            }</p>
            <p class="kpi-lab">${esc(c.label)}</p>
          </div>`
        )
        .join("");
      const lu = block.items.map((c) => `${c.value} ${c.suffix ?? ""}. ${c.label}.`).join(" ");
      return `<div class="blk kpi" style="--kpi-cols:${block.columns ?? 2}${
        styleAttr ? `;${blockStyleToInline(block.style)}` : ""
      }"${voiceAttr} data-speech="${esc(lu)}">${cartes}</div>`;
    }
    case "diaporama": {
      // Dans un export, le diaporama n'est pas animé : ses diapositives se
      // suivent, fixes, et la voix lit tout le commentaire d'une traite.
      //
      // C'est un choix, pas une paresse. Le lecteur exporté tient dans un
      // seul fichier sans dépendance, lu hors ligne et dans des LMS qui
      // filtrent les scripts ; y loger un second lecteur synchronisé pour ce
      // seul bloc doublerait ce qui peut y casser. Rien n'est perdu : chaque
      // diapositive, son image et son commentaire sont là.
      if (!block.slides.length) return "";
      const diapos = block.slides
        .map(
          (d, i) => `<section class="dia">
            <div class="dia-n">${i + 1} / ${block.slides.length}</div>
            <div class="dia-corps">
              <div class="dia-txt">
                <h4>${esc(d.title)}</h4>
                ${d.points.length ? `<ul>${d.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
              </div>
              ${d.image ? `<img src="${esc(d.image)}" alt="" loading="lazy" />` : ""}
            </div>
            ${d.narration.trim() ? `<p class="dia-voix">${esc(d.narration)}</p>` : ""}
          </section>`
        )
        .join("");
      // Toujours parlant, coché ou non : le commentaire est sa raison d'être.
      const voix = ` data-voice="1"${cle ? ` data-audio="${cle}"` : ""}`;
      return `<div class="blk dias"${voix} data-speech="${esc(paroleDuDiaporama(block.slides))}">
        ${block.title ? `<div class="dias-titre">${esc(block.title)}</div>` : ""}
        ${diapos}
      </div>`;
    }
    case "quiz":
      return `<div class="blk quiz" data-quiz='${JSON.stringify(block.questions).replace(/'/g, "&#39;")}'>
        <h3>${esc(block.title)}</h3>
        <div class="quiz-body"></div>
      </div>`;
  }
}

/**
 * Rend absolues les URL des fichiers importés.
 *
 * Ces fichiers sont servis par /api/media/<id> : dans un export ouvert
 * depuis le disque ou déposé sur un autre hébergement, une adresse
 * relative ne mène nulle part.
 */
function absolutiserMedias<T>(valeur: T, appUrl: string): T {
  if (!appUrl) return valeur;
  return JSON.parse(
    JSON.stringify(valeur).split('"/api/media/').join(`"${appUrl}/api/media/`)
  ) as T;
}

export interface OptionsExport {
  /** Logo de l'organisme : ce qu'il diffuse porte SA marque */
  logoUrl?: string;
  /** Couleur principale de l'organisation, reprise de la marque blanche. */
  primaryColor?: string;
  /** Couleur secondaire, utilisée dans les dégradés de progression. */
  secondaryColor?: string;
  /**
   * Voix off pré-fabriquée : clé de bloc → source lisible telle quelle.
   *
   * La source est une adresse `data:` pour l'export HTML — un fichier
   * unique doit tout porter — et un chemin relatif pour le paquet SCORM, où
   * les pistes sont de vrais fichiers dans l'archive : mettre trois minutes
   * d'audio en base64 dans le HTML l'alourdirait d'un tiers pour rien.
   *
   * Vide, le lecteur se rabat sur l'appel au serveur puis sur la voix du
   * navigateur, comme avant.
   */
  audio?: Record<string, string>;
}

export function buildStandaloneHtml(
  courseOrigine: Course,
  brandName = "AI Darasa",
  appUrl = "",
  options: OptionsExport = {}
): string {
  const { logoUrl = "", primaryColor, secondaryColor, audio = {} } = options;
  const course = absolutiserMedias(courseOrigine, appUrl);
  const brandLogo = logoUrl.startsWith("/") && appUrl ? `${appUrl}${logoUrl}` : logoUrl;
  const voice = course.voice ?? DEFAULT_VOICE_SETTINGS;
  const theme = course.theme;

  let bgCss = "";
  if (theme?.background_type === "image" && theme.background_value) {
    bgCss = `background-image:url('${theme.background_value}');background-size:cover;background-position:center;background-attachment:fixed`;
  } else if (
    (theme?.background_type === "gradient" || theme?.background_type === "color") &&
    theme.background_value
  ) {
    bgCss = `background:${theme.background_value}`;
  }
  const textCss = [
    theme?.text_color ? `color:${theme.text_color}` : "",
    theme?.font_family ? `font-family:${theme.font_family}` : "",
  ]
    .filter(Boolean)
    .join(";");

  // Habillage du sommaire défini par le créateur
  const sb = theme ?? {};
  const sidebarCss = [
    sb.sidebar_bg ? `aside{background:${sb.sidebar_bg};padding:.75rem;border-radius:12px}` : "",
    sb.sidebar_title_color ? `.toc-title{color:${sb.sidebar_title_color}}` : "",
    sb.sidebar_text_color ? `.toc-item{color:${sb.sidebar_text_color}}` : "",
    sb.sidebar_active_color
      ? `.toc-item.active{color:${sb.sidebar_active_color};background:color-mix(in srgb,${sb.sidebar_active_color} 15%,transparent)}`
      : "",
    sb.sidebar_font_size ? `.toc-item{font-size:${sb.sidebar_font_size}px}` : "",
  ]
    .filter(Boolean)
    .join("\n  ");

  const lessonsHtml = course.modules
    .map((mod, mi) =>
      mod.lessons
        .map(
          (les, li) => `<article class="lesson" id="les-${mi}-${li}" data-index="${mi}-${li}" hidden>
            ${les.blocks.map((b, bi) => renderBlock(b, cleAudio(mi, li, bi))).join("\n")}
            ${
              (les.attachments?.length ?? 0) > 0
                ? `<div class="blk doc"><div class="doc-head">Supports de cours</div><ul class="files">${les.attachments!
                    .map(
                      (a) =>
                        `<li><a href="${esc(a.url)}" download="${esc(a.name)}" target="_blank" rel="noopener">⬇ ${esc(a.name)}</a></li>`
                    )
                    .join("")}</ul></div>`
                : ""
            }
            <div class="nav-actions"><button class="btn-primary next-btn">Valider et continuer →</button></div>
          </article>`
        )
        .join("\n")
    )
    .join("\n");

  // Le bouton son existe dès qu'un bloc de la page peut parler — et non
  // d'après l'interrupteur « Proposer la voix off » du cours, que le lecteur
  // du site ne consulte pas : une formation qu'on écoute en ligne sortait
  // muette une fois téléchargée.
  const parle = lessonsHtml.includes('data-voice="1"');

  const tocHtml = course.modules
    .map(
      (mod, mi) => `<div class="toc-mod">
        <p class="toc-title">Module ${mi + 1} · ${esc(mod.title)}</p>
        ${mod.lessons
          .map(
            (les, li) =>
              `<button class="toc-item" data-target="les-${mi}-${li}"><span class="dot"></span>${esc(les.title)}</button>`
          )
          .join("")}
      </div>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(course.title)}</title>
<style>
  *,*::before,*::after{box-sizing:border-box}
  /* Toujours clair. L'export partait sur un fond sombre et ne passait au
     clair que si le système du lecteur le demandait : dans un LMS, ou chez
     quiconque utilise le thème sombre, le cours s'affichait tout noir. Un
     support de formation doit être lisible et imprimable d'emblée, quel que
     soit l'appareil. Le formateur qui veut un fond sombre le définit dans le
     thème du cours, ce qui surcharge ces variables plus bas. */
  /* Les deux couleurs de tête viennent de la marque blanche de
     l'organisation. Elles étaient écrites en dur : un organisme aux
     couleurs vertes diffusait un support violet, celui de la plateforme.
     Le violet et le cyan ne restent que comme dernier recours. */
  :root{color-scheme:light;--primary:${esc(primaryColor || "#8b5cf6")};--secondary:${esc(secondaryColor || "#06b6d4")};--bg:#fcfcfd;--fg:#16161c;--muted:#64646f;--card:#fff;--border:#e4e4e9}
  html,body{margin:0;padding:0}
  body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--fg);line-height:1.65;${bgCss};${textCss}}
  .overlay{position:fixed;inset:0;background:var(--bg);opacity:${theme?.background_type === "image" ? (theme.overlay_opacity ?? 0.8) : 0};pointer-events:none;z-index:0}
  .wrap{position:relative;z-index:1;max-width:1100px;margin:0 auto;padding:0 1rem}
  header.top{position:sticky;top:0;z-index:20;backdrop-filter:blur(12px);background:color-mix(in srgb,var(--bg) 80%,transparent);border-bottom:1px solid var(--border)}
  .top-in{display:flex;align-items:center;gap:1rem;padding:.75rem 1rem;max-width:1100px;margin:0 auto}
  .top-title{font-weight:600;font-size:.95rem;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .bar{height:6px;background:var(--border);border-radius:99px;overflow:hidden;width:140px}
  .bar>i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--primary),var(--secondary));transition:width .6s cubic-bezier(.22,1,.36,1)}
  .pct{font-size:.78rem;color:var(--primary);font-weight:600;min-width:34px}
  button{font:inherit;cursor:pointer}
  .icon-btn{background:transparent;border:1px solid var(--border);color:inherit;border-radius:8px;padding:.4rem .6rem;display:inline-flex;align-items:center;gap:.35rem;font-size:.8rem}
  .icon-btn.on{background:var(--primary);border-color:var(--primary);color:#fff}
  .layout{display:grid;grid-template-columns:260px 1fr;gap:2rem;padding:1.5rem 0}
  @media(max-width:820px){.layout{grid-template-columns:1fr}aside{order:2}}
  aside{position:sticky;top:70px;align-self:start;max-height:calc(100vh - 90px);overflow:auto}
  .toc-mod{margin-bottom:1rem}
  .toc-title{font-size:.7rem;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:0 0 .4rem;font-weight:600}
  .toc-item{display:flex;align-items:center;gap:.5rem;width:100%;text-align:left;background:transparent;border:0;color:var(--muted);padding:.45rem .6rem;border-radius:8px;font-size:.88rem}
  .toc-item:hover{background:color-mix(in srgb,var(--fg) 8%,transparent);color:var(--fg)}
  .toc-item.active{background:color-mix(in srgb,var(--primary) 15%,transparent);color:var(--primary);font-weight:600}
  .toc-item.done .dot{background:#10b981;border-color:#10b981}
  .dot{width:10px;height:10px;border-radius:99px;border:2px solid var(--muted);flex:0 0 auto}
  .lesson{max-width:760px}
  .blk{margin:0 0 1.5rem}
  .blk.speaking{outline:2px solid var(--primary);outline-offset:6px;border-radius:12px}
  h1.h1{font-size:2rem;font-weight:700;letter-spacing:-.02em;margin:.5rem 0 1rem}
  h2.h2{font-size:1.5rem;font-weight:700;margin:.5rem 0 .8rem}
  h3.h3{font-size:1.2rem;font-weight:700;margin:.5rem 0 .6rem}
  .txt p{margin:0 0 1rem}
  figure{margin:0}
  figure img{width:100%;border-radius:12px;border:1px solid var(--border);display:block}
  figcaption{text-align:center;font-size:.85rem;color:var(--muted);margin-top:.5rem}
  figcaption.titre-video{font-size:1rem;font-weight:600;color:inherit;margin:0 0 .5rem;line-height:1.35}
  .frame{position:relative;border-radius:12px;overflow:hidden;border:1px solid var(--border);background:#000}
  .frame iframe,.frame video{width:100%;aspect-ratio:16/9;border:0;display:block}
${CSS_FORMATS_VIDEO}
  .doc{border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--card)}
  .doc-head{padding:.5rem 1rem;border-bottom:1px solid var(--border);font-size:.85rem;font-weight:600}
  .doc-head.mono{font-family:ui-monospace,monospace;font-size:.75rem;color:var(--muted);font-weight:400}
  .doc iframe{width:100%;height:480px;border:0;display:block;background:#fff}
  .doc iframe.embed{height:400px}
  .doc .diapos{position:relative;box-sizing:content-box;width:100%;background:#fff}
  .doc .diapos iframe{position:absolute;inset:0;width:100%;height:100%}
  pre.code{margin:0;padding:1rem;overflow-x:auto;background:#0a0a0f;color:#6ee7b7;font-size:.82rem;line-height:1.6}
  .files{list-style:none;margin:0;padding:.75rem}
  .files li{margin-bottom:.4rem}
  .files a{color:var(--primary);text-decoration:none;font-size:.9rem}
  .files a:hover{text-decoration:underline}
  .quote{border-left:4px solid color-mix(in srgb,var(--primary) 60%,transparent);border-radius:12px;background:color-mix(in srgb,var(--fg) 5%,transparent);padding:1.25rem 1.5rem;margin:0 0 1.5rem}
  .quote p{margin:0;font-size:1.1rem;font-style:italic;line-height:1.7}
  .q-foot{display:flex;align-items:center;gap:.75rem;margin-top:1rem;font-size:.9rem}
  .q-ava{width:40px;height:40px;border-radius:99px;object-fit:cover;flex:0 0 auto}
  .q-role{display:block;font-size:.8rem;color:var(--muted)}
  .acc{border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--card)}
  .acc-item+.acc-item{border-top:1px solid var(--border)}
  .acc-item>summary{list-style:none;cursor:pointer;padding:1rem;font-weight:600;display:flex;justify-content:space-between;align-items:center;gap:.75rem}
  .acc-item>summary::-webkit-details-marker{display:none}
  .acc-chev{color:var(--muted);transition:transform .2s}
  .acc-item[open]>summary .acc-chev{transform:rotate(180deg)}
  .acc-body{border-top:1px solid var(--border);padding:.85rem 1rem 1rem;font-size:.92rem;line-height:1.7}
  .acc-body p{margin:0 0 .75rem}
  .acc-body ul,.acc-body ol{margin:0 0 .75rem 1.5rem}
  .kpi{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(180px,1fr))}
  .kpi-card{border:1px solid var(--border);border-radius:16px;background:var(--card);padding:1.25rem;text-align:center}
  .kpi-ico{font-size:1.5rem;margin-bottom:.4rem}
  .kpi-val{margin:0;font-size:1.9rem;font-weight:700;letter-spacing:-.02em}
  .kpi-suf{font-size:1rem;font-weight:500;color:var(--muted);margin-left:.25rem}
  .kpi-lab{margin:.25rem 0 0;font-size:.85rem;color:var(--muted)}
  .dias{display:grid;gap:.75rem}
  .dias-titre{font-size:.8rem;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--primary)}
  .dia{border:1px solid var(--border);border-radius:16px;overflow:hidden;background:var(--card)}
  .dia-n{padding:.5rem 1.25rem 0;font-size:.72rem;color:var(--muted);font-variant-numeric:tabular-nums}
  .dia-corps{display:flex;gap:1.25rem;align-items:center;padding:.5rem 1.25rem 1.1rem;flex-wrap:wrap}
  .dia-txt{flex:1 1 16rem;min-width:0}
  .dia-txt h4{margin:0 0 .5rem;font-size:1.2rem;line-height:1.25}
  .dia-txt ul{margin:0;padding-left:1.15rem}
  .dia-txt li{margin:.25rem 0}
  .dia-corps img{flex:0 1 15rem;max-width:100%;border-radius:10px;aspect-ratio:16/10;object-fit:cover}
  .dia-voix{margin:0;padding:.8rem 1.25rem;border-top:1px solid var(--border);font-size:.88rem;line-height:1.55;color:var(--muted);background:color-mix(in srgb,var(--fg) 3%,transparent)}
  .quiz{border:2px solid color-mix(in srgb,var(--primary) 30%,transparent);border-radius:14px;padding:1.5rem;background:var(--card)}
  .quiz h3{margin:0 0 1rem;font-size:1.1rem}
  .q{margin-bottom:1.25rem}
  .q>p{font-weight:600;margin:0 0 .6rem}
  .opt{display:flex;align-items:center;gap:.7rem;width:100%;text-align:left;border:1px solid var(--border);background:transparent;color:inherit;border-radius:10px;padding:.7rem;margin-bottom:.45rem;font-size:.9rem}
  .opt:hover:not(:disabled){border-color:color-mix(in srgb,var(--primary) 40%,transparent)}
  .opt .lt{width:24px;height:24px;border-radius:99px;border:1px solid var(--border);display:grid;place-items:center;font-size:.72rem;font-weight:700;flex:0 0 auto}
  .opt.sel{border-color:var(--primary);background:color-mix(in srgb,var(--primary) 12%,transparent)}
  .opt.sel .lt{background:var(--primary);color:#fff;border-color:var(--primary)}
  .opt.good{border-color:#10b981;background:color-mix(in srgb,#10b981 12%,transparent)}
  .opt.good .lt{background:#10b981;color:#fff;border-color:#10b981}
  .opt.bad{border-color:#ef4444;background:color-mix(in srgb,#ef4444 12%,transparent)}
  .opt.bad .lt{background:#ef4444;color:#fff;border-color:#ef4444}
  .expl{font-size:.85rem;padding:.7rem;border-radius:8px;background:color-mix(in srgb,#10b981 10%,transparent);margin-top:.5rem}
  .expl.ko{background:color-mix(in srgb,#f59e0b 12%,transparent)}
  .btn-primary{background:linear-gradient(90deg,var(--primary),var(--secondary));color:#fff;border:0;border-radius:10px;padding:.7rem 1.4rem;font-weight:600;font-size:.92rem}
  .btn-primary:disabled{opacity:.5;cursor:not-allowed}
  .nav-actions{border-top:1px solid var(--border);padding-top:1.5rem;margin-top:1rem;display:flex;gap:1rem;align-items:center}
  .done-msg{color:#10b981;font-size:.88rem}
  .finish{margin-top:2rem;padding:2rem;text-align:center;border:2px solid color-mix(in srgb,var(--primary) 30%,transparent);border-radius:16px;background:var(--card)}
  footer{text-align:center;padding:2rem 1rem;color:var(--muted);font-size:.8rem;border-top:1px solid var(--border);position:relative;z-index:1}
  .txt ul,.txt ol{margin:0 0 1rem 1.5rem}
  .txt a{color:var(--primary)}
  /* Le logo de l'organisme faisait 28 px de haut : illisible, alors que
     c'est SA marque que porte le support diffusé. Il double, tout en
     restant borné en largeur pour ne pas repousser le titre du cours hors
     de la barre sur un logo très allongé. Il rétrécit sur petit écran,
     où la barre doit d'abord servir au titre et à la progression. */
  .brand-logo{height:56px;width:auto;max-width:230px;object-fit:contain;flex:0 0 auto}
  .footer-logo{height:72px;width:auto;max-width:280px;object-fit:contain;display:block;margin:0 auto .8rem}
  @media(max-width:640px){
    .brand-logo{height:40px;max-width:130px}
    .footer-logo{height:56px;max-width:200px}
  }
  ${sidebarCss}
</style>
</head>
<body>
<div class="overlay"></div>
<header class="top">
  <div class="top-in">
    ${brandLogo ? `<img class="brand-logo" src="${esc(brandLogo)}" alt="${esc(brandName)}">` : ""}
    <span class="top-title">${esc(course.title)}</span>
    <div class="bar"><i id="bar"></i></div>
    <span class="pct" id="pct">0%</span>
    ${
      parle
        ? `<button class="icon-btn" id="sound" title="Activer / couper la voix off">🔇 Voix</button>`
        : ""
    }
  </div>
</header>

<div class="wrap">
  <div class="layout">
    <aside id="toc">${tocHtml}</aside>
    <main id="main">
      ${lessonsHtml}
      <div class="finish" id="finish" hidden>
        <h2>Félicitations 🎉</h2>
        <p>Vous avez terminé <strong>${esc(course.title)}</strong>.</p>
      </div>
    </main>
  </div>
</div>

<footer>
  ${brandLogo ? `<img class="footer-logo" src="${esc(brandLogo)}" alt="${esc(brandName)}">` : ""}
  ${esc(course.title)} — ${esc(brandName)}
</footer>

<script>
(function(){
  var VOICE = ${JSON.stringify(voice)};
  // Locale calculée à l'export : le paquet SCORM tourne parfois hors ligne,
  // et le repli « français si ce n'est pas de l'anglais » faisait lire une
  // leçon espagnole ou arabe par une voix française.
  var VOICE_LOCALE = ${JSON.stringify(localeDeVoix(voice.voice_id, voice.lang))};
  var lessons = Array.prototype.slice.call(document.querySelectorAll('.lesson'));
  var tocItems = Array.prototype.slice.call(document.querySelectorAll('.toc-item'));
  var done = {};
  var current = 0;
  var soundOn = false;

  function progress(){
    var n = Object.keys(done).length;
    var pct = lessons.length ? Math.round(n / lessons.length * 100) : 0;
    document.getElementById('bar').style.width = pct + '%';
    document.getElementById('pct').textContent = pct + '%';
    document.getElementById('finish').hidden = pct < 100;
  }

  function show(i){
    if (i < 0 || i >= lessons.length) return;
    stopSpeech();
    current = i;
    lessons.forEach(function(l, idx){ l.hidden = idx !== i; });
    tocItems.forEach(function(t, idx){ t.classList.toggle('active', idx === i); });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (soundOn) speakLesson();
  }

  tocItems.forEach(function(t, i){ t.addEventListener('click', function(){ show(i); }); });

  lessons.forEach(function(les, i){
    var btn = les.querySelector('.next-btn');
    if (!btn) return;
    if (i === lessons.length - 1) btn.textContent = 'Terminer le cours ✓';
    btn.addEventListener('click', function(){
      done[i] = true;
      tocItems[i] && tocItems[i].classList.add('done');
      progress();
      if (i < lessons.length - 1) show(i + 1);
    });
  });

  // ---- Quiz interactifs ----
  document.querySelectorAll('.quiz').forEach(function(quiz){
    var questions = JSON.parse(quiz.getAttribute('data-quiz'));
    var body = quiz.querySelector('.quiz-body');
    var answers = {};
    var submitted = false;

    function render(){
      body.innerHTML = '';
      questions.forEach(function(q, qi){
        var wrap = document.createElement('div');
        wrap.className = 'q';
        var p = document.createElement('p');
        p.textContent = (qi + 1) + '. ' + q.question;
        wrap.appendChild(p);
        q.options.forEach(function(opt, oi){
          var b = document.createElement('button');
          b.className = 'opt';
          b.disabled = submitted;
          if (answers[qi] === oi && !submitted) b.classList.add('sel');
          if (submitted && oi === q.correct_index) b.classList.add('good');
          if (submitted && answers[qi] === oi && oi !== q.correct_index) b.classList.add('bad');
          b.innerHTML = '<span class="lt">' + String.fromCharCode(65 + oi) + '</span><span>' + opt + '</span>';
          b.addEventListener('click', function(){ answers[qi] = oi; render(); });
          wrap.appendChild(b);
        });
        if (submitted) {
          var e = document.createElement('div');
          e.className = 'expl' + (answers[qi] === q.correct_index ? '' : ' ko');
          e.textContent = '💡 ' + q.explanation;
          wrap.appendChild(e);
        }
        body.appendChild(wrap);
      });
      var act = document.createElement('button');
      act.className = 'btn-primary';
      if (submitted) {
        var score = questions.filter(function(q, i){ return answers[i] === q.correct_index; }).length;
        act.textContent = 'Score : ' + score + '/' + questions.length + ' — Recommencer';
        act.addEventListener('click', function(){ answers = {}; submitted = false; render(); });
      } else {
        var n = Object.keys(answers).length;
        act.textContent = 'Valider mes réponses (' + n + '/' + questions.length + ')';
        act.disabled = n < questions.length;
        act.addEventListener('click', function(){ submitted = true; render(); });
      }
      body.appendChild(act);
    }
    render();
  });

  // ---- Voix off ----
  // 1. Essaie d'appeler l'API TTS neurale du serveur (même voix que dans l'éditeur)
  // 2. Si le serveur est inaccessible (hors-ligne, autre domaine), repli Web Speech API
  var APP_URL = ${JSON.stringify(appUrl)};
  // Voix off embarquée, fabriquée au moment de l'export avec la voix
  // configurée dans l'éditeur. C'est elle qui joue en premier : le fichier
  // n'a alors besoin d'aucun réseau, et parle de la bonne voix même ouvert
  // depuis une clé USB ou déposé dans un LMS hors ligne.
  var AUDIO = ${JSON.stringify(audio)};
  var audioCache = {};
  var currentAudio = null;
  var speaking = null;

  function stopSpeech(){
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (speaking) { speaking.classList.remove('speaking'); speaking = null; }
  }

  // Sélectionne la voix la plus naturelle disponible pour la locale donnée
  function pickBestVoice(locale){
    var voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    var lang = locale.split('-')[0].toLowerCase();
    // Candidats dans la bonne langue
    var candidates = voices.filter(function(v){
      return v.lang.toLowerCase().startsWith(lang);
    });
    if (!candidates.length) return null;
    // Score de qualité : Microsoft Natural > Google > Online > défaut, compact en dernier
    candidates.sort(function(a, b){
      function score(v){
        var n = v.name.toLowerCase();
        var s = 0;
        if (n.includes('natural')) s += 6;
        if (n.includes('microsoft')) s += 4;
        if (n.includes('google')) s += 3;
        if (n.includes('online')) s += 2;
        if (n.includes('premium')) s += 1;
        if (n.includes('compact') || n.includes('lite')) s -= 8;
        if (v.lang === locale) s += 2;
        return s;
      }
      return score(b) - score(a);
    });
    return candidates[0];
  }

  function browserSpeak(texts, index, el){
    if (!('speechSynthesis' in window)) return;
    var voiceLocale = VOICE_LOCALE;

    function doSpeak(){
      var voice = pickBestVoice(voiceLocale);
      var u = new SpeechSynthesisUtterance(texts[index]);
      u.lang = voiceLocale;
      u.rate = VOICE.rate; u.pitch = VOICE.pitch;
      if (voice) u.voice = voice;
      if (speaking) speaking.classList.remove('speaking');
      el.classList.add('speaking'); speaking = el;
      u.onend = function(){ speakNext(texts, index + 1); };
      u.onerror = function(){ speakNext(texts, index + 1); };
      window.speechSynthesis.speak(u);
    }

    // Les voix sont parfois chargées de façon asynchrone
    if (window.speechSynthesis.getVoices().length) {
      doSpeak();
    } else {
      window.speechSynthesis.addEventListener('voiceschanged', function onLoaded(){
        window.speechSynthesis.removeEventListener('voiceschanged', onLoaded);
        doSpeak();
      });
    }
  }

  function speakNext(texts, index){
    if (!soundOn) { stopSpeech(); return; }
    var les = lessons[current];
    var blocks = Array.prototype.slice.call(les.querySelectorAll('[data-voice="1"]'));
    if (index >= blocks.length) { stopSpeech(); return; }
    var el = blocks[index];
    var text = el.getAttribute('data-speech') || el.textContent || '';
    if (!text.trim()) { speakNext(texts, index + 1); return; }

    if (speaking) speaking.classList.remove('speaking');
    el.classList.add('speaking'); speaking = el;

    // 1er choix : la piste embarquée, exactement la voix de l'éditeur.
    var cle = el.getAttribute('data-audio');
    if (cle && AUDIO[cle]) {
      // Pas de playbackRate ici : la vitesse et la hauteur ont déjà été
      // appliquées à la fabrication de la piste. La régler une seconde fois
      // en doublerait l'effet.
      currentAudio = new Audio(AUDIO[cle]);
      currentAudio.onended = function(){ speakNext(texts, index + 1); };
      currentAudio.onerror = function(){ speakNext(texts, index + 1); };
      currentAudio.play().catch(function(){ speakNext(texts, index + 1); });
      return;
    }

    if (!APP_URL || !VOICE.voice_id) {
      browserSpeak(texts, index, el);
      return;
    }
    var cacheKey = VOICE.voice_id + '|' + text.slice(0, 100);
    if (audioCache[cacheKey]) {
      currentAudio = new Audio(audioCache[cacheKey]);
      currentAudio.onended = function(){ speakNext(texts, index + 1); };
      currentAudio.onerror = function(){ browserSpeak(texts, index, el); };
      currentAudio.play().catch(function(){ browserSpeak(texts, index, el); });
      return;
    }
    fetch(APP_URL + '/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text, lang: VOICE.lang, voice_id: VOICE.voice_id, rate: VOICE.rate, pitch: VOICE.pitch })
    }).then(function(r){
      if (!r.ok) throw new Error('tts-error');
      return r.blob();
    }).then(function(blob){
      var url = URL.createObjectURL(blob);
      audioCache[cacheKey] = url;
      if (!soundOn) return;
      currentAudio = new Audio(url);
      currentAudio.onended = function(){ speakNext(texts, index + 1); };
      currentAudio.onerror = function(){ speakNext(texts, index + 1); };
      currentAudio.play();
    }).catch(function(){
      browserSpeak(texts, index, el);
    });
  }

  function speakLesson(){
    stopSpeech();
    var les = lessons[current];
    var blocks = Array.prototype.slice.call(les.querySelectorAll('[data-voice="1"]'));
    if (blocks.length === 0) return;
    var texts = blocks.map(function(el){ return el.getAttribute('data-speech') || el.textContent || ''; });
    speakNext(texts, 0);
  }
  var soundBtn = document.getElementById('sound');
  if (soundBtn) {
    soundBtn.addEventListener('click', function(){
      soundOn = !soundOn;
      soundBtn.classList.toggle('on', soundOn);
      soundBtn.textContent = soundOn ? '🔊 Voix' : '🔇 Voix';
      if (soundOn) speakLesson(); else stopSpeech();
    });
  }

  show(0);
  progress();
})();
</script>
</body>
</html>`;
}

/**
 * Télécharge le cours en fichier HTML autonome.
 *
 * Asynchrone désormais : la voix off est fabriquée AVANT l'écriture du
 * fichier, pendant que la session est encore ouverte. `onAvancement` permet
 * d'en rendre compte — sur un cours dense, la synthèse prend une minute, et
 * un bouton qui ne dit rien pendant ce temps passe pour cassé.
 */
export async function downloadCourseHtml(
  course: Course,
  brandName?: string,
  marque: OptionsExport = {},
  onAvancement?: (a: AvancementAudio) => void
) {
  const appUrl = origineCanonique();
  const pistes = await genererAudioExport(course, onAvancement);
  // Fichier unique : les pistes deviennent des adresses `data:`.
  const audio = Object.fromEntries(
    Object.entries(pistes).map(([cle, b64]) => [cle, `data:audio/mpeg;base64,${b64}`])
  );
  const html = buildStandaloneHtml(course, brandName, appUrl, { ...marque, audio });
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${course.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50)}.html`;
  a.click();
  URL.revokeObjectURL(url);
}

// Version linéaire sans scripts, également utilisée dans l'aperçu d'impression.
export function supportPapier(original: Course, origine: string, organisme = "") {
  const cours = absolutiserMedias(original, origine);
  function ressource(nom: string, url: string) {
    const titre = esc(nom);
    return /^https?:\/\//i.test(url)
      ? `<p><a href="${esc(url)}">${titre}</a><br><small>${esc(url)}</small></p>`
      : `<p>${titre}</p>`;
  }
  function bloc(b: LessonBlock): string {
    switch (b.type) {
      case "quiz":
        return `<h3>${esc(b.title || "Quiz")}</h3>` + b.questions.map((q,i) =>
          `<section><strong>${i+1}. ${esc(q.question)}</strong>${q.options.map(v => "<div>□ &nbsp;" + esc(v) + "</div>").join("")}</section>`
        ).join("");
      case "accordion":
        return b.items.map(v => "<h3>" + esc(v.title) + "</h3>" + sanitizeHtml(v.content)).join("");
      case "embed": return "<p>" + esc(b.title || "Activité interactive à consulter en ligne") + "</p>";
      case "pdf": case "slides": case "video": return ressource(b.title || b.type, b.url);
      default: return renderBlock({ ...b, style: undefined }).replaceAll(' loading="lazy"', "");
    }
  }
  return `<!doctype html><html lang="${esc(cours.lang || "fr")}" dir="auto"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https: http:; base-uri 'none'; form-action 'none'">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(cours.title)}</title>
    <style>
      @page{margin:16mm}
      body{margin:auto;max-width:48rem;padding:4%;font:16px/1.55 system-ui,sans-serif;color:#102a45;overflow-wrap:anywhere}
      header{border-bottom:4px solid #fa893f;padding-bottom:1em}h1,h2,h3,h4{line-height:1.2;break-after:avoid}
      h1{font-size:2.3em}h2{margin-top:1.8em}small,a{color:#26567b}
      img{max-width:100%;max-height:55vh;object-fit:contain}pre{white-space:pre-wrap}
      table{width:100%;border-collapse:collapse}td,th{border:1px solid #aaa;padding:.3em}
      section,figure,.dia,.kpi-card{break-inside:avoid;margin:1em 0}section{border:1px solid #bccada;padding:1em;border-radius:10px}
      .dia-n,.acc-chev{display:none}blockquote{border-left:3px solid #fa893f;padding-left:1em}
      @media print{body{padding:0;font-size:11pt}article+article{break-before:page}img{max-height:14cm}}
    </style></head><body><header><b>${esc(organisme || "AI Darasa")}</b><h1>${esc(cours.title)}</h1>
    ${esc(cours.description || "")}</header>
    ${(cours.objectives || []).length ? "<ul>"+cours.objectives.map(o=>"<li>"+esc(o)+"</li>").join("")+"</ul>" : ""}
    ${cours.modules.map((m,i)=>`<article><h2>${i+1} · ${esc(m.title)}</h2>${m.lessons.map((l,j)=>
      `<h3>${i+1}.${j+1} &nbsp; ${esc(l.title)}</h3>${l.blocks.length ? l.blocks.map(bloc).join("") : esc(l.text_content || "")}
      ${(l.attachments || []).map(a=>ressource(a.name,a.url)).join("")}`).join("")}</article>`).join("")}</body></html>`;
}
