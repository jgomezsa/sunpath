// Seasonal page "Shortest day of the year" in every language: shortest-day/ (English) and xx/shortest-day/.
// December solstice moment, why the earliest sunset comes before it and the latest sunrise after it
// (chart for one city per language), and a table for the European cities. Also the <!-- seasonal --> sitemap block.
//   deno run --allow-read --allow-write --allow-net=geocoding-api.open-meteo.com tools/seasonal.mjs [year]
// year = the December of the season (default: this year). Re-run every autumn. City names in each language:
// tools/city-names.mjs (cached in tools/city-names.json). Cities north of the equator: shortest day, grouped by
// region and country; south of it: the longest day, in a second table.

import "../sun.js";
import { CITIES } from "./cities-data.mjs";
import { cityNames } from "./city-names.mjs";

const ROOT = new URL("../", import.meta.url);
const SITE = "https://jgomezsa.github.io/sunpath/";
const V = "15";                                   // cache-busting version, same as index.html
const YEAR = +(Deno.args[0] || new Date().getUTCFullYear());
const SLUG = "shortest-day";
const S = globalThis.SunTimes;

// Dictionaries and date formats through I18N itself (stubs for the browser objects it touches).
globalThis.location = { search: "", hash: "" };
globalThis.navigator = { languages: ["en"] };
globalThis.document = { querySelectorAll: () => [], querySelector: () => null, documentElement: { dataset: {} }, head: { append() {} } };
await import(new URL("i18n.js", ROOT).href);
const I18N = globalThis.I18N;
const LANGS = Object.keys(I18N.LANGS);
for (const l of LANGS) if (l !== "en") await import(new URL(`i18n/${l}.js`, ROOT).href);

// ---------- Texts (this page only) ----------

