// Generates the static city pages (cities/<slug>/index.html), the cities index (cities/index.html)
// and the city block of sitemap.xml, using the site's own sun code.
// Run from anywhere:  deno run --allow-read --allow-write tools/cities.mjs [year]
// The year only fixes which calendar is used (summer-time dates); pages never show it.

import "../sun.js";
globalThis.document = globalThis.document || {};
globalThis.I18N = globalThis.I18N || { t: (k) => k, nf: (v) => String(v) };
await import("../panel.js");

const S = globalThis.SunTimes;
const P = globalThis.SolarPanel;
const ROOT = new URL("../", import.meta.url);
const SITE = "https://jgomezsa.github.io/sunpath/";
const V = "14";                      // cache-busting version, same as index.html
const YEAR = +(Deno.args[0] || 2027);
const TL = 3;                        // air clarity, the site's default

import { CITIES } from "./cities-data.mjs";

// ---------- Formatting ----------

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const pad = (n) => String(n).padStart(2, "0");
const clock = (e) => `${pad(e.hh)}:${pad(e.mm)}`;
const len = (min) => `${Math.floor(min / 60)} h ${pad(min % 60)} min`;
const dm = (d) => `${d.d} ${MONTHS[d.m - 1]}`;
const num = (v, dec = 0) => v.toLocaleString("en-GB", { minimumFractionDigits: dec, maximumFractionDigits: dec });
const coord = (v, pos, neg) => `${num(Math.abs(v), 2)}° ${v >= 0 ? pos : neg}`;
const minutesOf = (e) => e.hh * 60 + e.mm + 1440 * e.dayOffset;
const compass = (az) => ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(az / 45) % 8];

// ---------- Calculations ----------

function compute(c) {
  const days = [];
  for (let d = { y: YEAR, m: 1, d: 1 }; d.y === YEAR; d = S.addDays(d, 1)) days.push(S.dayInfo(d, c.lat, c.lon, c.tz));
  for (const day of days) {
    if (day.sunrise.always || day.sunset.always) throw new Error(`${c.name}: polar day/night not supported on city pages`);
  }
  const by = (f, pick) => days.reduce((b, x) => (pick(f(x), f(b)) ? x : b));
  const max = (a, b) => a > b, min = (a, b) => a < b;
  // Several days share the extreme length to the minute: take the one closest to the solstice.
  const near = (m, d) => (x) => -Math.abs(Date.UTC(YEAR, x.date.m - 1, x.date.d) - Date.UTC(YEAR, m - 1, d));
  const extreme = (sign, m, d) => days.reduce((b, x) => {
    const k = sign * (x.daylight.minutes - b.daylight.minutes);
    return k > 0 || (k === 0 && near(m, d)(x) > near(m, d)(b)) ? x : b;
  });
  const north = c.lat >= 0;
  const longest = extreme(1, north ? 6 : 12, 21);
  const shortest = extreme(-1, north ? 12 : 6, 21);
  const earlyRise = by((x) => minutesOf(x.sunrise), min);
  const lateRise = by((x) => minutesOf(x.sunrise), max);
  const earlySet = by((x) => minutesOf(x.sunset), min);
  const lateSet = by((x) => minutesOf(x.sunset), max);
  const noonAlt = (m, d) => S.sunPosition(S.dayInfo({ y: YEAR, m, d }, c.lat, c.lon, c.tz).noon.ms, c.lat, c.lon).alt;
  const monthly = MONTHS.map((_, i) => S.dayInfo({ y: YEAR, m: i + 1, d: 15 }, c.lat, c.lon, c.tz));

  // Clear-sky energy: flat ground, and a fixed panel at the best angle for the whole year.
  const best = P.best({ year: YEAR, lat: c.lat, lon: c.lon, tz: c.tz, elev: c.elev, tl: TL, win: [0, 24] }, "year");
  let flat = 0, panel = 0;
  const step = 20 * 60000;
  const t0 = Date.UTC(YEAR, 0, 1) - 12 * 3600000, t1 = Date.UTC(YEAR + 1, 0, 1) + 12 * 3600000;
  for (let t = t0 + step / 2; t < t1; t += step) {
    const p = S.localParts(t, c.tz);
    if (p.y !== YEAR) continue;
    const k = S.clearSky(t, c.lat, c.lon, c.elev, TL);
    flat += k.ghi; panel += P.onPanel(k, best.tilt, best.az);
  }
  const kwh = (w) => (w * 20) / 60 / 1000;
  return {
    days, longest, shortest, earlyRise, lateRise, earlySet, lateSet, monthly,
    noonJune: noonAlt(6, 21), noonDec: noonAlt(12, 21),
    solar: { flat: kwh(flat), panel: kwh(panel), tilt: best.tilt, az: best.az },
  };
}

