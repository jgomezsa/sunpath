// Every city with a static page (also used by the seasonal pages). Shared by tools/cities.mjs and tools/seasonal.mjs.
// Each city: { name (English), cc (ISO country), region ("europe" | "americas"), lat, lon, tz, elev, slug }.
// The first 50 have checked coordinates here. The others only have a name and country: their coordinates, time zone
// (districts "PPLX" excluded: "Salamanca" also names a district of Madrid) and elevation come from Open-Meteo's geocoding (populated places, the most populous match), fetched once and cached
// in tools/cities-geo.json (commit it). Fetching needs --allow-net; without it, cities not yet in the cache are skipped.

const CC = {"Turkey": "TR", "Russia": "RU", "United Kingdom": "GB", "Germany": "DE", "Spain": "ES", "Ukraine": "UA", "Italy": "IT", "France": "FR", "Romania": "RO", "Belarus": "BY", "Austria": "AT", "Poland": "PL", "Hungary": "HU", "Serbia": "RS", "Czechia": "CZ", "Bulgaria": "BG", "Croatia": "HR", "Latvia": "LV", "Netherlands": "NL", "Greece": "GR", "Sweden": "SE", "Finland": "FI", "Denmark": "DK", "Portugal": "PT", "Ireland": "IE", "Norway": "NO", "Belgium": "BE", "Lithuania": "LT"};

// Largest European cities (by population, with every big capital): [name, country, lat, lon, IANA time zone, elevation m]
const EUROPE = [
  ["Istanbul", "Turkey", 41.0082, 28.9784, "Europe/Istanbul", 39],
  ["Moscow", "Russia", 55.7558, 37.6173, "Europe/Moscow", 156],
  ["London", "United Kingdom", 51.5074, -0.1278, "Europe/London", 11],
  ["Saint Petersburg", "Russia", 59.9343, 30.3351, "Europe/Moscow", 3],
  ["Berlin", "Germany", 52.5200, 13.4050, "Europe/Berlin", 34],
  ["Madrid", "Spain", 40.4168, -3.7038, "Europe/Madrid", 657],
  ["Kyiv", "Ukraine", 50.4501, 30.5234, "Europe/Kyiv", 179],
  ["Rome", "Italy", 41.9028, 12.4964, "Europe/Rome", 21],
  ["Paris", "France", 48.8566, 2.3522, "Europe/Paris", 35],
  ["Bucharest", "Romania", 44.4268, 26.1025, "Europe/Bucharest", 70],
  ["Minsk", "Belarus", 53.9006, 27.5590, "Europe/Minsk", 220],
  ["Vienna", "Austria", 48.2082, 16.3738, "Europe/Vienna", 190],
  ["Hamburg", "Germany", 53.5511, 9.9937, "Europe/Berlin", 6],
  ["Warsaw", "Poland", 52.2297, 21.0122, "Europe/Warsaw", 100],
  ["Budapest", "Hungary", 47.4979, 19.0402, "Europe/Budapest", 102],
  ["Barcelona", "Spain", 41.3874, 2.1686, "Europe/Madrid", 12],
  ["Munich", "Germany", 48.1351, 11.5820, "Europe/Berlin", 519],
  ["Kharkiv", "Ukraine", 49.9935, 36.2304, "Europe/Kyiv", 152],
  ["Milan", "Italy", 45.4642, 9.1900, "Europe/Rome", 120],
  ["Belgrade", "Serbia", 44.7866, 20.4489, "Europe/Belgrade", 117],
  ["Prague", "Czechia", 50.0755, 14.4378, "Europe/Prague", 235],
  ["Sofia", "Bulgaria", 42.6977, 23.3219, "Europe/Sofia", 550],
  ["Kazan", "Russia", 55.7887, 49.1221, "Europe/Moscow", 116],
  ["Nizhny Novgorod", "Russia", 56.2965, 43.9361, "Europe/Moscow", 141],
  ["Birmingham", "United Kingdom", 52.4862, -1.8904, "Europe/London", 140],
  ["Cologne", "Germany", 50.9375, 6.9603, "Europe/Berlin", 53],
  ["Naples", "Italy", 40.8518, 14.2681, "Europe/Rome", 17],
  ["Turin", "Italy", 45.0703, 7.6869, "Europe/Rome", 239],
  ["Valencia", "Spain", 39.4699, -0.3763, "Europe/Madrid", 15],
  ["Marseille", "France", 43.2965, 5.3698, "Europe/Paris", 12],
  ["Odesa", "Ukraine", 46.4825, 30.7233, "Europe/Kyiv", 40],
  ["Zagreb", "Croatia", 45.8150, 15.9819, "Europe/Zagreb", 158],
  ["Kraków", "Poland", 50.0647, 19.9450, "Europe/Warsaw", 219],
  ["Riga", "Latvia", 56.9496, 24.1052, "Europe/Riga", 6],
  ["Amsterdam", "Netherlands", 52.3676, 4.9041, "Europe/Amsterdam", 0],
  ["Seville", "Spain", 37.3891, -5.9845, "Europe/Madrid", 7],
  ["Zaragoza", "Spain", 41.65606, -0.87734, "Europe/Madrid", 214],
  ["Athens", "Greece", 37.9838, 23.7275, "Europe/Athens", 70],
  ["Frankfurt", "Germany", 50.1109, 8.6821, "Europe/Berlin", 112],
  ["Stockholm", "Sweden", 59.3293, 18.0686, "Europe/Stockholm", 28],
  ["Helsinki", "Finland", 60.1699, 24.9384, "Europe/Helsinki", 17],
  ["Copenhagen", "Denmark", 55.6761, 12.5683, "Europe/Copenhagen", 14],
  ["Lisbon", "Portugal", 38.7223, -9.1393, "Europe/Lisbon", 45],
  ["Dublin", "Ireland", 53.3498, -6.2603, "Europe/Dublin", 20],
  ["Oslo", "Norway", 59.9139, 10.7522, "Europe/Oslo", 23],
  ["Brussels", "Belgium", 50.8503, 4.3517, "Europe/Brussels", 76],
  ["Vilnius", "Lithuania", 54.6872, 25.2797, "Europe/Vilnius", 112],
  ["Lyon", "France", 45.7640, 4.8357, "Europe/Paris", 173],
  ["Manchester", "United Kingdom", 53.4808, -2.2426, "Europe/London", 38],
  ["Porto", "Portugal", 41.1579, -8.6291, "Europe/Lisbon", 80],
];