const T = {
  en: {
    title: "Shortest day of the year {year}: winter solstice, earliest sunset and latest sunrise",
    h1: "The shortest day of the year",
    lead: "In the Northern Hemisphere the shortest day of {year} is around {date}, the December solstice: the sun reaches its lowest point in the sky at about {time} UTC. South of the equator it is the longest day of the year.",
    why: "Why the earliest sunset comes before the solstice",
    whyText: "Days are shortest at the solstice, but sunsets are earliest about two weeks before it and sunrises are latest about two weeks after it. The reason is that solar noon — the moment the sun is highest — gets about 30 seconds later every day in December, because of the tilt of the Earth's axis and its elliptical orbit. So sunsets start getting later before the solstice, while sunrises keep getting later until early January.",
    caption: "Sunrise and sunset in {city}, 15 November to 31 January",
    sunrise: "Sunrise", sunset: "Sunset", shortest: "Shortest day", earliestSunset: "Earliest sunset", latestSunrise: "Latest sunrise",
    longer: "When do the days start getting longer?",
    longerText: "The day after the solstice, but slowly: only a few seconds a day at first. By 31 January, days in {city} are {gain} longer than on the shortest day. The evenings show it first, because sunsets have been getting later since mid-December.",
    table: "The shortest day by city",
    south: "South of the equator: the longest day",
    southCols: ["City", "Longest day", "Earliest sunrise", "Latest sunset", "Shorter by 31 Jan"],
    europe: "Europe", americas: "Latin America",
    cols: ["City", "Shortest day", "Earliest sunset", "Latest sunrise", "Longer by 31 Jan"],
    note: "Local time, calculated for a flat horizon: mountains can hide the sun earlier.",
    cta: "See the sun times for your own place →",
    desc: "When is the shortest day of the year {year}? The December solstice is on {date}. Why the earliest sunset comes before it and the latest sunrise after it, with times for {n} cities in Europe and Latin America.",
    crumb: "Shortest day of the year",
  },
  es: {
    title: "El día más corto del año {year}: solsticio de invierno, el atardecer más temprano y el amanecer más tardío",
    h1: "El día más corto del año",
    lead: "En el hemisferio norte, el día más corto de {year} es alrededor del {date}, el solsticio de diciembre: el sol alcanza su punto más bajo en el cielo hacia las {time} UTC. Al sur del ecuador es el día más largo del año.",
    why: "Por qué el atardecer más temprano llega antes del solsticio",
    whyText: "Los días son más cortos en el solsticio, pero los atardeceres más tempranos llegan unas dos semanas antes y los amaneceres más tardíos, unas dos semanas después. La razón es que el mediodía solar —el momento en que el sol está más alto— se retrasa unos 30 segundos cada día en diciembre, por la inclinación del eje de la Tierra y su órbita elíptica. Por eso los atardeceres empiezan a retrasarse antes del solsticio, mientras que los amaneceres siguen retrasándose hasta principios de enero.",
    caption: "Amanecer y atardecer en {city}, del 15 de noviembre al 31 de enero",
    sunrise: "Amanecer", sunset: "Atardecer", shortest: "Día más corto", earliestSunset: "Atardecer más temprano", latestSunrise: "Amanecer más tardío",
    longer: "¿Cuándo empiezan a alargarse los días?",
    longerText: "Al día siguiente del solsticio, pero despacio: al principio, solo unos segundos al día. El 31 de enero, los días en {city} son {gain} más largos que el día más corto. Por la tarde se nota antes, porque los atardeceres se retrasan desde mediados de diciembre.",
    table: "El día más corto por ciudades",
    south: "Al sur del ecuador: el día más largo",
    southCols: ["Ciudad", "Día más largo", "Amanecer más temprano", "Atardecer más tardío", "Más corto el 31 de enero"],
    europe: "Europa", americas: "América Latina",
    cols: ["Ciudad", "Día más corto", "Atardecer más temprano", "Amanecer más tardío", "Más largo el 31 de enero"],
    note: "Hora local, calculada para un horizonte plano: las montañas pueden ocultar el sol antes.",
    cta: "Consulta las horas del sol en tu lugar →",
    desc: "¿Cuándo es el día más corto del año {year}? El solsticio de diciembre es el {date}. Por qué el atardecer más temprano llega antes y el amanecer más tardío después, con horarios de {n} ciudades de Europa y América Latina.",
    crumb: "El día más corto del año",
  },
  fr: {
    title: "Le jour le plus court de l'année {year} : solstice d'hiver, coucher de soleil le plus tôt et lever le plus tardif",
    h1: "Le jour le plus court de l'année",
    lead: "Dans l'hémisphère nord, le jour le plus court de {year} tombe autour du {date}, au solstice de décembre : le soleil atteint son point le plus bas dans le ciel vers {time} UTC. Au sud de l'équateur, c'est le jour le plus long de l'année.",
    why: "Pourquoi le coucher de soleil le plus tôt arrive avant le solstice",
    whyText: "Les jours sont les plus courts au solstice, mais les couchers de soleil les plus précoces ont lieu environ deux semaines avant, et les levers les plus tardifs environ deux semaines après. En décembre, le midi solaire — le moment où le soleil est au plus haut — recule d'environ 30 secondes chaque jour, à cause de l'inclinaison de l'axe de la Terre et de son orbite elliptique. Les couchers commencent donc à reculer avant le solstice, tandis que les levers continuent de reculer jusqu'au début de janvier.",
    caption: "Lever et coucher du soleil à {city}, du 15 novembre au 31 janvier",
    sunrise: "Lever du soleil", sunset: "Coucher du soleil", shortest: "Jour le plus court", earliestSunset: "Coucher le plus tôt", latestSunrise: "Lever le plus tardif",
    longer: "Quand les jours commencent-ils à rallonger ?",
    longerText: "Dès le lendemain du solstice, mais lentement : quelques secondes par jour au début. Le 31 janvier, les jours à {city} sont plus longs de {gain} que le jour le plus court. Le soir, on le remarque plus tôt, car les couchers de soleil reculent depuis la mi-décembre.",
    table: "Le jour le plus court par ville",
    south: "Au sud de l'équateur : le jour le plus long",
    southCols: ["Ville", "Jour le plus long", "Lever le plus tôt", "Coucher le plus tardif", "Perdu au 31 janvier"],
    europe: "Europe", americas: "Amérique latine",
    cols: ["Ville", "Jour le plus court", "Coucher le plus tôt", "Lever le plus tardif", "Gagné au 31 janvier"],
    note: "Heure locale, calculée pour un horizon plat : les montagnes peuvent cacher le soleil plus tôt.",
    cta: "Voir les heures du soleil pour votre lieu →",
    desc: "Quand est le jour le plus court de l'année {year} ? Le solstice de décembre a lieu le {date}. Pourquoi le coucher de soleil le plus tôt arrive avant et le lever le plus tardif après, avec les horaires de {n} villes d'Europe et d'Amérique latine.",
    crumb: "Le jour le plus court de l'année",
  },
  pt: {
    title: "O dia mais curto do ano {year}: solstício de inverno, o pôr do sol mais cedo e o nascer do sol mais tardio",
    h1: "O dia mais curto do ano",
    lead: "No hemisfério norte, o dia mais curto de {year} é por volta de {date}, o solstício de dezembro: o Sol atinge o ponto mais baixo no céu por volta das {time} UTC. A sul do equador, é o dia mais longo do ano.",
    why: "Porque é que o pôr do sol mais cedo acontece antes do solstício",
    whyText: "Os dias são mais curtos no solstício, mas o pôr do sol mais cedo acontece cerca de duas semanas antes e o nascer do sol mais tardio cerca de duas semanas depois. A razão é que o meio-dia solar — o momento em que o Sol está mais alto — atrasa-se cerca de 30 segundos por dia em dezembro, devido à inclinação do eixo da Terra e à sua órbita elíptica. Por isso, o pôr do sol começa a atrasar-se antes do solstício, enquanto o nascer do sol continua a atrasar-se até ao início de janeiro.",
    caption: "Nascer e pôr do sol em {city}, de 15 de novembro a 31 de janeiro",
    sunrise: "Nascer do sol", sunset: "Pôr do sol", shortest: "Dia mais curto", earliestSunset: "Pôr do sol mais cedo", latestSunrise: "Nascer do sol mais tardio",
    longer: "Quando é que os dias começam a crescer?",
    longerText: "No dia seguinte ao solstício, mas devagar: ao início, só alguns segundos por dia. A 31 de janeiro, os dias em {city} são {gain} mais longos do que o dia mais curto. Ao fim da tarde nota-se mais cedo, porque o pôr do sol se atrasa desde meados de dezembro.",
    table: "O dia mais curto por cidade",
    south: "A sul do equador: o dia mais longo",
    southCols: ["Cidade", "Dia mais longo", "Nascer do sol mais cedo", "Pôr do sol mais tardio", "A menos a 31 de janeiro"],
    europe: "Europa", americas: "América Latina",
    cols: ["Cidade", "Dia mais curto", "Pôr do sol mais cedo", "Nascer do sol mais tardio", "A mais a 31 de janeiro"],
    note: "Hora local, calculada para um horizonte plano: as montanhas podem esconder o Sol mais cedo.",
    cta: "Veja as horas do sol no seu local →",
    desc: "Quando é o dia mais curto do ano {year}? O solstício de dezembro é a {date}. Porque é que o pôr do sol mais cedo acontece antes e o nascer do sol mais tardio depois, com horários de {n} cidades da Europa e da América Latina.",
    crumb: "O dia mais curto do ano",
  },
  de: {
    title: "Kürzester Tag des Jahres {year}: Wintersonnenwende, frühester Sonnenuntergang und spätester Sonnenaufgang",
    h1: "Der kürzeste Tag des Jahres",
    lead: "Auf der Nordhalbkugel ist der kürzeste Tag {year} um den {date}, die Sonnenwende im Dezember: Die Sonne erreicht gegen {time} UTC ihren tiefsten Stand. Südlich des Äquators ist es der längste Tag des Jahres.",
    why: "Warum der früheste Sonnenuntergang vor der Sonnenwende kommt",
    whyText: "Die Tage sind zur Sonnenwende am kürzesten, aber der früheste Sonnenuntergang ist etwa zwei Wochen davor und der späteste Sonnenaufgang etwa zwei Wochen danach. Der Grund: Der wahre Mittag — der Moment, in dem die Sonne am höchsten steht — verschiebt sich im Dezember jeden Tag um etwa 30 Sekunden nach hinten, wegen der Neigung der Erdachse und der elliptischen Erdbahn. Deshalb werden die Sonnenuntergänge schon vor der Sonnenwende später, während die Sonnenaufgänge bis Anfang Januar später werden.",
    caption: "Sonnenaufgang und -untergang in {city}, 15. November bis 31. Januar",
    sunrise: "Sonnenaufgang", sunset: "Sonnenuntergang", shortest: "Kürzester Tag", earliestSunset: "Frühester Sonnenuntergang", latestSunrise: "Spätester Sonnenaufgang",
    longer: "Ab wann werden die Tage wieder länger?",
    longerText: "Ab dem Tag nach der Sonnenwende, aber langsam: anfangs nur wenige Sekunden pro Tag. Am 31. Januar sind die Tage in {city} {gain} länger als am kürzesten Tag. Abends merkt man es zuerst, weil die Sonne schon seit Mitte Dezember später untergeht.",
    table: "Der kürzeste Tag nach Städten",
    south: "Südlich des Äquators: der längste Tag",
    southCols: ["Stadt", "Längster Tag", "Frühester Sonnenaufgang", "Spätester Sonnenuntergang", "Kürzer bis 31. Januar"],
    europe: "Europa", americas: "Lateinamerika",
    cols: ["Stadt", "Kürzester Tag", "Frühester Sonnenuntergang", "Spätester Sonnenaufgang", "Länger bis 31. Januar"],
    note: "Ortszeit, berechnet für einen flachen Horizont: Berge können die Sonne früher verdecken.",
    cta: "Sonnenzeiten für Ihren Ort ansehen →",
    desc: "Wann ist der kürzeste Tag des Jahres {year}? Die Wintersonnenwende ist am {date}. Warum der früheste Sonnenuntergang davor und der späteste Sonnenaufgang danach kommt, mit Zeiten für {n} Städte in Europa und Lateinamerika.",
    crumb: "Kürzester Tag des Jahres",
  },
  it: {
    title: "Il giorno più corto dell'anno {year}: solstizio d'inverno, tramonto più presto e alba più tardi",
    h1: "Il giorno più corto dell'anno",
    lead: "Nell'emisfero nord il giorno più corto del {year} cade intorno al {date}, il solstizio di dicembre: il sole raggiunge il punto più basso nel cielo verso le {time} UTC. A sud dell'equatore è il giorno più lungo dell'anno.",
    why: "Perché il tramonto più presto arriva prima del solstizio",
    whyText: "Le giornate sono più corte al solstizio, ma il tramonto più presto arriva circa due settimane prima e l'alba più tardi circa due settimane dopo. Il motivo è che il mezzogiorno solare — il momento in cui il sole è più alto — si sposta in avanti di circa 30 secondi al giorno a dicembre, per l'inclinazione dell'asse terrestre e l'orbita ellittica. Così i tramonti cominciano a ritardare prima del solstizio, mentre le albe continuano a ritardare fino all'inizio di gennaio.",
    caption: "Alba e tramonto a {city}, dal 15 novembre al 31 gennaio",
    sunrise: "Alba", sunset: "Tramonto", shortest: "Giorno più corto", earliestSunset: "Tramonto più presto", latestSunrise: "Alba più tardi",
    longer: "Quando cominciano ad allungarsi le giornate?",
    longerText: "Dal giorno dopo il solstizio, ma lentamente: all'inizio solo pochi secondi al giorno. Il 31 gennaio le giornate a {city} sono più lunghe di {gain} rispetto al giorno più corto. La sera lo si nota prima, perché i tramonti ritardano già da metà dicembre.",
    table: "Il giorno più corto per città",
    south: "A sud dell'equatore: il giorno più lungo",
    southCols: ["Città", "Giorno più lungo", "Alba più presto", "Tramonto più tardi", "In meno al 31 gennaio"],
    europe: "Europa", americas: "America Latina",
    cols: ["Città", "Giorno più corto", "Tramonto più presto", "Alba più tardi", "In più al 31 gennaio"],
    note: "Ora locale, calcolata per un orizzonte piatto: le montagne possono nascondere il sole prima.",
    cta: "Guarda gli orari del sole per il tuo luogo →",
    desc: "Quando è il giorno più corto dell'anno {year}? Il solstizio di dicembre è il {date}. Perché il tramonto più presto arriva prima e l'alba più tardi dopo, con gli orari di {n} città d'Europa e dell'America Latina.",
    crumb: "Il giorno più corto dell'anno",
  },
  ru: {
    title: "Самый короткий день в году {year}: зимнее солнцестояние, самый ранний закат и самый поздний восход",
    h1: "Самый короткий день в году",
    lead: "В Северном полушарии самый короткий день {year} года приходится примерно на {date} — декабрьское солнцестояние: Солнце достигает самой низкой точки на небе около {time} UTC. К югу от экватора это самый длинный день в году.",
    why: "Почему самый ранний закат бывает до солнцестояния",
    whyText: "Дни самые короткие в солнцестояние, но самый ранний закат бывает примерно за две недели до него, а самый поздний восход — примерно через две недели после. Причина в том, что истинный полдень — момент, когда Солнце выше всего, — в декабре каждый день сдвигается примерно на 30 секунд позже из-за наклона земной оси и эллиптической орбиты Земли. Поэтому закаты начинают сдвигаться на более позднее время ещё до солнцестояния, а восходы продолжают запаздывать до начала января.",
    caption: "{city}: восход и закат с 15 ноября по 31 января",
    sunrise: "Восход", sunset: "Закат", shortest: "Самый короткий день", earliestSunset: "Самый ранний закат", latestSunrise: "Самый поздний восход",
    longer: "Когда дни начинают удлиняться?",
    longerText: "Со следующего дня после солнцестояния, но медленно: сначала всего на несколько секунд в день. К 31 января день становится на {gain} длиннее, чем в самый короткий день ({city}). Вечером это заметно раньше, потому что закаты сдвигаются на более позднее время уже с середины декабря.",
    table: "Самый короткий день по городам",
    south: "К югу от экватора: самый длинный день",
    southCols: ["Город", "Самый длинный день", "Самый ранний восход", "Самый поздний закат", "Убыль к 31 января"],
    europe: "Европа", americas: "Латинская Америка",
    cols: ["Город", "Самый короткий день", "Самый ранний закат", "Самый поздний восход", "Прибавка к 31 января"],
    note: "Местное время, рассчитано для ровного горизонта: горы могут скрыть Солнце раньше.",
    cta: "Посмотреть время солнца для вашего места →",
    desc: "Когда самый короткий день в году {year}? Декабрьское солнцестояние — {date}. Почему самый ранний закат бывает до него, а самый поздний восход — после, с временем для {n} городов Европы и Латинской Америки.",
    crumb: "Самый короткий день в году",
  },
  ja: {
    title: "{year}年の一年で最も昼が短い日：冬至、最も早い日の入りと最も遅い日の出",
    h1: "一年で最も昼が短い日（冬至）",
    lead: "北半球では、{year}年で最も昼が短い日は{date}ごろの冬至です。太陽は {time} UTC ごろに空の最も低い位置に達します。赤道より南では、一年で最も昼が長い日です。",
    why: "最も早い日の入りが冬至より前に来る理由",
    whyText: "昼の長さは冬至に最も短くなりますが、日の入りが最も早いのは冬至の約2週間前、日の出が最も遅いのは約2週間後です。地軸の傾きと楕円軌道のため、12月には南中時刻（太陽が最も高くなる時刻）が毎日約30秒ずつ遅くなるからです。そのため日の入りは冬至より前から遅くなり始め、日の出は1月上旬まで遅くなり続けます。",
    caption: "{city}の日の出と日の入り（11月15日〜1月31日）",
    sunrise: "日の出", sunset: "日の入り", shortest: "昼が最も短い日", earliestSunset: "最も早い日の入り", latestSunrise: "最も遅い日の出",
    longer: "昼はいつから長くなる？",
    longerText: "冬至の翌日からですが、最初は1日に数秒ずつとゆっくりです。1月31日には、{city}の昼は最も短い日より{gain}長くなります。日の入りは12月中旬から遅くなっているので、夕方のほうが早く変化に気づきます。",
    table: "都市別の最も昼が短い日",
    south: "赤道より南：最も昼が長い日",
    southCols: ["都市", "最も長い昼", "最も早い日の出", "最も遅い日の入り", "1月31日までの減少"],
    europe: "ヨーロッパ", americas: "中南米",
    cols: ["都市", "最も短い昼", "最も早い日の入り", "最も遅い日の出", "1月31日までの増加"],
    note: "現地時間。平らな地平線で計算しています。山があると太陽はもっと早く隠れます。",
    cta: "あなたの場所の太陽の時刻を見る →",
    desc: "{year}年の一年で最も昼が短い日はいつ？冬至は{date}です。最も早い日の入りが冬至の前に、最も遅い日の出が後に来る理由と、ヨーロッパと中南米の{n}都市の時刻。",
    crumb: "一年で最も昼が短い日",
  },
};