// ---------- Year chart (static SVG, same colours and orientation as the main page) ----------

function yearChart(r) {
  const W = 800, H = 300, L = 34, R = 8, T = 8, B = 24, PW = W - L - R, PH = H - T - B;
  const n = r.days.length;
  const x = (i) => L + (i / n) * PW;
  const y = (min) => T + PH - (Math.min(Math.max(min, 0), 1440) / 1440) * PH;
  const val = (e, fallback) => (e.always ? fallback : minutesOf(e));
  const curve = (f) => r.days.map((d, i) => [x(i + 0.5), y(f(d))]);
  const band = (top, bottom) => {
    const a = curve(top), b = curve(bottom).reverse();
    return [...a, ...b].map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
  };
  const dawn = (d) => val(d.dawn, 0), rise = (d) => minutesOf(d.sunrise), set = (d) => minutesOf(d.sunset), dusk = (d) => val(d.dusk, 1440);
  let grid = "", ticks = "";
  for (let h = 0; h <= 24; h += 3) {
    grid += `<line x1="${L}" x2="${W - R}" y1="${y(h * 60)}" y2="${y(h * 60)}"/>`;
    ticks += `<text x="${L - 5}" y="${y(h * 60) + 4}" text-anchor="end">${pad(h)}</text>`;
  }
  let start = 0;
  MONTHS.forEach((m, i) => {
    const days = new Date(Date.UTC(YEAR, i + 1, 0)).getUTCDate();
    if (i) grid += `<line class="m" x1="${x(start)}" x2="${x(start)}" y1="${T}" y2="${T + PH}"/>`;
    ticks += `<text x="${x(start + days / 2)}" y="${H - 7}" text-anchor="middle">${m.slice(0, 3)}</text>`;
    start += days;
  });
  return `<svg class="city-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Daylight, twilight and night through the year">
      <rect class="b-night" x="${L}" y="${T}" width="${PW}" height="${PH}"/>
      <polygon class="b-dawn" points="${band(rise, dawn)}"/>
      <polygon class="b-dusk" points="${band(dusk, set)}"/>
      <polygon class="b-sun" points="${band(set, rise)}"/>
      <g class="grid">${grid}</g>
      <g class="tick">${ticks}</g>
    </svg>`;
}

// ---------- HTML ----------

const head = ({ title, description, path, extra = "" }) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${SITE}${path}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Sun Path">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${SITE}${path}">
  <meta property="og:image" content="${SITE}icons/og-image.png">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="../../icons/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="../../icons/icon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="../../icons/icon-180.png">
  <meta name="theme-color" content="#1f2a44">
  <link rel="stylesheet" href="../../styles.css?v=${V}">${extra}
</head>`;

const top = (up, tagline) => `<header class="top">
    <p class="site-name"><a href="${up}" class="home"><img class="logo" src="${up}icons/favicon.svg" alt="" width="30" height="30"> Sun Path</a></p>
    <p class="tagline">${esc(tagline)}</p>
  </header>`;

const foot = (up) => `<footer class="foot">
    <p>
      <a href="${up}cities/">European cities</a> ·
      <a href="${up}shortest-day/">Shortest day of the year</a> ·
      <a href="${up}legal.html">Legal notice &amp; privacy</a> ·
      <a href="https://github.com/jgomezsa/sunpath">Source code</a> ·
      © 2026 jgomezsa · All rights reserved
    </p>
  </footer>
  <script src="${up}visit.js?v=${V}" data-count defer></script>
