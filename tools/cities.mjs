// Generates the static city pages in every language — cities/<slug>/ (English) and xx/cities/<slug>/ — the city
// indexes (cities/ and xx/cities/) and the <!-- cities --> block of sitemap.xml, using the site's own sun code.
//   deno run --allow-read --allow-write --allow-net=geocoding-api.open-meteo.com,s3.amazonaws.com tools/cities.mjs [year]
// The year only fixes which calendar is used (summer-time dates); pages never show it.
// Net access is only needed for cities, names or skylines not yet cached (tools/cities-geo.json, city-names.json,
// horizons.json — all committed).

import "../sun.js";
import "../horizon.js";
import { CITIES } from "./cities-data.mjs";
import { cityNames } from "./city-names.mjs";

globalThis.location = { search: "", hash: "" };
globalThis.navigator = { languages: ["en"] };
globalThis.document = { querySelectorAll: () => [], querySelector: () => null, documentElement: { dataset: {} }, head: { append() {} } };
const ROOT = new URL("../", import.meta.url);
await import(new URL("i18n.js", ROOT).href);
await import(new URL("panel.js", ROOT).href);
const I18N = globalThis.I18N;
const LANGS = Object.keys(I18N.LANGS);
for (const l of LANGS) if (l !== "en") await import(new URL(`i18n/${l}.js`, ROOT).href);

const S = globalThis.SunTimes;
const P = globalThis.SolarPanel;
const H = globalThis.Horizon;
const SITE = "https://jgomezsa.github.io/sunpath/";
const V = "15";                      // cache-busting version, same as index.html
const YEAR = +(Deno.args[0] || 2027);
const TL = 3;                        // air clarity, the site's default
const TERRAIN_MIN = 1;               // same rule as the app: skyline ≥ 1° up or ≤ −1° down

// ---------- Texts of these pages ----------