// The chart's city for each language (with the European table below it).
const CHART = {
  en: { name: "London", lat: 51.5074, lon: -0.1278, tz: "Europe/London" },
  es: { name: "Madrid", lat: 40.4168, lon: -3.7038, tz: "Europe/Madrid" },
  fr: { name: "Paris", lat: 48.8566, lon: 2.3522, tz: "Europe/Paris" },
  pt: { name: "Lisboa", lat: 38.7223, lon: -9.1393, tz: "Europe/Lisbon" },
  de: { name: "Berlin", lat: 52.52, lon: 13.405, tz: "Europe/Berlin" },
  it: { name: "Roma", lat: 41.9028, lon: 12.4964, tz: "Europe/Rome" },
  ru: { name: "Москва", lat: 55.7558, lon: 37.6173, tz: "Europe/Moscow" },
  ja: { name: "東京", lat: 35.6762, lon: 139.6503, tz: "Asia/Tokyo" },
};

// ---------- City names in each language (shared with tools/cities.mjs) ----------

const cityName = await cityNames(CITIES, LANGS);

// ---------- Calculations ----------

const DAY = 86400000;
// December solstice: the sun's most southern declination (ternary search over 19–24 December).
let lo = Date.UTC(YEAR, 11, 19), hi = Date.UTC(YEAR, 11, 24);
while (hi - lo > 1000) {
  const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3;
  if (S.solarPosition(a).decl < S.solarPosition(b).decl) hi = b; else lo = a;
}
const SOLSTICE = (lo + hi) / 2;