</body>
</html>
`;

function appLink(c) {
  const q = new URLSearchParams({ lat: c.lat, lon: c.lon, tz: c.tz, name: c.name, region: c.country, elev: c.elev, lang: "en" });
  return `../../?${q.toString().replace(/&/g, "&amp;")}`;
}

function cityPage(c, r, all) {
  const t = (e) => `<td class="${e.cls}${e.dst ? " dst" : ""}">${clock(e)}${e.dayOffset > 0 ? "<sup>*</sup>" : ""}</td>`;
  const rows = r.monthly.map((d, i) => `<tr><th>${MONTHS[i]}</th>${t({ ...d.dawn, cls: "c-dawn" })}${t({ ...d.sunrise, cls: "c-sun" })}${t({ ...d.sunset, cls: "c-sun" })}${t({ ...d.dusk, cls: "c-dusk" })}<td>${len(d.daylight.minutes)}</td></tr>`).join("\n            ");
  const anyDst = r.monthly.some((d) => d.sunrise.dst);
  const fact = (label, value, note) => `<div><span>${label}</span><b>${value}</b><small>${note}</small></div>`;
  const dir = compass(r.solar.az);
  const description = `Sunrise, sunset, dawn and dusk in ${c.name} through the year: the longest day lasts ${len(r.longest.daylight.minutes)} (${dm(r.longest.date)}), the shortest ${len(r.shortest.daylight.minutes)} (${dm(r.shortest.date)}). Monthly table, sun height and best solar-panel angle.`;
  const others = all.filter((o) => o !== c).sort((a, b) => a.name.localeCompare(b.name))
    .map((o) => `<a href="../${o.slug}/">${esc(o.name)}</a>`).join(" · ");
  const ld = { "@context": "https://schema.org", "@type": "WebPage", name: `Sunrise and sunset in ${c.name}`, url: `${SITE}cities/${c.slug}/`,
    about: { "@type": "City", name: c.name, containedInPlace: { "@type": "Country", name: c.country },
      geo: { "@type": "GeoCoordinates", latitude: c.lat, longitude: c.lon, elevation: c.elev } },
    isPartOf: { "@type": "WebSite", name: "Sun Path", url: SITE } };
  return `${head({ title: `Sunrise and sunset in ${c.name}, ${c.country} — Sun Path`, description, path: `cities/${c.slug}/`,
    extra: `\n  <script type="application/ld+json">${JSON.stringify(ld)}</script>` })}