// Spain's provincial and regional capitals (the ones not above). [name, search text if different]
const SPAIN = [
  ["A Coruña"], ["Albacete"], ["Alicante"], ["Almería"], ["Ávila"], ["Badajoz"], ["Bilbao"], ["Burgos"], ["Cáceres"],
  ["Cádiz"], ["Castellón de la Plana", "Castellón"], ["Ciudad Real"], ["Córdoba"], ["Cuenca"], ["Girona"], ["Granada"],
  ["Guadalajara"], ["Huelva"], ["Huesca"], ["Jaén"], ["Las Palmas de Gran Canaria"], ["León"], ["Lleida"], ["Logroño"],
  ["Lugo"], ["Málaga"], ["Mérida"], ["Murcia"], ["Ourense"], ["Oviedo"], ["Palencia"], ["Palma"], ["Pamplona"],
  ["Pontevedra"], ["Salamanca"], ["San Sebastián", "Donostia"], ["Santa Cruz de Tenerife"], ["Santander"], ["Santiago de Compostela"],
  ["Segovia"], ["Soria"], ["Tarragona"], ["Teruel"], ["Toledo"], ["Valladolid"], ["Vitoria-Gasteiz"], ["Zamora"],
  ["Ceuta"], ["Melilla"],
];

// Main Latin American cities (capitals and the largest). [name, country code, search text if different]
const AMERICAS = [
  ["Mexico City", "MX"], ["Guadalajara", "MX"], ["Monterrey", "MX"], ["Puebla", "MX"], ["Tijuana", "MX"], ["León", "MX"],
  ["Mérida", "MX"], ["Cancún", "MX"], ["Guatemala City", "GT"], ["San Salvador", "SV"], ["Tegucigalpa", "HN"],
  ["Managua", "NI"], ["San José", "CR"], ["Panama City", "PA", "Panamá"], ["Havana", "CU"], ["Santo Domingo", "DO"],
  ["San Juan", "PR"], ["Caracas", "VE"], ["Maracaibo", "VE"], ["Bogotá", "CO"], ["Medellín", "CO"], ["Cali", "CO"],
  ["Barranquilla", "CO"], ["Quito", "EC"], ["Guayaquil", "EC"], ["Lima", "PE"], ["Arequipa", "PE"], ["Cusco", "PE"],
  ["La Paz", "BO"], ["Santa Cruz de la Sierra", "BO"], ["Asunción", "PY"], ["Santiago", "CL"], ["Valparaíso", "CL"],
  ["Buenos Aires", "AR"], ["Córdoba", "AR"], ["Rosario", "AR"], ["Mendoza", "AR"], ["Montevideo", "UY"],
  ["São Paulo", "BR"], ["Rio de Janeiro", "BR"], ["Brasília", "BR"], ["Salvador", "BR"], ["Fortaleza", "BR"],
  ["Belo Horizonte", "BR"], ["Manaus", "BR"], ["Curitiba", "BR"], ["Recife", "BR"], ["Porto Alegre", "BR"],
];