const minutesOf = (e) => e.hh * 60 + e.mm + 1440 * e.dayOffset;
function season(c) {
  const days = [];
  for (let d = { y: YEAR, m: 11, d: 15 }; !(d.y === YEAR + 1 && d.m === 2); d = S.addDays(d, 1)) days.push(S.dayInfo(d, c.lat, c.lon, c.tz));
  const at = (d) => Date.UTC(d.date.y, d.date.m - 1, d.date.d, 12);
  // Extreme of f; several days share it to the minute: take the middle one (or the one nearest the solstice).
  const extreme = (f, sign, nearSolstice) => {
    const best = Math.max(...days.map((d) => sign * f(d)));
    const run = days.filter((d) => sign * f(d) === best);
    return nearSolstice ? run.reduce((b, d) => (Math.abs(at(d) - SOLSTICE) < Math.abs(at(b) - SOLSTICE) ? d : b)) : run[Math.floor(run.length / 2)];
  };
  const shortest = extreme((d) => d.daylight.minutes, -1, true);
  const earliestSunset = extreme((d) => minutesOf(d.sunset), -1, false);
  const latestSunrise = extreme((d) => minutesOf(d.sunrise), 1, false);
  const gain = days[days.length - 1].daylight.minutes - shortest.daylight.minutes;
  // South of the equator the same season is summer: longest day, earliest sunrise, latest sunset.
  const longest = extreme((d) => d.daylight.minutes, 1, true);
  const earliestSunrise = extreme((d) => minutesOf(d.sunrise), -1, false);
  const latestSunset = extreme((d) => minutesOf(d.sunset), 1, false);
  const loss = longest.daylight.minutes - days[days.length - 1].daylight.minutes;
  return { days, shortest, earliestSunset, latestSunrise, gain, longest, earliestSunrise, latestSunset, loss };
}