const T = {
  en: {
    title: "Sunrise and sunset in {city}, {country}",
    desc: "Sunrise, sunset, dawn and dusk in {city} through the year: the longest day lasts {long} ({longDate}), the shortest {short} ({shortDate}). Monthly table, sun height and best solar-panel angle.",
    cities: "Cities", h1: "Sunrise and sunset in {city}",
    longest: "Longest day", shortest: "Shortest day", earliestSunrise: "Earliest sunrise", latestSunrise: "Latest sunrise",
    earliestSunset: "Earliest sunset", latestSunset: "Latest sunset", noon: "Sun at noon", noonNote: "height in June / December",
    panel: "Best fixed panel", panelNote: "≈ {kwh} kWh/m² a year, clear sky",
    open: "Open {city} in Sun Path →", openNote: "any day, sun path diagram, analemma, solar energy",
    yearH2: "Daylight through the year", monthH2: "Month by month", col15: "15th of",
    local: "Local time", dst: "<i>italic</i> = summer time",
    rest: "Dawn and dusk are civil twilight (sun 6° below the horizon). Solar figures are clear-sky estimates: clouds, shade and losses lower them.",
    terrainH2: "Mountains and the sun",
    terrainUp: "The skyline around {city} rises up to {h}° ({dir}), so the sun appears later and sets earlier than the standard times: on the shortest day it is above the terrain {a} ({len}), on the longest day {b} ({len2}).",
    terrainDown: "The land around {city} falls away (the skyline drops to {h}°, {dir}), so the sun is seen a little before the standard sunrise and after the standard sunset: on the shortest day {a}, on the longest day {b}.",
    terrainChart: "Skyline seen from {city}, all around (heights exaggerated), with the sun's path on the shortest and longest days",
    terrainNote: "Calculated from elevation data 2 to 40 km away (hills inside the city change from street to street and are left out); buildings and trees are not included.",
    others: "Other cities", allCities: "All cities",
    titleIdx: "Sunrise and sunset by city",
    intro: "Pick a city for its month-by-month times, or {link} for any place on Earth.", linkText: "open Sun Path",
    descIdx: "Sunrise, sunset and day length in {n} cities in Europe and Latin America: longest and shortest day, earliest sunrise and latest sunset, with a page for each city.",
    colsIdx: ["City", "Longest day", "Shortest day", "Earliest sunrise", "Latest sunset"],
    noteIdx: "Local time. Day length is from sunrise to sunset.",
    europe: "Europe", americas: "Latin America",
  },
  es: {
    title: "Amanecer y atardecer en {city}, {country}",
    desc: "Amanecer, atardecer, alba y anochecer en {city} durante todo el año: el día más largo dura {long} ({longDate}) y el más corto {short} ({shortDate}). Tabla mensual, altura del sol y mejor inclinación para placas solares.",
    cities: "Ciudades", h1: "Amanecer y atardecer en {city}",
    longest: "Día más largo", shortest: "Día más corto", earliestSunrise: "Amanecer más temprano", latestSunrise: "Amanecer más tardío",
    earliestSunset: "Atardecer más temprano", latestSunset: "Atardecer más tardío", noon: "Sol a mediodía", noonNote: "altura en junio / diciembre",
    panel: "Mejor placa fija", panelNote: "≈ {kwh} kWh/m² al año, cielo despejado",
    open: "Abrir {city} en Sun Path →", openNote: "cualquier día, trayectoria solar, analema, energía solar",
    yearH2: "Luz del día a lo largo del año", monthH2: "Mes a mes", col15: "Día 15 de",
    local: "Hora local", dst: "<i>cursiva</i> = horario de verano",
    rest: "El alba y el anochecer son el crepúsculo civil (sol 6° bajo el horizonte). Las cifras solares son estimaciones con cielo despejado: las nubes, las sombras y las pérdidas las reducen.",
    terrainH2: "Las montañas y el sol",
    terrainUp: "El horizonte alrededor de {city} se eleva hasta {h}° ({dir}), así que el sol aparece más tarde y se oculta antes que en las horas estándar: el día más corto está sobre el relieve {a} ({len}) y el día más largo {b} ({len2}).",
    terrainDown: "El terreno alrededor de {city} desciende (el horizonte baja hasta {h}°, {dir}), así que el sol se ve un poco antes del amanecer estándar y después del atardecer estándar: el día más corto {a} y el día más largo {b}.",
    terrainChart: "Horizonte visto desde {city} en todas las direcciones (alturas exageradas), con la trayectoria del sol el día más corto y el más largo",
    terrainNote: "Calculado con datos de elevación entre 2 y 40 km de distancia (las colinas dentro de la ciudad cambian de una calle a otra y no se incluyen); tampoco edificios ni árboles.",
    others: "Otras ciudades", allCities: "Todas las ciudades",
    titleIdx: "Amanecer y atardecer por ciudades",
    intro: "Elige una ciudad para ver sus horas mes a mes, o {link} para cualquier lugar del mundo.", linkText: "abre Sun Path",
    descIdx: "Amanecer, atardecer y duración del día en {n} ciudades de Europa y América Latina: día más largo y más corto, amanecer más temprano y atardecer más tardío, con una página para cada ciudad.",
    colsIdx: ["Ciudad", "Día más largo", "Día más corto", "Amanecer más temprano", "Atardecer más tardío"],
    noteIdx: "Hora local. La duración del día va del amanecer al atardecer.",
    europe: "Europa", americas: "América Latina",
  },
  fr: {
    title: "Lever et coucher du soleil à {city}, {country}",
    desc: "Lever et coucher du soleil, aube et crépuscule à {city} tout au long de l'année : le jour le plus long dure {long} ({longDate}), le plus court {short} ({shortDate}). Tableau mensuel, hauteur du soleil et meilleure inclinaison de panneau solaire.",
    cities: "Villes", h1: "Lever et coucher du soleil à {city}",
    longest: "Jour le plus long", shortest: "Jour le plus court", earliestSunrise: "Lever le plus tôt", latestSunrise: "Lever le plus tardif",
    earliestSunset: "Coucher le plus tôt", latestSunset: "Coucher le plus tardif", noon: "Soleil à midi", noonNote: "hauteur en juin / décembre",
    panel: "Meilleur panneau fixe", panelNote: "≈ {kwh} kWh/m² par an, ciel clair",
    open: "Ouvrir {city} dans Sun Path →", openNote: "n'importe quel jour, course du soleil, analemme, énergie solaire",
    yearH2: "La lumière du jour au fil de l'année", monthH2: "Mois par mois", col15: "Le 15",
    local: "Heure locale", dst: "<i>italique</i> = heure d'été",
    rest: "L'aube et le crépuscule correspondent au crépuscule civil (soleil à 6° sous l'horizon). Les valeurs solaires sont des estimations par ciel clair : les nuages, l'ombre et les pertes les réduisent.",
    terrainH2: "Les montagnes et le soleil",
    terrainUp: "L'horizon autour de {city} monte jusqu'à {h}° ({dir}) : le soleil apparaît plus tard et disparaît plus tôt qu'aux heures standard. Le jour le plus court, il est au-dessus du relief {a} ({len}) ; le jour le plus long, {b} ({len2}).",
    terrainDown: "Le terrain autour de {city} descend (l'horizon tombe à {h}°, {dir}) : on voit le soleil un peu avant le lever standard et après le coucher standard. Le jour le plus court {a} ; le jour le plus long {b}.",
    terrainChart: "Horizon vu depuis {city}, tout autour (hauteurs exagérées), avec la course du soleil le jour le plus court et le plus long",
    terrainNote: "Calculé à partir de données d'altitude entre 2 et 40 km (les collines dans la ville changent d'une rue à l'autre et ne sont pas incluses) ; les bâtiments et les arbres non plus.",
    others: "Autres villes", allCities: "Toutes les villes",
    titleIdx: "Lever et coucher du soleil par ville",
    intro: "Choisissez une ville pour ses horaires mois par mois, ou {link} pour n'importe quel lieu.", linkText: "ouvrez Sun Path",
    descIdx: "Lever, coucher du soleil et durée du jour dans {n} villes d'Europe et d'Amérique latine : jour le plus long et le plus court, lever le plus tôt et coucher le plus tardif, avec une page par ville.",
    colsIdx: ["Ville", "Jour le plus long", "Jour le plus court", "Lever le plus tôt", "Coucher le plus tardif"],
    noteIdx: "Heure locale. La durée du jour va du lever au coucher du soleil.",
    europe: "Europe", americas: "Amérique latine",
  },
  pt: {
    title: "Nascer e pôr do sol em {city}, {country}",
    desc: "Nascer e pôr do sol, alvorada e crepúsculo em {city} ao longo do ano: o dia mais longo dura {long} ({longDate}) e o mais curto {short} ({shortDate}). Tabela mensal, altura do Sol e melhor inclinação para painéis solares.",
    cities: "Cidades", h1: "Nascer e pôr do sol em {city}",
    longest: "Dia mais longo", shortest: "Dia mais curto", earliestSunrise: "Nascer do sol mais cedo", latestSunrise: "Nascer do sol mais tardio",
    earliestSunset: "Pôr do sol mais cedo", latestSunset: "Pôr do sol mais tardio", noon: "Sol ao meio-dia", noonNote: "altura em junho / dezembro",
    panel: "Melhor painel fixo", panelNote: "≈ {kwh} kWh/m² por ano, céu limpo",
    open: "Abrir {city} no Sun Path →", openNote: "qualquer dia, trajetória solar, analema, energia solar",
    yearH2: "Luz do dia ao longo do ano", monthH2: "Mês a mês", col15: "Dia 15 de",
    local: "Hora local", dst: "<i>itálico</i> = hora de verão",
    rest: "A alvorada e o crepúsculo correspondem ao crepúsculo civil (Sol 6° abaixo do horizonte). Os valores solares são estimativas com céu limpo: as nuvens, as sombras e as perdas reduzem-nos.",
    terrainH2: "As montanhas e o Sol",
    terrainUp: "O horizonte à volta de {city} sobe até {h}° ({dir}): o Sol aparece mais tarde e desaparece mais cedo do que nas horas padrão. No dia mais curto está acima do relevo {a} ({len}); no dia mais longo, {b} ({len2}).",
    terrainDown: "O terreno à volta de {city} desce (o horizonte baixa até {h}°, {dir}): vê-se o Sol um pouco antes do nascer padrão e depois do pôr padrão. No dia mais curto {a}; no dia mais longo {b}.",
    terrainChart: "Horizonte visto de {city}, em todas as direções (alturas exageradas), com a trajetória do Sol no dia mais curto e no mais longo",
    terrainNote: "Calculado com dados de altitude entre 2 e 40 km de distância (as colinas dentro da cidade mudam de rua para rua e não são incluídas); também não inclui edifícios nem árvores.",
    others: "Outras cidades", allCities: "Todas as cidades",
    titleIdx: "Nascer e pôr do sol por cidade",
    intro: "Escolha uma cidade para ver as horas mês a mês, ou {link} para qualquer lugar do mundo.", linkText: "abra o Sun Path",
    descIdx: "Nascer do sol, pôr do sol e duração do dia em {n} cidades da Europa e da América Latina: dia mais longo e mais curto, nascer do sol mais cedo e pôr do sol mais tardio, com uma página por cidade.",
    colsIdx: ["Cidade", "Dia mais longo", "Dia mais curto", "Nascer do sol mais cedo", "Pôr do sol mais tardio"],
    noteIdx: "Hora local. A duração do dia vai do nascer ao pôr do sol.",
    europe: "Europa", americas: "América Latina",
  },
  de: {
    title: "Sonnenaufgang und Sonnenuntergang in {city}, {country}",
    desc: "Sonnenaufgang, Sonnenuntergang und Dämmerung in {city} im Jahresverlauf: Der längste Tag dauert {long} ({longDate}), der kürzeste {short} ({shortDate}). Monatstabelle, Sonnenhöhe und bester Neigungswinkel für Solarmodule.",
    cities: "Städte", h1: "Sonnenaufgang und Sonnenuntergang in {city}",
    longest: "Längster Tag", shortest: "Kürzester Tag", earliestSunrise: "Frühester Sonnenaufgang", latestSunrise: "Spätester Sonnenaufgang",
    earliestSunset: "Frühester Sonnenuntergang", latestSunset: "Spätester Sonnenuntergang", noon: "Sonne mittags", noonNote: "Höhe im Juni / Dezember",
    panel: "Bestes festes Modul", panelNote: "≈ {kwh} kWh/m² pro Jahr, klarer Himmel",
    open: "{city} in Sun Path öffnen →", openNote: "jeder Tag, Sonnenbahn, Analemma, Solarenergie",
    yearH2: "Tageslicht im Jahresverlauf", monthH2: "Monat für Monat", col15: "Am 15.",
    local: "Ortszeit", dst: "<i>kursiv</i> = Sommerzeit",
    rest: "Morgen- und Abenddämmerung sind die bürgerliche Dämmerung (Sonne 6° unter dem Horizont). Die Solarwerte sind Schätzungen für klaren Himmel: Wolken, Schatten und Verluste verringern sie.",
    terrainH2: "Berge und Sonne",
    terrainUp: "Der Horizont um {city} steigt bis auf {h}° ({dir}): Die Sonne erscheint später und verschwindet früher als zu den Standardzeiten. Am kürzesten Tag steht sie {a} über dem Gelände ({len}), am längsten Tag {b} ({len2}).",
    terrainDown: "Das Gelände um {city} fällt ab (der Horizont sinkt bis auf {h}°, {dir}): Die Sonne ist etwas vor dem Standard-Sonnenaufgang und nach dem Standard-Sonnenuntergang zu sehen. Am kürzesten Tag {a}, am längsten Tag {b}.",
    terrainChart: "Horizont von {city} aus, rundherum (Höhen überhöht), mit der Sonnenbahn am kürzesten und am längsten Tag",
    terrainNote: "Berechnet aus Höhendaten in 2 bis 40 km Entfernung (Hügel innerhalb der Stadt ändern sich von Straße zu Straße und sind nicht enthalten); Gebäude und Bäume ebenfalls nicht.",
    others: "Weitere Städte", allCities: "Alle Städte",
    titleIdx: "Sonnenaufgang und Sonnenuntergang nach Städten",
    intro: "Wählen Sie eine Stadt für ihre Zeiten Monat für Monat, oder {link} für jeden Ort der Welt.", linkText: "öffnen Sie Sun Path",
    descIdx: "Sonnenaufgang, Sonnenuntergang und Tageslänge in {n} Städten in Europa und Lateinamerika: längster und kürzester Tag, frühester Sonnenaufgang und spätester Sonnenuntergang, mit einer Seite pro Stadt.",
    colsIdx: ["Stadt", "Längster Tag", "Kürzester Tag", "Frühester Sonnenaufgang", "Spätester Sonnenuntergang"],
    noteIdx: "Ortszeit. Die Tageslänge reicht vom Sonnenaufgang bis zum Sonnenuntergang.",
    europe: "Europa", americas: "Lateinamerika",
  },
  it: {
    title: "Alba e tramonto a {city}, {country}",
    desc: "Alba, tramonto, aurora e crepuscolo a {city} durante l'anno: il giorno più lungo dura {long} ({longDate}), il più corto {short} ({shortDate}). Tabella mensile, altezza del sole e migliore inclinazione dei pannelli solari.",
    cities: "Città", h1: "Alba e tramonto a {city}",
    longest: "Giorno più lungo", shortest: "Giorno più corto", earliestSunrise: "Alba più presto", latestSunrise: "Alba più tardi",
    earliestSunset: "Tramonto più presto", latestSunset: "Tramonto più tardi", noon: "Sole a mezzogiorno", noonNote: "altezza a giugno / dicembre",
    panel: "Miglior pannello fisso", panelNote: "≈ {kwh} kWh/m² all'anno, cielo sereno",
    open: "Apri {city} in Sun Path →", openNote: "qualsiasi giorno, percorso del sole, analemma, energia solare",
    yearH2: "La luce del giorno durante l'anno", monthH2: "Mese per mese", col15: "Il 15 di",
    local: "Ora locale", dst: "<i>corsivo</i> = ora legale",
    rest: "Aurora e crepuscolo sono il crepuscolo civile (sole 6° sotto l'orizzonte). I valori solari sono stime con cielo sereno: nuvole, ombre e perdite li riducono.",
    terrainH2: "Le montagne e il sole",
    terrainUp: "L'orizzonte intorno a {city} sale fino a {h}° ({dir}): il sole compare più tardi e scompare prima degli orari standard. Nel giorno più corto è sopra il rilievo {a} ({len}), nel giorno più lungo {b} ({len2}).",
    terrainDown: "Il terreno intorno a {city} scende (l'orizzonte arriva a {h}°, {dir}): il sole si vede un po' prima dell'alba standard e dopo il tramonto standard. Nel giorno più corto {a}, nel giorno più lungo {b}.",
    terrainChart: "L'orizzonte visto da {city}, tutto intorno (altezze esagerate), con il percorso del sole nel giorno più corto e in quello più lungo",
    terrainNote: "Calcolato da dati di altitudine tra 2 e 40 km di distanza (le colline dentro la città cambiano da una strada all'altra e non sono incluse); nemmeno edifici e alberi.",
    others: "Altre città", allCities: "Tutte le città",
    titleIdx: "Alba e tramonto per città",
    intro: "Scegli una città per gli orari mese per mese, oppure {link} per qualsiasi luogo del mondo.", linkText: "apri Sun Path",
    descIdx: "Alba, tramonto e durata del giorno in {n} città d'Europa e dell'America Latina: giorno più lungo e più corto, alba più presto e tramonto più tardi, con una pagina per ogni città.",
    colsIdx: ["Città", "Giorno più lungo", "Giorno più corto", "Alba più presto", "Tramonto più tardi"],
    noteIdx: "Ora locale. La durata del giorno va dall'alba al tramonto.",
    europe: "Europa", americas: "America Latina",
  },
  ru: {
    title: "Восход и закат: {city}, {country}",
    desc: "Восход, закат, рассвет и сумерки — {city}, весь год: самый длинный день длится {long} ({longDate}), самый короткий — {short} ({shortDate}). Таблица по месяцам, высота солнца и лучший угол солнечной панели.",
    cities: "Города", h1: "Восход и закат: {city}",
    longest: "Самый длинный день", shortest: "Самый короткий день", earliestSunrise: "Самый ранний восход", latestSunrise: "Самый поздний восход",
    earliestSunset: "Самый ранний закат", latestSunset: "Самый поздний закат", noon: "Солнце в полдень", noonNote: "высота в июне / декабре",
    panel: "Лучшая неподвижная панель", panelNote: "≈ {kwh} кВт·ч/м² в год, ясное небо",
    open: "Открыть в Sun Path: {city} →", openNote: "любой день, путь солнца, аналемма, солнечная энергия",
    yearH2: "Световой день в течение года", monthH2: "По месяцам", col15: "15-е число",
    local: "Местное время", dst: "<i>курсив</i> = летнее время",
    rest: "Рассвет и сумерки — гражданские сумерки (солнце на 6° ниже горизонта). Солнечные значения — оценки для ясного неба: облака, тень и потери их снижают.",
    terrainH2: "Горы и солнце",
    terrainUp: "{city}: горизонт поднимается до {h}° ({dir}), поэтому солнце появляется позже и скрывается раньше стандартного времени. В самый короткий день оно над рельефом {a} ({len}), в самый длинный — {b} ({len2}).",
    terrainDown: "{city}: местность вокруг понижается (горизонт опускается до {h}°, {dir}), поэтому солнце видно немного раньше стандартного восхода и позже стандартного заката. В самый короткий день {a}, в самый длинный — {b}.",
    terrainChart: "{city}: горизонт во все стороны (высоты увеличены) и путь солнца в самый короткий и самый длинный день",
    terrainNote: "Рассчитано по данным о высотах на расстоянии от 2 до 40 км (холмы внутри города меняются от улицы к улице и не учитываются); здания и деревья тоже не учитываются.",
    others: "Другие города", allCities: "Все города",
    titleIdx: "Восход и закат по городам",
    intro: "Выберите город, чтобы увидеть время по месяцам, или {link} для любого места на Земле.", linkText: "откройте Sun Path",
    descIdx: "Восход, закат и продолжительность дня в {n} городах Европы и Латинской Америки: самый длинный и самый короткий день, самый ранний восход и самый поздний закат, со страницей для каждого города.",
    colsIdx: ["Город", "Самый длинный день", "Самый короткий день", "Самый ранний восход", "Самый поздний закат"],
    noteIdx: "Местное время. Продолжительность дня — от восхода до заката.",
    europe: "Европа", americas: "Латинская Америка",
  },
  ja: {
    title: "{city}（{country}）の日の出と日の入り",
    desc: "{city}の一年を通した日の出・日の入り・夜明け・夕暮れ。最も長い昼は{long}（{longDate}）、最も短い昼は{short}（{shortDate}）。月別の表、太陽の高さ、ソーラーパネルの最適な角度。",
    cities: "都市", h1: "{city}の日の出と日の入り",
    longest: "最も長い昼", shortest: "最も短い昼", earliestSunrise: "最も早い日の出", latestSunrise: "最も遅い日の出",
    earliestSunset: "最も早い日の入り", latestSunset: "最も遅い日の入り", noon: "南中時の太陽", noonNote: "6月 / 12月の高さ",
    panel: "最適な固定パネル", panelNote: "晴天時、年間約{kwh} kWh/m²",
    open: "Sun Path で{city}を開く →", openNote: "任意の日、太陽の軌道、アナレンマ、太陽エネルギー",
    yearH2: "一年を通した昼の長さ", monthH2: "月ごと", col15: "各月15日",
    local: "現地時間", dst: "<i>斜体</i> = 夏時間",
    rest: "夜明けと夕暮れは常用薄明（太陽が地平線の下6°）です。太陽エネルギーの値は晴天時の推定値で、雲・日陰・損失により少なくなります。",
    terrainH2: "山と太陽",
    terrainUp: "{city}の周りの地平線は最大{h}°（{dir}）まで高くなるため、太陽は標準の時刻より遅く現れ、早く隠れます。最も短い日には{a}（{len}）、最も長い日には{b}（{len2}）地形の上に太陽があります。",
    terrainDown: "{city}の周りは土地が低くなっている（地平線は{h}°、{dir}まで下がる）ため、標準の日の出より少し早く、日の入りより少し遅くまで太陽が見えます。最も短い日は{a}、最も長い日は{b}。",
    terrainChart: "{city}から見た周囲の地平線（高さを強調）と、昼が最も短い日・長い日の太陽の軌道",
    terrainNote: "2〜40 km離れた範囲の標高データから計算（市内の丘は通りごとに違うため含めていません）。建物や樹木も含みません。",
    others: "その他の都市", allCities: "すべての都市",
    titleIdx: "都市別の日の出と日の入り",
    intro: "都市を選ぶと月ごとの時刻が見られます。世界のどこでも調べるには{link}。", linkText: "Sun Path を開いてください",
    descIdx: "ヨーロッパと中南米の{n}都市の日の出・日の入り・昼の長さ：最も長い昼と短い昼、最も早い日の出と最も遅い日の入り、都市ごとのページ付き。",
    colsIdx: ["都市", "最も長い昼", "最も短い昼", "最も早い日の出", "最も遅い日の入り"],
    noteIdx: "現地時間。昼の長さは日の出から日の入りまで。",
    europe: "ヨーロッパ", americas: "中南米",
  },
};