export function slugify(s) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// ---------- Coordinates for the cities without them (cached) ----------

const geoUrl = new URL("./cities-geo.json", import.meta.url);
let GEO = {};
try { GEO = JSON.parse(await Deno.readTextFile(geoUrl)); } catch { /* first run */ }
const canFetch = (await Deno.permissions.query({ name: "net", host: "geocoding-api.open-meteo.com" })).state === "granted";
let added = 0;

async function geocode(name, cc, query) {
  const key = `${cc}:${name}`;
  if (GEO[key] || !canFetch) return GEO[key];
  const u = new URL("https://geocoding-api.open-meteo.com/v1/search");
  u.search = new URLSearchParams({ name: query || name, count: 20, language: "en", format: "json" });
  const j = await (await fetch(u)).json();
  const r = (j.results || []).filter((x) => x.country_code === cc && /^PPL/.test(x.feature_code || "") && x.feature_code !== "PPLX")
    .sort((a, b) => (b.population || 0) - (a.population || 0))[0];
  if (!r) throw new Error(`geocoding found no town for ${name} (${cc})`);
  GEO[key] = { lat: +r.latitude.toFixed(4), lon: +r.longitude.toFixed(4), tz: r.timezone, elev: r.elevation > -500 ? Math.round(r.elevation) : 0, found: r.name, pop: r.population || 0 };
  added++;
  await new Promise((res) => setTimeout(res, 120)); // gentle on the free API
  return GEO[key];
}

const list = EUROPE.map(([name, country, lat, lon, tz, elev]) => ({ name, cc: CC[country], region: "europe", lat, lon, tz, elev }));
for (const [name, query] of SPAIN) {
  const g = await geocode(name, "ES", query);
  if (g) list.push({ name, cc: "ES", region: "europe", lat: g.lat, lon: g.lon, tz: g.tz, elev: g.elev });
}
for (const [name, cc, query] of AMERICAS) {
  const g = await geocode(name, cc, query);
  if (g) list.push({ name, cc, region: "americas", lat: g.lat, lon: g.lon, tz: g.tz, elev: g.elev });
}
if (added) await Deno.writeTextFile(geoUrl, JSON.stringify(GEO, null, 1) + "\n");

// Slugs: the English name; a second city with the same name gets its country (cordoba-argentina).
const seen = new Set();
const COUNTRY_EN = new Intl.DisplayNames("en", { type: "region" });
for (const c of list) {
  let slug = slugify(c.name);
  if (seen.has(slug)) slug = `${slug}-${slugify(COUNTRY_EN.of(c.cc))}`;
  seen.add(slug);
  c.slug = slug;
}

export const CITIES = list;
