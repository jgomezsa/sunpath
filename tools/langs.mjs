// Generates one static page per language (xx/index.html) from index.html (the English page) and the
// dictionaries, so search engines find each language at its own address with its text already in the HTML.
// It also rewrites the language block of sitemap.xml.
// Run after any change to index.html or the dictionaries:
//   deno run --allow-read --allow-write tools/langs.mjs

const ROOT = new URL("../", import.meta.url);
const SITE = "https://jgomezsa.github.io/sunpath/";

// The dictionaries, read through I18N itself (stubs for the browser objects it touches).
globalThis.location = { search: "", hash: "" };
globalThis.navigator = { languages: ["en"] };
globalThis.document = { querySelectorAll: () => [], querySelector: () => null, documentElement: { dataset: {} }, head: { append() {} } };
await import(new URL("i18n.js", ROOT).href);
const I18N = globalThis.I18N;
const LANGS = Object.keys(I18N.LANGS);
for (const l of LANGS) if (l !== "en") await import(new URL(`i18n/${l}.js`, ROOT).href);
const tr = (lang, key) => { I18N.lang = lang; return I18N.t(key); };

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s) => esc(s).replace(/"/g, "&quot;");
const OG = { en: "en_GB", es: "es_ES", fr: "fr_FR", pt: "pt_PT", de: "de_DE", it: "it_IT", ru: "ru_RU", ja: "ja_JP" };
const pageUrl = (l) => `${SITE}${l === "en" ? "" : l + "/"}`;

const template = await Deno.readTextFile(new URL("index.html", ROOT));
for (const l of LANGS) {
  if (!template.includes(`hreflang="${l}" href="${pageUrl(l)}"`)) throw new Error(`index.html: hreflang link for ${l} should point to ${pageUrl(l)}`);
}

/** Replace the content of every element marked data-i18n / data-i18n-html, checking it holds the English text. */
function translateBody(html, lang) {
  const problems = [];
  for (const [attr, isHtml] of [["data-i18n", false], ["data-i18n-html", true]]) {
    const re = new RegExp(`<(\\w+)\\b[^>]*?\\s${attr}="([^"]+)"[^>]*>`, "g");
    let out = "", last = 0, m;
    while ((m = re.exec(html))) {
      const [open, tag, key] = m;
      const start = m.index + open.length;
      const en = isHtml ? tr("en", key) : esc(tr("en", key));
      const close = `</${tag}>`;
      if (!html.startsWith(en + close, start)) { problems.push(`${attr}="${key}"`); continue; }
      out += html.slice(last, start) + (isHtml ? tr(lang, key) : esc(tr(lang, key)));
      last = start + en.length;
    }
    html = out + html.slice(last);
  }
  // data-i18n-attr="attr:key;attr:key"
  html = html.replace(/<[^>]*\sdata-i18n-attr="([^"]+)"[^>]*>/g, (tagText, spec) => {
    for (const pair of spec.split(";")) {
      const [a, k] = pair.split(":").map((x) => x.trim());
      const re = new RegExp(`(\\s${a}=")[^"]*(")`);
      if (!re.test(tagText)) { problems.push(`data-i18n-attr ${a}:${k}`); continue; }
      tagText = tagText.replace(re, `$1${escAttr(tr(lang, k))}$2`);
    }
    return tagText;
  });
  if (problems.length) throw new Error(`index.html static English differs from DICT.en for: ${problems.join(", ")}`);
  return html;
}

function page(lang) {
  let html = translateBody(template, lang);
  const title = tr(lang, "pageTitle"), desc = tr(lang, "metaDescription");
  const swap = (re, value) => {
    if (!re.test(html)) throw new Error(`template: no match for ${re}`);
    html = html.replace(re, value);
  };
  swap(/<html lang="en">/, `<html lang="${lang}" data-page-lang="${lang}">`);
  swap(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  swap(/(<meta name="description" content=")[^"]*(")/, `$1${escAttr(desc)}$2`);
  swap(/(<meta property="og:title" content=")[^"]*(")/, `$1${escAttr(title)}$2`);
  swap(/(<meta property="og:description" content=")[^"]*(")/, `$1${escAttr(desc)}$2`);
  swap(/(<link rel="canonical" href=")[^"]*(")/, `$1${pageUrl(lang)}$2`);
  swap(/(<meta property="og:url" content=")[^"]*(")/, `$1${pageUrl(lang)}$2`);
  swap(/(\n  "url": ")[^"]*(")/, `$1${pageUrl(lang)}$2`);
  swap(/(\n  "description": ")[^"]*(")/, `$1${JSON.stringify(desc).slice(1, -1)}$2`);
  // Open Graph locales: this language first, the others as alternates.
  swap(/  <meta property="og:locale" content="[^"]*">\n(  <meta property="og:locale:alternate" content="[^"]*">\n)+/,
    `  <meta property="og:locale" content="${OG[lang]}">\n` +
    LANGS.filter((l) => l !== lang).map((l) => `  <meta property="og:locale:alternate" content="${OG[l]}">\n`).join(""));
  // Pages live one folder down: relative addresses get "../".
  html = html.replace(/(\s(?:href|src)=")(?!https?:|#|data:|mailto:|\/|\.\.\/)([^"]*")/g, "$1../$2");
  // The seasonal page and the city pages exist in every language, next to this page (xx/shortest-day/, xx/cities/).
  html = html.replace(/(<a id="seasonal-link" href=")\.\.\/shortest-day\/"/, `$1shortest-day/"`);
  html = html.replace(/(<a id="cities-link" href=")\.\.\/cities\/"/, `$1cities/"`);
  // The English legal link of the template points to this language's legal page.
  html = html.replace(/(<a id="legal-link" href=")\.\.\/legal\.html"/, `$1../legal.${lang}.html"`);
  return `<!-- Generated by tools/langs.mjs from index.html — do not edit by hand. -->\n${html}`;
}

for (const l of LANGS) {
  if (l === "en") continue;
  const dir = new URL(`${l}/`, ROOT);
  await Deno.mkdir(dir, { recursive: true });
  await Deno.writeTextFile(new URL("index.html", dir), page(l));
}

// Sitemap: the main page in every language, each listing all the others (replaces the old ?lang= entries).
const smUrl = new URL("sitemap.xml", ROOT);
let sm = (await Deno.readTextFile(smUrl)).replace(/\r\n/g, "\n");
const alts = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${pageUrl(l)}"/>`).join("\n") +
  `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}"/>`;
const block = "  <!-- languages: generated by tools/langs.mjs -->\n" +
  LANGS.map((l) => `  <url>\n    <loc>${pageUrl(l)}</loc>\n${alts}\n  </url>`).join("\n") + "\n  <!-- /languages -->\n";
const marked = /  <!-- languages:[\s\S]*?<!-- \/languages -->\n/;
if (marked.test(sm)) sm = sm.replace(marked, block);
else {
  // First run: drop the root and ?lang= entries, put the block first.
  const esc2 = SITE.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  sm = sm.replace(new RegExp(`  <url>\\s*<loc>${esc2}(\\?lang=\\w+)?</loc>[\\s\\S]*?</url>\\n`, "g"), "");
  sm = sm.replace(/(<urlset[^>]*>\n)/, `$1${block}`);
}
await Deno.writeTextFile(smUrl, sm);
console.log(`Language pages written: ${LANGS.filter((l) => l !== "en").join(", ")}`);