// ---------- Helpers ----------

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
const pad = (n) => String(n).padStart(2, "0");
const clock = (e) => `${pad(e.hh)}:${pad(e.mm)}${e.dayOffset > 0 ? "*" : e.dayOffset < 0 ? "†" : ""}`;
const minutesOf = (e) => e.hh * 60 + e.mm + 1440 * e.dayOffset;
const len = (min) => fill(I18N.t("hoursMinutes"), { h: Math.floor(min / 60), m: pad(min % 60) });
const dmLong = (d) => new Intl.DateTimeFormat(I18N.locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(d.y, d.m - 1, d.d)));
const latLon = (c) => `${I18N.nf(Math.abs(c.lat), 2)}° ${I18N.cardinal(c.lat >= 0 ? 0 : 2)}, ${I18N.nf(Math.abs(c.lon), 2)}° ${I18N.cardinal(c.lon >= 0 ? 1 : 3)}`;
const country = (cc) => new Intl.DisplayNames(I18N.locale, { type: "region" }).of(cc);
const base = (l) => (l === "en" ? "" : `${l}/`);
const pageUrl = (l, slug) => `${SITE}${base(l)}cities/${slug ? slug + "/" : ""}`;

// ---------- Skylines (cached) ----------

const hzUrl = new URL("tools/horizons.json", ROOT);
let HZ = {};
try { HZ = JSON.parse(await Deno.readTextFile(hzUrl)); } catch { /* first run */ }
const canTiles = (await Deno.permissions.query({ name: "net", host: "s3.amazonaws.com" })).state === "granted";
let hzNew = 0;
async function skyline(c) {
  if (!HZ[c.slug] && canTiles) {
    const hz = await H.compute(c.lat, c.lon, { start: 2000 }); // the city's setting, not one street
    HZ[c.slug] = { h: Array.from(hz.h, (v) => Math.round(v * 10) / 10), svf: +hz.svf.toFixed(4) };
    hzNew++;
  }
  const s = HZ[c.slug];
  if (!s) return null;
  const h = Float32Array.from(s.h);
  let max = -90, maxAz = 0, min = 90, minAz = 0;
  h.forEach((v, az) => { if (v > max) { max = v; maxAz = az; } if (v < min) { min = v; minAz = az; } });
  return { h, svf: s.svf, max, maxAz, min, minAz, key: `city:${c.slug}` };
}

