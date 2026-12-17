/*
 * Translations. English is built in (and is the fallback for any missing key);
 * other languages live in i18n/<lang>.js and are loaded on demand.
 *
 * Language choice: ?lang= in the address, else the browser's preferred
 * languages (navigator.languages, which normally follow the system), else English.
 * Nothing is stored on the device (no cookies, no localStorage).
 */
(function (root) {
  "use strict";

  const LANGS = {
    en: { name: "English", locale: "en-GB" },
    es: { name: "Español", locale: "es-ES" },
    fr: { name: "Français", locale: "fr-FR" },
    pt: { name: "Português", locale: "pt-PT" },
    de: { name: "Deutsch", locale: "de-DE" },
    it: { name: "Italiano", locale: "it-IT" },
    ru: { name: "Русский", locale: "ru-RU" },
    ja: { name: "日本語", locale: "ja-JP" },
  };

  // Bump together with the ?v= numbers in index.html (and the legal pages' styles.css link) on every release,
  // so browsers never mix cached old files with new ones.
  const VERSION = "16";

  const DICT = {};

  DICT.en = {
    // Page
    pageTitle: "Sun Path — sunrise, sunset, daylight and solar energy",
    tagline: "Sun times, sun path and solar energy for any place on Earth",
    language: "Language",

    // Location picker
    pickerAria: "Choose a location",
    searchPlaceholder: "Search a city, or type coordinates (41.65, -0.88)",
    searchAria: "Search a city",
    locate: "◎ My location",
    locateTitle: "Use my location",
    mapAria: "Map: click to choose a location",
    mapHint: "Click or drag the marker on the map to pick any point.",
    goToCoords: "Go to these coordinates",
    population: "pop. {n}",
    searchUnavailable: "Search is unavailable right now.",
    noPlaces: "No places found.",
    noGeolocation: "Your browser can't share its location.",
    geolocationFailed: "Couldn't get your location (permission denied or unavailable).",
    lookingUp: "Looking up place and time zone…",
    notInCity: "Not in a named city or town",
    timeZoneLine: "Time zone {tz} (UTC{offset} on this day)",
    timeZoneApprox: "Time zone couldn't be looked up; times use an approximate zone from the longitude, without daylight saving.",

    // Day bar
    day: "Day",
    prevDay: "Previous day",
    nextDay: "Next day",
    today: "Today",
    todayLower: "today",
    selected: "Selected",
    loading: "Loading…",

    // Events and quantities
    dawn: "Dawn",
    sunrise: "Sunrise",
    solarNoon: "Solar noon",
    sunset: "Sunset",
    dusk: "Dusk",
    daylight: "Daylight",
    night: "Night",
    hoursMinutes: "{h} h {m} min",
    neverSets: "never sets",
    neverRises: "never rises",
    noDarkness: "no darkness",
    noTwilight: "no twilight",
    sunUpAllDay: "Sun up all day",
    sunDownAllDay: "Sun down all day",

    // Table
    future: "Future",
    past: "Past",
    colDate: "Date",
    colLength: "Length",
    colChange: "Change",
    row1d: "1 day",
    row1w: "1 week",
    row2w: "2 weeks",
    row1m: "1 month",
    row3m: "3 months",
    row6m: "6 months",
    same: "same",
    longer: "{t} longer",
    shorter: "{t} shorter",
    notesTable: "<strong>Notes:</strong> <em>Italic</em> = daylight saving time. * = next day, † = previous day. Dawn and dusk are civil twilight (sun 6° below the horizon). Change is compared with the first row.",

    // Year graph
    yearGraph: "Year graph",
    selectedDay: "Selected day",
    yearGraphAria: "Night, dawn, daylight and dusk through the year",

    // Solar energy
    solarEnergy: "Solar energy",
    air: "Air",
    air2: "Very clean (mountains)",
    air3: "Average (countryside)",
    air4: "Hazy (city)",
    air55: "Very hazy (pollution, dust)",
    intensityTitle: "Intensity through the day",
    intensitySub: "· W/m² on a flat surface, clear sky",
    energyTitle: "Energy per day",
    energySub: "· kWh/m², clear sky",
    flatSurface: "Flat surface",
    facingSun: "Facing the sun",
    tileFlat: "{day} · flat surface",
    tileSun: "{day} · facing the sun",
    tilePeak: "{day} · peak",
    atTime: "at {t}",
    sunDoesntRise: "sun doesn't rise",
    perYearFlat: "Per year · flat surface",
    perYearSun: "Per year · facing the sun",
    avgPerDay: "avg {v} per day",
    atClock: "At {t}",
    sunDown: "sun down",
    directBeam: "Direct beam",
    peak: "Peak",
    peakAt: "{w} W/m² at {t}",
    intensityAria: "Clear-sky solar intensity by hour through the year",
    energyAria: "Clear-sky daily solar energy through the year",
    notesSolar: "Clear-sky estimate (Ineichen–Perez model) for this latitude and elevation: the most sunlight that can reach the ground on a cloudless day. Real values are lower on cloudy days. <em>Flat surface</em> is a horizontal surface, such as a flat roof or the ground; <em>facing the sun</em> is a surface that turns to follow the sun all day, the most any panel can collect. The <em>Air</em> setting is how clear the air is (haze, dust, pollution). Hover for details, click to select a day.",

    // Solar panel
    solarPanel: "Solar panel",
    thisPanel: "This panel",
    panel: "Panel",
    angleAria: "Choose the angle",
    angle: "Angle",
    mostPerYear: "Most per year",
    steadiest: "Steadiest months",
    custom: "Custom",
    tilt: "Tilt",
    facing: "Facing",
    flatNote: "(flat)",
    verticalNote: "(vertical)",
    hoursCount: "Hours that count",
    from: "From",
    to: "to",
    avgByMonth: "Average per day, by month",
    dayHourByHour: "{day}, hour by hour",
    perYear: "Per year",
    electricity: "≈ {v} kWh of electricity per m²",
    vsFlat: "Compared with flat",
    flatSurfaceValue: "flat surface: {v} kWh/m²",
    ofMaximum: "Of the maximum possible",
    facingSunValue: "facing the sun: {v} kWh/m²",
    worstMonth: "Worst month",
    perDayUnit: "kWh/m² per day",
    dayNote: "flat {a} · facing the sun {b}",
    monthAverage: "{month} · average per day",
    monthlyAria: "Average daily sunlight per month on the panel",
    dayAria: "Sunlight through the selected day",
    notesPanel: "<em>Most per year</em> finds the angle that collects the most sunlight over the year; <em>Steadiest months</em> finds the one whose worst month is as good as possible (useful to secure a minimum in winter). Both only count the hours you choose. Tilt is 0° flat and 90° vertical; facing is the compass direction the panel looks to. Figures are sunlight reaching the panel on clear days (direct, sky and 20% ground reflection), without shade or clouds; a typical panel turns about 20% of it into electricity.",

    // Sun path and analemma
    sunPath: "Sun path",
    sunPathAria: "Sun path diagram",
    juneSolstice: "June solstice",
    decemberSolstice: "December solstice",
    equinox: "Equinox",
    analemma: "Analemma",
    everyPosition: "Every position in the year",
    sunNow: "Sun now",
    noonAltitude: "Noon altitude",
    notesSunPath: "The circle is the horizon, seen from above with north up; the centre is straight overhead. Rings mark the sun's altitude every 10°. Dots are full hours; the part outside the circle is below the horizon. Azimuth is measured clockwise from north. Hover a path to read the time and position.",
    analemmaSub: "· where the sun is at the same time every day",
    time: "Time",
    followDst: "Follow summer time",
    winterTime: "(winter time)",
    notesAnalemma: "As a camera fixed in place would see it, photographing the sun at this time every day. The figure 8 appears because Earth's orbit is elliptical and its axis is tilted, so sundial time runs up to 16 minutes ahead of or behind the clock. With <em>Follow summer time</em>, the clock change splits it in two. Dots mark the 1st of each month; the large dot is the selected day.",
    sunNowTitle: "Sun now: altitude {alt}°, azimuth {az}° ({dir})",
    altitudeValue: "Altitude {v}°",
    belowHorizon: "(below horizon)",
    azimuthValue: "Azimuth {v}° ({dir})",
    sundialTime: "Sundial time {t}",
    sunAhead: "Sun {m} min ahead of mean time",
    sunBehind: "Sun {m} min behind mean time",
    analemmaBelow: "At this time the sun is well below the horizon all year.",
    analemmaAria: "Analemma: the sun's position at the same time every day of the year",

    howToRead: "How to read",

    yearProgress: "Day {n} of {total} · {elapsed}% of the year",

    notesYear: "Hover to read any day, click to select it. Steps in the bands are daylight-saving clock changes.",

    // SEO and About section

    metaDescription: "Free sunrise, sunset, dawn and dusk times for any place on Earth, with a year graph of daylight, sun path diagram, analemma, and clear-sky solar energy and solar-panel angle estimates.",

    aboutTitle: "About Sun Path",

    aboutHtml: "<p>Sun Path calculates sunrise, sunset, dawn and dusk for any place on Earth and any day, in local time and with daylight saving time. Choose a place by searching, clicking the map or using your location, then pick a day.</p><p><strong>Dawn</strong> and <strong>dusk</strong> are civil twilight: the sun is less than 6° below the horizon and there is still enough light outdoors. <strong>Solar noon</strong> is when the sun is highest. The <strong>sun path</strong> shows how the sun moves across the sky, and the <strong>analemma</strong> is the figure 8 it traces when seen at the same clock time throughout the year.</p><p>Solar energy figures are clear-sky estimates: the most sunlight that can reach a flat surface, a surface facing the sun, or a solar panel at the angle you choose, on cloudless days. Everything is calculated in your browser.</p>",

    noscript: "Sun Path needs JavaScript to calculate sun times. Please enable it in your browser.",


    // Units (Russian writes them differently)
    unitKwh: "kWh/m²",
    unitW: "W/m²",

    // Compass: 16 points from north, clockwise (index 0 = N, 4 = E, 8 = S, 12 = W)
    compass: ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"],

    // Footer
    footerData: "Data: <a href=\"https://open-meteo.com/\">Open-Meteo.com</a> (CC BY 4.0), <a href=\"https://www.geonames.org/\">GeoNames</a>, © <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap</a> contributors, <a href=\"https://github.com/tilezen/joerd/blob/master/docs/attribution.md\">Terrain Tiles</a>",
    terrainOver: "Over terrain",
    terrainHiddenAllDay: "hidden all day",
    terrainLine: "Terrain shadow · mountains up to {h}° ({dir})",
    terrainLow: "Terrain · skyline down to {h}° ({dir})",
    terrainInfo: "From elevation data within 40 km (about 30–60 m detail). Buildings and trees are not included.",
    behindTerrain: "Sun behind terrain",
    terrain: "Terrain",
    terrainFailed: "Terrain data unavailable",
    legalLink: "Legal notice &amp; privacy",
    sourceCode: "Source code",
    citiesLink: "Sunrise and sunset by city",
    popularCities: "Sunrise and sunset in popular cities",
    shortestDayLink: "Shortest day of the year",
    copyright: "© 2026 jgomezsa · All rights reserved",
  };

  // ---------- Language choice ----------

  // Every language has its own page: English at the site root, the others in /xx/ (generated by
  // tools/langs.mjs, with data-page-lang="xx" on <html>). BASE is the site root, from this script's address.
  const SITE = "https://jgomezsa.github.io/sunpath/";
  const me = typeof document !== "undefined" && document.currentScript;
  const BASE = me && me.src ? new URL(".", me.src).href : "./";
  const pageLang = (typeof document !== "undefined" && document.documentElement && document.documentElement.dataset
    && document.documentElement.dataset.pageLang) || null;
  const pageUrl = (lang) => `${BASE}${lang === "en" ? "" : lang + "/"}`;

  // Old links (root page with ?lang=xx) move to that language's own page.
  {
    const q = new URLSearchParams(location.search);
    const l = q.get("lang");
    if (!pageLang && l && l !== "en" && LANGS[l] && typeof location.replace === "function") {
      q.delete("lang");
      location.replace(`${pageUrl(l)}${q.toString() ? "?" + q : ""}${location.hash || ""}`);
    }
  }

  function detect() {
    const fromUrl = new URLSearchParams(location.search).get("lang");
    if (fromUrl && LANGS[fromUrl] && !pageLang) return { lang: fromUrl, tag: null };
    if (pageLang && LANGS[pageLang]) return { lang: pageLang, tag: null };
    const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "en"];
    for (const tag of prefs) {
      const base = String(tag).toLowerCase().split("-")[0];
      if (LANGS[base]) return { lang: base, tag };
    }
    return { lang: "en", tag: null };
  }

  const first = detect();
  const I18N = {
    LANGS,
    lang: first.lang,
    base: BASE,
    pageLang,
    pageUrl,
    // Regional formats follow the browser's own tag when it matches (e.g. pt-BR, de-AT).
    locale: first.tag && first.tag.includes("-") ? first.tag : LANGS[first.lang].locale,
  };

  function load(lang) {
    if (DICT[lang]) return Promise.resolve();
    return new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = `${BASE}i18n/${lang}.js?v=${VERSION}`;
      s.onload = resolve;
      s.onerror = resolve; // fall back to English
      document.head.append(s);
    });
  }

  /** Called by i18n/<lang>.js files. */
  I18N.add = (lang, dict) => { DICT[lang] = dict; };

  /** Translate a key, filling {placeholders}. Falls back to English, then to the key. */
  I18N.t = (key, vars) => {
    let s = (DICT[I18N.lang] && DICT[I18N.lang][key]) ?? DICT.en[key] ?? key;
    if (vars && typeof s === "string") s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return s;
  };

  /** Number with the language's decimal separator. */
  I18N.nf = (v, digits = 0) =>
    Number(v).toLocaleString(I18N.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

  let fmtCache = {};
  function fmt(opts) {
    const key = JSON.stringify(opts);
    if (!fmtCache[key]) fmtCache[key] = new Intl.DateTimeFormat(I18N.locale, { ...opts, timeZone: "UTC" });
    return fmtCache[key];
  }
  const utc = (d) => new Date(Date.UTC(d.y, d.m - 1, d.d));
  const cap = (s) => s.charAt(0).toLocaleUpperCase(I18N.locale) + s.slice(1);

  I18N.dateShort = (d) => fmt({ weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(utc(d));
  I18N.dateLong = (d) => cap(fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(utc(d)));
  I18N.dayMonth = (d) => fmt({ day: "numeric", month: "short" }).format(utc(d));
  /** Short month names, capitalised, without trailing dots. */
  I18N.months = () => Array.from({ length: 12 }, (_, m) =>
    cap(fmt({ month: "short" }).format(new Date(Date.UTC(2026, m, 15))).replace(/\.$/, "")));

  /** One-letter month names, for narrow charts. */
  I18N.monthsNarrow = () => Array.from({ length: 12 }, (_, m) =>
    fmt({ month: "narrow" }).format(new Date(Date.UTC(2026, m, 15))).toLocaleUpperCase(I18N.locale));
  /** Month labels that fit `px` pixels each. */
  I18N.monthsFor = (px) => (px < 34 ? I18N.monthsNarrow() : I18N.months());

  I18N.compass = (az) => I18N.t("compass")[Math.round((((az % 360) + 360) % 360) / 22.5) % 16];
  I18N.cardinal = (i) => I18N.t("compass")[i * 4]; // 0 N, 1 E, 2 S, 3 W

  /** Fill static text: data-i18n (text), data-i18n-html (markup), data-i18n-attr="attr:key;attr:key". */
  I18N.apply = (rootEl = document) => {
    rootEl.querySelectorAll("[data-i18n]").forEach((e) => { e.textContent = I18N.t(e.dataset.i18n); });
    rootEl.querySelectorAll("[data-i18n-html]").forEach((e) => { e.innerHTML = I18N.t(e.dataset.i18nHtml); });
    rootEl.querySelectorAll("[data-i18n-attr]").forEach((e) => {
      for (const pair of e.dataset.i18nAttr.split(";")) {
        const [attr, key] = pair.split(":");
        e.setAttribute(attr.trim(), I18N.t(key.trim()));
      }
    });
    document.documentElement.lang = I18N.lang;
    document.title = I18N.t("pageTitle");
    // Search engines that run scripts see the description and canonical address of the language shown.
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute("content", I18N.t("metaDescription"));
    const canon = document.querySelector('link[rel="canonical"]');
    if (canon) canon.href = `${SITE}${I18N.lang === "en" ? "" : I18N.lang + "/"}`;
  };

  /** Switch language; resolves once its texts are loaded and applied. */
  I18N.set = async (lang) => {
    if (!LANGS[lang]) lang = "en";
    await load(lang);
    I18N.lang = lang;
    I18N.locale = LANGS[lang].locale;
    fmtCache = {};
    I18N.apply();
  };

  I18N.ready = load(I18N.lang).then(() => I18N.apply());

  root.I18N = I18N;
})(globalThis);