// ---------- Formatting ----------

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));
const pad = (n) => String(n).padStart(2, "0");
const clock = (e) => `${pad(e.hh)}:${pad(e.mm)}`;
function duration(min) {
  const t = I18N.t("hoursMinutes");
  return min < 60 ? fill(t.slice(t.indexOf("{m}")), { m: min }) : fill(t, { h: Math.floor(min / 60), m: pad(min % 60) });
}
const dayMonthLong = (ms, tz = "UTC") => new Intl.DateTimeFormat(I18N.locale, { day: "numeric", month: "long", timeZone: tz }).format(new Date(ms));
const dayMonth = (d) => I18N.dayMonth(d);
const pageUrl = (l) => `${SITE}${l === "en" ? "" : l + "/"}${SLUG}/`;

// Two small panels (sunrise above, sunset below), each with its own time scale, so the shift shows.
function chart(r, t) {
  const W = 640, PH = 140, GAP = 34, L = 50, R = 10, TOP = 22;
  const H = TOP + PH * 2 + GAP + 28;
  const n = r.days.length;
  const x = (i) => L + ((i + 0.5) / n) * (W - L - R);
  const solsticeI = r.days.findIndex((d) => d.date.m === 12 && d.date.d === new Date(SOLSTICE).getUTCDate());
  let out = `<svg class="season-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t.caption)}">`;
  const panel = (key, cls, label, mark, y0) => {
    const vals = r.days.map((d) => minutesOf(d[key]));
    const mn = Math.floor((Math.min(...vals) - 4) / 10) * 10, mx = Math.ceil((Math.max(...vals) + 4) / 10) * 10;
    const y = (v) => y0 + PH - ((v - mn) / (mx - mn)) * PH;
    out += `<rect x="${L}" y="${y0}" width="${W - L - R}" height="${PH}" class="sc-bg"/>`;
    const step = mx - mn > 80 ? 30 : mx - mn > 40 ? 20 : 10;
    for (let v = Math.ceil(mn / step) * step; v <= mx; v += step) {
      out += `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="sc-grid"/>`;
      out += `<text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" class="sc-tick">${pad(Math.floor(v / 60) % 24)}:${pad(v % 60)}</text>`;
    }
    out += `<polyline points="${vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}" class="sc-line ${cls}"/>`;
    out += `<text x="${L + 6}" y="${y0 + 16}" class="sc-label">${esc(label)}</text>`;
    const mi = r.days.indexOf(mark.day);
    out += `<circle cx="${x(mi).toFixed(1)}" cy="${y(vals[mi]).toFixed(1)}" r="5" class="sc-mark ${cls}"/>`;
    const right = mi > n * 0.6;
    out += `<text x="${(x(mi) + (right ? -9 : 9)).toFixed(1)}" y="${(y(vals[mi]) + (key === "sunset" ? -10 : 19)).toFixed(1)}" text-anchor="${right ? "end" : "start"}" class="sc-note">${esc(mark.label)} · ${dayMonth(mark.day.date)} · ${clock(mark.day[key])}</text>`;
    if (solsticeI >= 0) out += `<line x1="${x(solsticeI).toFixed(1)}" x2="${x(solsticeI).toFixed(1)}" y1="${y0}" y2="${y0 + PH}" class="sc-solstice"/>`;
  };
  panel("sunrise", "sc-rise", t.sunrise, { day: r.latestSunrise, label: t.latestSunrise }, TOP);
  panel("sunset", "sc-set", t.sunset, { day: r.earliestSunset, label: t.earliestSunset }, TOP + PH + GAP);
  if (solsticeI >= 0) out += `<text x="${x(solsticeI).toFixed(1)}" y="${TOP - 7}" text-anchor="middle" class="sc-note">${esc(t.shortest)} · ${dayMonth(r.shortest.date)}</text>`;
  // Month labels.
  r.days.forEach((d, i) => {
    if (d.date.d === 1) {
      out += `<line x1="${(x(i) - 0.5 * (W - L - R) / n).toFixed(1)}" x2="${(x(i) - 0.5 * (W - L - R) / n).toFixed(1)}" y1="${TOP}" y2="${TOP + 2 * PH + GAP}" class="sc-month"/>`;
      out += `<text x="${(x(i) + 3).toFixed(1)}" y="${H - 8}" class="sc-tick">${esc(I18N.months()[d.date.m - 1])}</text>`;
    }
  });
  return out + "</svg>";
}