// ---------- Calculations ----------

function compute(c, hz) {
  S.setHorizon(null);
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
  const r = {
    days, longest, shortest,
    earlyRise: by((x) => minutesOf(x.sunrise), min), lateRise: by((x) => minutesOf(x.sunrise), max),
    earlySet: by((x) => minutesOf(x.sunset), min), lateSet: by((x) => minutesOf(x.sunset), max),
    monthly: Array.from({ length: 12 }, (_, i) => S.dayInfo({ y: YEAR, m: i + 1, d: 15 }, c.lat, c.lon, c.tz)),
  };
  const noonAlt = (m, d) => S.sunPosition(S.dayInfo({ y: YEAR, m, d }, c.lat, c.lon, c.tz).noon.ms, c.lat, c.lon).alt;
  r.noonJune = noonAlt(6, 21);
  r.noonDec = noonAlt(12, 21);

  // Terrain (when it matters): sun over the skyline, and solar figures with it, like the app.
  r.terrain = hz && (hz.max >= TERRAIN_MIN || hz.min <= -TERRAIN_MIN) ? hz : null;
  if (r.terrain) {
    S.setHorizon(r.terrain);
    r.terrainShort = S.terrainDay(shortest.date, c.lat, c.lon, c.tz);
    r.terrainLong = S.terrainDay(longest.date, c.lat, c.lon, c.tz);
    r.terrainMonthly = r.monthly.map((d) => S.terrainDay(d.date, c.lat, c.lon, c.tz));
  }
  // Clear-sky energy: flat ground, and a fixed panel at the best angle for the whole year.
  const best = P.best({ year: YEAR, lat: c.lat, lon: c.lon, tz: c.tz, elev: c.elev, tl: TL, win: [0, 24] }, "year");
  let flat = 0, panel = 0;
  const step = 20 * 60000;
  for (let t = Date.UTC(YEAR, 0, 1) - 12 * 3600000 + step / 2; t < Date.UTC(YEAR + 1, 0, 1) + 12 * 3600000; t += step) {
    if (S.localParts(t, c.tz).y !== YEAR) continue;
    const k = S.clearSky(t, c.lat, c.lon, c.elev, TL);
    flat += k.ghi; panel += P.onPanel(k, best.tilt, best.az);
  }
  S.setHorizon(null);
  const kwh = (w) => (w * 20) / 60 / 1000;
  r.solar = { flat: kwh(flat), panel: kwh(panel), tilt: best.tilt, az: best.az };
  return r;
}