<body>
  ${top("../../", "Sunrise, sunset and daylight for any place on Earth")}

  <main class="legal city">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="../../">Sun Path</a> › <a href="../">Cities</a> › ${esc(c.name)}</nav>
    <h1>Sunrise and sunset in ${esc(c.name)}</h1>
    <p class="place-line">${esc(c.country)} · ${coord(c.lat, "N", "S")}, ${coord(c.lon, "E", "W")} · ${c.elev} m · ${esc(c.tz)}</p>

    <div class="facts">
      ${fact("Longest day", len(r.longest.daylight.minutes), `${dm(r.longest.date)} · ${clock(r.longest.sunrise)}–${clock(r.longest.sunset)}`)}
      ${fact("Shortest day", len(r.shortest.daylight.minutes), `${dm(r.shortest.date)} · ${clock(r.shortest.sunrise)}–${clock(r.shortest.sunset)}`)}
      ${fact("Earliest sunrise", clock(r.earlyRise.sunrise), dm(r.earlyRise.date))}
      ${fact("Latest sunrise", clock(r.lateRise.sunrise), dm(r.lateRise.date))}
      ${fact("Earliest sunset", clock(r.earlySet.sunset), dm(r.earlySet.date))}
      ${fact("Latest sunset", clock(r.lateSet.sunset), dm(r.lateSet.date))}
      ${fact("Sun at noon", `${num(r.noonJune)}° / ${num(r.noonDec)}°`, "height in June / December")}
      ${fact("Best fixed panel", `${r.solar.tilt}° ${dir}`, `≈ ${num(r.solar.panel, 0)} kWh/m² a year, clear sky`)}
    </div>

    <p class="cta"><a class="btn-cta" href="${appLink(c)}">Open ${esc(c.name)} in Sun Path →</a>
      <span>any day, sun path diagram, analemma, solar energy</span></p>

    <h2>Daylight through the year</h2>
    ${yearChart(r)}
    <ul class="legend">
      <li><span class="sw b-sun"></span>Daylight</li><li><span class="sw b-dawn"></span>Dawn</li>
      <li><span class="sw b-dusk"></span>Dusk</li><li><span class="sw b-night"></span>Night</li>
    </ul>

    <h2>Month by month</h2>
    <div class="table-wrap">
      <table>
        <thead><tr><th>15th of</th><th>Dawn</th><th>Sunrise</th><th>Sunset</th><th>Dusk</th><th>Daylight</th></tr></thead>
        <tbody>
            ${rows}
        </tbody>
      </table>
    </div>
    <p class="note">Local time${anyDst ? "; <i>italic</i> = summer time" : ""}. Dawn and dusk are civil twilight (sun 6° below the horizon).
      Solar figures are clear-sky estimates: clouds, shade and losses lower them.</p>

    <h2>Other cities</h2>
    <p class="others">${others}</p>
  </main>

  ${foot("../../")}`;
}

function indexPage(list) {
  const rows = [...list].sort((a, b) => a.c.country.localeCompare(b.c.country) || a.c.name.localeCompare(b.c.name))
    .map(({ c, r }) => `<tr><th><a href="${c.slug}/">${esc(c.name)}</a></th><td class="left">${esc(c.country)}</td><td>${len(r.longest.daylight.minutes)}</td><td>${len(r.shortest.daylight.minutes)}</td><td>${clock(r.earlyRise.sunrise)}</td><td>${clock(r.lateSet.sunset)}</td></tr>`)
    .join("\n          ");
  const description = `Sunrise, sunset and day length in ${list.length} European cities: longest and shortest day, earliest sunrise and latest sunset, with a page for each city.`;
  return `${head({ title: "Sunrise and sunset in European cities — Sun Path", description, path: "cities/" })
    .replace(/\.\.\/\.\.\//g, "../")}
<body>
  ${top("../", "Sunrise, sunset and daylight for any place on Earth")}

  <main class="legal city">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="../">Sun Path</a> › Cities</nav>
    <h1>Sunrise and sunset in European cities</h1>
    <p class="place-line">Pick a city for its month-by-month times, or <a href="../">open Sun Path</a> for any place on Earth.</p>
    <div class="table-wrap">
      <table class="cities-table">
        <thead><tr><th>City</th><th>Country</th><th>Longest day</th><th>Shortest day</th><th>Earliest sunrise</th><th>Latest sunset</th></tr></thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>
    <p class="note">Local time. Day length is from sunrise to sunset.</p>
  </main>

  ${foot("../")}`;
}

// ---------- Write ----------

const results = [];
for (const c of CITIES) {
  const r = compute(c);
  results.push({ c, r });
  const dir = new URL(`cities/${c.slug}/`, ROOT);
  await Deno.mkdir(dir, { recursive: true });
  await Deno.writeTextFile(new URL("index.html", dir), cityPage(c, r, CITIES));
}
await Deno.writeTextFile(new URL("cities/index.html", ROOT), indexPage(results));

// Sitemap: replace the block between the city markers (or add it before </urlset>).
const smUrl = new URL("sitemap.xml", ROOT);
let sm = await Deno.readTextFile(smUrl);
const block = "  <!-- cities: generated by tools/cities.mjs -->\n" +
  ["cities/", ...CITIES.map((c) => `cities/${c.slug}/`)].map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join("\n") +
  "\n  <!-- /cities -->\n";
sm = /  <!-- cities:[\s\S]*?<!-- \/cities -->\n/.test(sm)
  ? sm.replace(/  <!-- cities:[\s\S]*?<!-- \/cities -->\n/, block)
  : sm.replace("</urlset>", block + "</urlset>");
await Deno.writeTextFile(smUrl, sm);

console.log(`${CITIES.length} city pages + index for ${YEAR}`);
for (const { c, r } of results) {
  console.log(`${c.name.padEnd(17)} long ${len(r.longest.daylight.minutes)}  short ${len(r.shortest.daylight.minutes)}  tilt ${r.solar.tilt}°/${r.solar.az}°  flat ${num(r.solar.flat)}  panel ${num(r.solar.panel)}`);
}