// ---------- Page ----------

function page(lang) {
  const t = T[lang];
  const up = lang === "en" ? "../" : "../../";
  const app = lang === "en" ? `${up}?lang=en` : `${up}${lang}/`; // the app in this page's language
  const date = dayMonthLong(SOLSTICE);
  // To the nearest 10 minutes: the solar algorithm is good to a minute or two, so no false precision.
  const t10 = new Date(Math.round(SOLSTICE / 600000) * 600000);
  const time = `${pad(t10.getUTCHours())}:${pad(t10.getUTCMinutes())}`;
  const v = { year: YEAR, date, time };
  const title = fill(t.title, v), desc = fill(t.desc, { ...v, n: CITIES.length });
  const cc = CHART[lang];
  const cr = season(cc);
  // Cities grouped by region, then country (sorted in this language); south of the equator in its own table.
  const cityUrl = (c) => `${up}${lang === "en" ? "" : lang + "/"}cities/${c.slug}/`;
  const ctry = new Intl.DisplayNames(I18N.locale, { type: "region" });
  const all = CITIES.map((c) => ({ c, r: season(c), name: cityName(c, lang), country: ctry.of(c.cc) }));
  const grouped = (list, row) => ["europe", "americas"].map((region) => {
    const inRegion = list.filter((x) => x.c.region === region);
    if (!inRegion.length) return "";
    const countries = [...new Set(inRegion.map((x) => x.country))].sort((a, b) => a.localeCompare(b, I18N.locale));
    return `<tr class="region"><th colspan="5">${esc(t[region])}</th></tr>\n          ` + countries.map((k) =>
      `<tr class="group"><th colspan="5">${esc(k)}</th></tr>\n          ` +
      inRegion.filter((x) => x.country === k).sort((a, b) => a.name.localeCompare(b.name, I18N.locale)).map(row).join("\n          ")).join("\n          ");
  }).join("\n          ");
  const sub = (e, d) => `${clock(e)}<small>${dayMonth(d.date)}</small>`;
  const rows = grouped(all.filter((x) => x.c.lat >= 0), ({ c, r, name }) =>
    `<tr><th><a href="${cityUrl(c)}">${esc(name)}</a></th><td>${duration(r.shortest.daylight.minutes)}<small>${dayMonth(r.shortest.date)}</small></td><td>${sub(r.earliestSunset.sunset, r.earliestSunset)}</td><td>${sub(r.latestSunrise.sunrise, r.latestSunrise)}</td><td>+${duration(r.gain)}</td></tr>`);
  const southRows = grouped(all.filter((x) => x.c.lat < 0), ({ c, r, name }) =>
    `<tr><th><a href="${cityUrl(c)}">${esc(name)}</a></th><td>${duration(r.longest.daylight.minutes)}<small>${dayMonth(r.longest.date)}</small></td><td>${sub(r.earliestSunrise.sunrise, r.earliestSunrise)}</td><td>${sub(r.latestSunset.sunset, r.latestSunset)}</td><td>−${duration(r.loss)}</td></tr>`);
  const alternates = LANGS.map((l) => `  <link rel="alternate" hreflang="${l}" href="${pageUrl(l)}">`).join("\n") +
    `\n  <link rel="alternate" hreflang="x-default" href="${pageUrl("en")}">`;
  const langLinks = LANGS.map((l) => `<a href="${up}${l === "en" ? "" : l + "/"}${SLUG}/" hreflang="${l}"${l === lang ? ' aria-current="page"' : ""}>${I18N.LANGS[l].name}</a>`).join("\n      ");
  const ld = { "@context": "https://schema.org", "@type": "Article", headline: title, description: desc, inLanguage: lang, url: pageUrl(lang),
    datePublished: "2026-12-18", dateModified: new Date().toISOString().slice(0, 10), author: { "@type": "Person", name: "jgomezsa", url: "https://github.com/jgomezsa" },
    image: `${SITE}icons/og-image.png`, isPartOf: { "@type": "WebSite", name: "Sun Path", url: SITE } };
  return `<!DOCTYPE html>
<!-- Generated by tools/seasonal.mjs — do not edit by hand. -->
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <link rel="canonical" href="${pageUrl(lang)}">
${alternates}
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Sun Path">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${pageUrl(lang)}">
  <meta property="og:image" content="${SITE}icons/og-image.png">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="${up}icons/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="${up}icons/icon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="${up}icons/icon-180.png">
  <meta name="theme-color" content="#1f2a44">
  <link rel="stylesheet" href="${up}styles.css?v=${V}">
  <script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body>
  <header class="top">
    <p class="site-name"><a href="${app}" class="home"><img class="logo" src="${up}icons/favicon.svg" alt="" width="30" height="30"> Sun Path</a></p>
    <nav class="lang-links" aria-label="Language">
      ${langLinks}
    </nav>
  </header>

  <main class="legal city season">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="${app}">Sun Path</a> › ${esc(t.crumb)}</nav>
    <h1>${esc(t.h1)}</h1>
    <p class="lead">${esc(fill(t.lead, v))}</p>
    <p class="cta"><a class="btn-cta" href="${app}">${esc(t.cta)}</a></p>

    <h2>${esc(t.why)}</h2>
    <p>${esc(t.whyText)}</p>
    <figure>
      <div class="table-wrap">${chart(cr, t)}</div>
      <figcaption class="note">${esc(fill(t.caption, { city: cc.name }))}</figcaption>
    </figure>

    <h2>${esc(t.longer)}</h2>
    <p>${esc(fill(t.longerText, { city: cc.name, gain: duration(cr.gain) }))}</p>

    <h2>${esc(t.table)}</h2>
    <div class="table-wrap">
      <table class="season-table">
        <thead><tr>${t.cols.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>

    <h2>${esc(t.south)}</h2>
    <div class="table-wrap">
      <table class="season-table">
        <thead><tr>${t.southCols.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
        <tbody>
          ${southRows}
        </tbody>
      </table>
    </div>
    <p class="note">${esc(t.note)}</p>
  </main>

  <footer class="foot">
    <p>
      <a href="${up}${lang === "en" ? "" : lang + "/"}cities/">${esc(I18N.t("citiesLink"))}</a> ·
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

for (const l of LANGS) {
  await I18N.set(l);
  const dir = new URL(l === "en" ? `${SLUG}/` : `${l}/${SLUG}/`, ROOT);
  await Deno.mkdir(dir, { recursive: true });
  await Deno.writeTextFile(new URL("index.html", dir), page(l));
}

// Sitemap block.
const smUrl = new URL("sitemap.xml", ROOT);
let sm = (await Deno.readTextFile(smUrl)).replace(/\r\n/g, "\n");
const alts = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${pageUrl(l)}"/>`).join("\n") +
  `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${pageUrl("en")}"/>`;
const block = "  <!-- seasonal: generated by tools/seasonal.mjs -->\n" +
  LANGS.map((l) => `  <url>\n    <loc>${pageUrl(l)}</loc>\n${alts}\n  </url>`).join("\n") + "\n  <!-- /seasonal -->\n";
const marked = /  <!-- seasonal:[\s\S]*?<!-- \/seasonal -->\n/;
sm = marked.test(sm) ? sm.replace(marked, block) : sm.replace("</urlset>", block + "</urlset>");
await Deno.writeTextFile(smUrl, sm);

console.log(`Solstice ${new Date(SOLSTICE).toISOString()}; pages for ${LANGS.join(", ")}`);
const lon = season(CHART.en), mad = season(CHART.es);
const f = (r) => `shortest ${r.shortest.date.d}/${r.shortest.date.m} ${r.shortest.daylight.minutes} min, earliest sunset ${r.earliestSunset.date.d}/${r.earliestSunset.date.m} ${clock(r.earliestSunset.sunset)}, latest sunrise ${r.latestSunrise.date.d}/${r.latestSunrise.date.m} ${clock(r.latestSunrise.sunrise)}, gain ${r.gain}`;
console.log("London:", f(lon));
console.log("Madrid:", f(mad));