// ---------- Charts (static SVG) ----------

function yearChart(r) {
  const W = 800, HH = 300, L = 34, R = 8, TOP = 8, B = 24, PW = W - L - R, PH = HH - TOP - B;
  const n = r.days.length;
  const x = (i) => L + (i / n) * PW;
  const y = (min) => TOP + PH - (Math.min(Math.max(min, 0), 1440) / 1440) * PH;
  const val = (e, fallback) => (e.always ? fallback : minutesOf(e));
  const curve = (f) => r.days.map((d, i) => [x(i + 0.5), y(f(d))]);
  const band = (top, bottom) => [...curve(top), ...curve(bottom).reverse()].map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
  const dawn = (d) => val(d.dawn, 0), rise = (d) => minutesOf(d.sunrise), set = (d) => minutesOf(d.sunset), dusk = (d) => val(d.dusk, 1440);
  let grid = "", ticks = "";
  for (let h = 0; h <= 24; h += 3) {
    grid += `<line x1="${L}" x2="${W - R}" y1="${y(h * 60)}" y2="${y(h * 60)}"/>`;
    ticks += `<text x="${L - 5}" y="${y(h * 60) + 4}" text-anchor="end">${pad(h)}</text>`;
  }
  const months = I18N.months();
  let start = 0;
  for (let i = 0; i < 12; i++) {
    const nd = new Date(Date.UTC(YEAR, i + 1, 0)).getUTCDate();
    if (i) grid += `<line class="m" x1="${x(start)}" x2="${x(start)}" y1="${TOP}" y2="${TOP + PH}"/>`;
    ticks += `<text x="${x(start + nd / 2)}" y="${HH - 7}" text-anchor="middle">${esc(months[i])}</text>`;
    start += nd;
  }
  return `<svg class="city-chart" viewBox="0 0 ${W} ${HH}" role="img" aria-label="${esc(I18N.t("yearGraphAria"))}">
      <rect class="b-night" x="${L}" y="${TOP}" width="${PW}" height="${PH}"/>
      <polygon class="b-dawn" points="${band(rise, dawn)}"/>
      <polygon class="b-dusk" points="${band(dusk, set)}"/>
      <polygon class="b-sun" points="${band(set, rise)}"/>
      <g class="grid">${grid}</g>
      <g class="tick">${ticks}</g>
    </svg>`;
}

