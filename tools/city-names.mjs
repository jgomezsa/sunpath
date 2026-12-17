// City names in each language, shared by tools/cities.mjs and tools/seasonal.mjs.
// From Open-Meteo's geocoding (populated places, the most populous match within ~30 km), cached in
// tools/city-names.json (commit it), plus OVERRIDES where the geocoder has no good local name.
// Fetching needs --allow-net=geocoding-api.open-meteo.com; without it, missing names fall back to English.

const namesUrl = new URL("./city-names.json", import.meta.url);

// Where the geocoder's names are missing or not the usual ones.
const OVERRIDES = {
  cologne: { es: "Colonia", fr: "Cologne", pt: "Colónia", de: "Köln", it: "Colonia", ru: "Кёльн", ja: "ケルン" },
  "nizhny-novgorod": { es: "Nizhni Nóvgorod", fr: "Nijni Novgorod", pt: "Níjni Novgorod", de: "Nischni Nowgorod", it: "Nižnij Novgorod", ru: "Нижний Новгород", ja: "ニジニ・ノヴゴロド" },
  seville: { es: "Sevilla", fr: "Séville", pt: "Sevilha", de: "Sevilla", it: "Siviglia", ru: "Севилья", ja: "セビリア" },
  amsterdam: { pt: "Amesterdão", ja: "アムステルダム" },
  "san-sebastian": { es: "San Sebastián", fr: "Saint-Sébastien", pt: "San Sebastián", de: "San Sebastián", it: "San Sebastián", ru: "Сан-Себастьян", ja: "サン・セバスティアン" },
};

export async function cityNames(cities, langs) {
  let names = {};
  try { names = JSON.parse(await Deno.readTextFile(namesUrl)); } catch { /* first run */ }
  const canFetch = (await Deno.permissions.query({ name: "net", host: "geocoding-api.open-meteo.com" })).state === "granted";
  let fetched = 0;
  for (const c of cities) {
    for (const l of langs) {
      if (l === "en" || names[c.slug]?.[l] || !canFetch) continue;
      const u = new URL("https://geocoding-api.open-meteo.com/v1/search");
      u.search = new URLSearchParams({ name: c.name, count: 10, language: l, format: "json" });
      const j = await (await fetch(u)).json();
      const near = (j.results || [])
        .filter((r) => r.country_code === c.cc && /^PPL/.test(r.feature_code || "") && r.feature_code !== "PPLX")
        .filter((r) => Math.hypot(r.latitude - c.lat, (r.longitude - c.lon) * Math.cos(c.lat * Math.PI / 180)) < 0.3)
        .sort((a, b) => (b.population || 0) - (a.population || 0))[0];
      (names[c.slug] ||= {})[l] = near ? near.name : c.name;
      fetched++;
      await new Promise((r) => setTimeout(r, 120)); // gentle on the free API
    }
  }
  if (fetched) await Deno.writeTextFile(namesUrl, JSON.stringify(names, null, 1) + "\n");
  for (const [slug, m] of Object.entries(OVERRIDES)) Object.assign(names[slug] ||= {}, m);
  return (c, l) => {
    if (l === "en") return c.name;
    // Spanish pages use Spain's official names for its own cities (A Coruña, Lleida, Girona…).
    if (l === "es" && c.cc === "ES") return OVERRIDES[c.slug]?.es || c.name;
    return names[c.slug]?.[l] || c.name;
  };
}