/** Panorama: skyline height by direction (exaggerated), with the sun's path on the two extreme days. */
function skylineChart(c, r) {
  const hz = r.terrain;
  const W = 800, HH = 220, L = 36, R = 8, TOP = 10, B = 26, PW = W - L - R, PH = HH - TOP - B;
  const hi = Math.max(6, Math.ceil((hz.max + 3) / 5) * 5), lo = Math.min(-2, Math.floor((hz.min - 1) / 2) * 2);
  const x = (az) => L + (az / 360) * PW;
  const y = (a) => TOP + PH - ((Math.min(hi, Math.max(lo, a)) - lo) / (hi - lo)) * PH;
  let out = `<svg class="city-chart skyline-chart" viewBox="0 0 ${W} ${HH}" role="img" aria-label="${esc(fill(T[I18N.lang].terrainChart, { city: c.local }))}">`;
  out += `<rect x="${L}" y="${TOP}" width="${PW}" height="${PH}" class="sk-sky"/>`;
  const step = hi - lo > 30 ? 10 : 5;
  for (let a = Math.ceil(lo / step) * step; a <= hi; a += step) {
    out += `<line x1="${L}" x2="${W - R}" y1="${y(a).toFixed(1)}" y2="${y(a).toFixed(1)}" class="${a === 0 ? "sk-zero" : "sk-grid"}"/>`;
    out += `<text x="${L - 5}" y="${(y(a) + 4).toFixed(1)}" text-anchor="end" class="sc-tick">${a}°</text>`;
  }
  // Sun paths (only the part low enough to show), drawn before the ground so the hidden part is covered.
  for (const day of [r.shortest, r.longest]) {
    const cls = day.date.m === 6 ? "sk-sun-jun" : "sk-sun-dec"; // the app's solstice colours
    const pts = [];
    let seg = [];
    for (let t = day.sunrise.ms - 2 * 3600000; t < day.sunset.ms + 2 * 3600000; t += 5 * 60000) {
      const p = S.sunPosition(t, c.lat, c.lon);
      if (p.alt >= lo - 1 && p.alt <= hi + 1 && (!seg.length || Math.abs(seg[seg.length - 1][2] - p.az) < 30)) seg.push([x(p.az), y(p.alt), p.az]);
      else { if (seg.length > 1) pts.push(seg); seg = []; }
    }
    if (seg.length > 1) pts.push(seg);
    for (const s of pts) out += `<polyline points="${s.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(" ")}" class="sk-sun ${cls}"/>`;
  }
  const ground = Array.from({ length: 361 }, (_, az) => `${x(az).toFixed(1)},${y(hz.h[az % 360]).toFixed(1)}`);
  out += `<polygon points="${x(0)},${TOP + PH} ${ground.join(" ")} ${x(360)},${TOP + PH}" class="sk-ground"/>`;
  for (let az = 0; az <= 360; az += 45) {
    const label = az % 90 === 0 ? I18N.cardinal((az / 90) % 4) : `${az}°`;
    out += `<text x="${x(az).toFixed(1)}" y="${HH - 8}" text-anchor="middle" class="sc-tick">${esc(label)}</text>`;
  }
  return out + "</svg>";
}

// ---------- HTML ----------

function head(lang, { title, description, url, alternates, extra = "", up }) {
  return `<!DOCTYPE html>
<!-- Generated by tools/cities.mjs — do not edit by hand. -->
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${url}">
${alternates}
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Sun Path">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${SITE}icons/og-image.png">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="${up}icons/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="${up}icons/icon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="${up}icons/icon-180.png">
  <meta name="theme-color" content="#1f2a44">
  <link rel="stylesheet" href="${up}styles.css?v=${V}">${extra}
</head>`;
}

const alternatesFor = (slug) => LANGS.map((l) => `  <link rel="alternate" hreflang="${l}" href="${pageUrl(l, slug)}">`).join("\n") +
  `\n  <link rel="alternate" hreflang="x-default" href="${pageUrl("en", slug)}">`;

function topBar(lang, up, here) {
  const app = lang === "en" ? `${up}?lang=en` : `${up}${lang}/`;
  const links = LANGS.map((l) => `<a href="${up}${base(l)}${here}" hreflang="${l}"${l === lang ? ' aria-current="page"' : ""}>${I18N.LANGS[l].name}</a>`).join("\n      ");
  return `<header class="top">
    <p class="site-name"><a href="${app}" class="home"><img class="logo" src="${up}icons/favicon.svg" alt="" width="30" height="30"> Sun Path</a></p>
    <nav class="lang-links" aria-label="${esc(I18N.t("language"))}">
      ${links}
    </nav>
  </header>`;
}

function foot(lang, up) {
  return `<footer class="foot">
    <p>
      <a href="${up}${base(lang)}cities/">${esc(T[lang].allCities)}</a> ·
      <a href="${up}${base(lang)}shortest-day/">${esc(I18N.t("shortestDayLink"))}</a> ·
      <a href="${up}${lang === "en" ? "legal.html" : `legal.${lang}.html`}">${I18N.t("legalLink")}</a> ·
      <a href="https://github.com/jgomezsa/sunpath">${esc(I18N.t("sourceCode"))}</a> ·
      ${esc(I18N.t("copyright"))}
    </p>
  </footer>
  <script src="${up}visit.js?v=${V}" data-count defer></script>
</body>
</html>
`;
}

function appLink(c, lang, up) {
  const q = new URLSearchParams({ lat: c.lat, lon: c.lon, tz: c.tz, name: c.local, region: country(c.cc), elev: c.elev });
  if (lang === "en") q.set("lang", "en");
  return `${up}${base(lang)}?${q.toString().replace(/&/g, "&amp;")}`;
}

function cityPage(c, r, lang, all) {
  const t = T[lang];
  const up = lang === "en" ? "../../" : "../../../";
  const city = c.local, ctry = country(c.cc);
  const span = (td) => (td.periods.length ? `${clock(td.first.from)}–${clock(td.last.to)}` : I18N.t("terrainHiddenAllDay"));
  const anyDst = r.monthly.some((d) => d.sunrise.dst);
  const cell = (e, cls) => `<td class="${cls}${e.dst ? " dst" : ""}">${clock(e)}</td>`;
  const months = I18N.months();
  const rows = r.monthly.map((d, i) => `<tr><th>${esc(months[i])}</th>${cell(d.dawn, "c-dawn")}${cell(d.sunrise, "c-sun")}${cell(d.sunset, "c-sun")}${cell(d.dusk, "c-dusk")}<td>${len(d.daylight.minutes)}</td>${r.terrain ? `<td class="c-terrain">${span(r.terrainMonthly[i])}</td>` : ""}</tr>`).join("\n            ");
  const fact = (label, value, note) => `<div><span>${esc(label)}</span><b>${esc(value)}</b><small>${esc(note)}</small></div>`;
  const description = fill(t.desc, { city, long: len(r.longest.daylight.minutes), longDate: dmLong(r.longest.date), short: len(r.shortest.daylight.minutes), shortDate: dmLong(r.shortest.date) });
  // Other cities: the same country first, then the nearest others, up to 12.
  const dist = (o) => Math.hypot(o.lat - c.lat, (o.lon - c.lon) * Math.cos(c.lat * Math.PI / 180));
  const others = all.filter((o) => o !== c).sort((a, b) => (a.cc === c.cc ? 0 : 1) - (b.cc === c.cc ? 0 : 1) || dist(a) - dist(b)).slice(0, 12)
    .sort((a, b) => a.local.localeCompare(b.local, I18N.locale))
    .map((o) => `<a href="../${o.slug}/">${esc(o.local)}</a>`).join(" · ");
  const ld = { "@context": "https://schema.org", "@type": "WebPage", name: fill(t.title, { city, country: ctry }), url: pageUrl(lang, c.slug), inLanguage: lang,
    about: { "@type": "City", name: city, containedInPlace: { "@type": "Country", name: ctry },
      geo: { "@type": "GeoCoordinates", latitude: c.lat, longitude: c.lon, elevation: c.elev } },
    isPartOf: { "@type": "WebSite", name: "Sun Path", url: SITE } };
  let terrain = "";
  if (r.terrain) {
    const hz = r.terrain, upSky = hz.max >= TERRAIN_MIN;
    const text = upSky
      ? fill(t.terrainUp, { city, h: I18N.nf(hz.max), dir: I18N.compass(hz.maxAz), a: span(r.terrainShort), len: len(r.terrainShort.minutes), b: span(r.terrainLong), len2: len(r.terrainLong.minutes) })
      : fill(t.terrainDown, { city, h: I18N.nf(hz.min, 1), dir: I18N.compass(hz.minAz), a: span(r.terrainShort), b: span(r.terrainLong) });
    terrain = `
    <h2>${esc(t.terrainH2)}</h2>
    <p>${esc(text)}</p>
    <figure>
      ${skylineChart(c, r)}
      <ul class="legend"><li><i class="sw-line sk-jun"></i>${esc(I18N.t("juneSolstice"))}</li><li><i class="sw-line sk-dec"></i>${esc(I18N.t("decemberSolstice"))}</li><li><span class="sw sk-ground-sw"></span>${esc(I18N.t("terrain"))}</li></ul>
      <figcaption class="note">${esc(fill(t.terrainChart, { city }))}. ${esc(t.terrainNote)}</figcaption>
    </figure>
`;
  }
  return `${head(lang, { title: `${fill(t.title, { city, country: ctry })} — Sun Path`, description, url: pageUrl(lang, c.slug), alternates: alternatesFor(c.slug), up,
    extra: `\n  <script type="application/ld+json">${JSON.stringify(ld)}</script>` })}
<body>
  ${topBar(lang, up, `cities/${c.slug}/`)}

  <main class="legal city">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="${lang === "en" ? `${up}?lang=en` : `${up}${lang}/`}">Sun Path</a> › <a href="../">${esc(t.cities)}</a> › ${esc(city)}</nav>
    <h1>${esc(fill(t.h1, { city }))}</h1>
    <p class="place-line">${esc(ctry)} · ${latLon(c)} · ${c.elev} m · ${esc(c.tz.replace(/_/g, " "))}</p>

    <div class="facts">
      ${fact(t.longest, len(r.longest.daylight.minutes), `${dmLong(r.longest.date)} · ${clock(r.longest.sunrise)}–${clock(r.longest.sunset)}`)}
      ${fact(t.shortest, len(r.shortest.daylight.minutes), `${dmLong(r.shortest.date)} · ${clock(r.shortest.sunrise)}–${clock(r.shortest.sunset)}`)}
      ${fact(t.earliestSunrise, clock(r.earlyRise.sunrise), dmLong(r.earlyRise.date))}
      ${fact(t.latestSunrise, clock(r.lateRise.sunrise), dmLong(r.lateRise.date))}
      ${fact(t.earliestSunset, clock(r.earlySet.sunset), dmLong(r.earlySet.date))}
      ${fact(t.latestSunset, clock(r.lateSet.sunset), dmLong(r.lateSet.date))}
      ${fact(t.noon, `${I18N.nf(r.noonJune)}° / ${I18N.nf(r.noonDec)}°`, t.noonNote)}
      ${fact(t.panel, `${r.solar.tilt}° ${I18N.compass(r.solar.az)}`, fill(t.panelNote, { kwh: I18N.nf(r.solar.panel) }))}
    </div>

    <p class="cta"><a class="btn-cta" href="${appLink(c, lang, up)}">${esc(fill(t.open, { city }))}</a>
      <span>${esc(t.openNote)}</span></p>

    <h2>${esc(t.yearH2)}</h2>
    ${yearChart(r)}
    <ul class="legend">
      <li><span class="sw b-sun"></span>${esc(I18N.t("daylight"))}</li><li><span class="sw b-dawn"></span>${esc(I18N.t("dawn"))}</li>
      <li><span class="sw b-dusk"></span>${esc(I18N.t("dusk"))}</li><li><span class="sw b-night"></span>${esc(I18N.t("night"))}</li>
    </ul>
${terrain}
    <h2>${esc(t.monthH2)}</h2>
    <div class="table-wrap">
      <table>
        <thead><tr><th>${esc(t.col15)}</th><th>${esc(I18N.t("dawn"))}</th><th>${esc(I18N.t("sunrise"))}</th><th>${esc(I18N.t("sunset"))}</th><th>${esc(I18N.t("dusk"))}</th><th>${esc(I18N.t("daylight"))}</th>${r.terrain ? `<th>${esc(I18N.t("terrainOver"))}</th>` : ""}</tr></thead>
        <tbody>
            ${rows}
        </tbody>
      </table>
    </div>
    <p class="note">${esc(t.local)}${anyDst ? `; ${t.dst}` : ""}. ${esc(t.rest)}</p>

    <h2>${esc(t.others)}</h2>
    <p class="others">${others} · <a href="../">${esc(t.allCities)} →</a></p>
  </main>

  ${foot(lang, up)}`;
}

function indexPage(list, lang) {
  const t = T[lang];
  const up = lang === "en" ? "../" : "../../";
  const app = lang === "en" ? `${up}?lang=en` : `${up}${lang}/`;
  let body = "";
  for (const region of ["europe", "americas"]) {
    const inRegion = list.filter(({ c }) => c.region === region);
    const byCountry = {};
    for (const it of inRegion) (byCountry[country(it.c.cc)] ||= []).push(it);
    body += `\n    <h2>${esc(t[region])}</h2>\n    <div class="table-wrap">\n      <table class="cities-table">\n        <thead><tr>${t.colsIdx.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>\n        <tbody>`;
    for (const ctry of Object.keys(byCountry).sort((a, b) => a.localeCompare(b, I18N.locale))) {
      body += `\n          <tr class="group"><th colspan="5">${esc(ctry)}</th></tr>`;
      for (const { c, r } of byCountry[ctry].sort((a, b) => a.c.local.localeCompare(b.c.local, I18N.locale))) {
        body += `\n          <tr><th><a href="${c.slug}/">${esc(c.local)}</a></th><td>${len(r.longest.daylight.minutes)}</td><td>${len(r.shortest.daylight.minutes)}</td><td>${clock(r.earlyRise.sunrise)}</td><td>${clock(r.lateSet.sunset)}</td></tr>`;
      }
    }
    body += `\n        </tbody>\n      </table>\n    </div>`;
  }
  const title = t.titleIdx;
  const description = fill(t.descIdx, { n: list.length });
  return `${head(lang, { title: `${title} — Sun Path`, description, url: pageUrl(lang), alternates: alternatesFor(""), up })}
<body>
  ${topBar(lang, up, "cities/")}

  <main class="legal city">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="${app}">Sun Path</a> › ${esc(t.cities)}</nav>
    <h1>${esc(title)}</h1>
    <p class="place-line">${fill(esc(t.intro), { link: `<a href="${app}">${esc(t.linkText)}</a>` })}</p>${body}
    <p class="note">${esc(t.noteIdx)}</p>
  </main>

  ${foot(lang, up)}`;
}

// ---------- Write ----------

const nameOf = await cityNames(CITIES, LANGS);
const results = [];
for (const c of CITIES) {
  const hz = await skyline(c);
  results.push({ c, r: compute(c, hz) });
}
if (hzNew) await Deno.writeTextFile(hzUrl, JSON.stringify(HZ) + "\n");

for (const lang of LANGS) {
  await I18N.set(lang);
  for (const { c } of results) c.local = nameOf(c, lang);
  for (const { c, r } of results) {
    const dir = new URL(`${base(lang)}cities/${c.slug}/`, ROOT);
    await Deno.mkdir(dir, { recursive: true });
    await Deno.writeTextFile(new URL("index.html", dir), cityPage(c, r, lang, CITIES));
  }
  await Deno.writeTextFile(new URL(`${base(lang)}cities/index.html`, ROOT), indexPage(results, lang));
}

// Sitemap: every index and city page in every language (the pages themselves carry the hreflang links).
const smUrl = new URL("sitemap.xml", ROOT);
let sm = (await Deno.readTextFile(smUrl)).replace(/\r\n/g, "\n");
const urls = LANGS.flatMap((l) => [pageUrl(l), ...CITIES.map((c) => pageUrl(l, c.slug))]);
const block = "  <!-- cities: generated by tools/cities.mjs -->\n" + urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n") + "\n  <!-- /cities -->\n";
const marked = /  <!-- cities:[\s\S]*?<!-- \/cities -->\n/;
sm = marked.test(sm) ? sm.replace(marked, block) : sm.replace("</urlset>", block + "</urlset>");
await Deno.writeTextFile(smUrl, sm);

const withTerrain = results.filter(({ r }) => r.terrain);
console.log(`${CITIES.length} cities × ${LANGS.length} languages (${YEAR}); ${hzNew} skylines computed; terrain shown for ${withTerrain.length}:`);
console.log(withTerrain.map(({ c, r }) => `${c.name} ${r.terrain.max.toFixed(1)}°/${r.terrain.min.toFixed(1)}°`).join(", "));
