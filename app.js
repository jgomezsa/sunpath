(function () {
  "use strict";
  const S = window.SunTimes;
  const t = (key, vars) => I18N.t(key, vars);
  const nf = (v, d = 0) => I18N.nf(v, d);

  const DEFAULT = {
    lat: 41.65606, lon: -0.87734,
    name: "Zaragoza", region: "Aragon, Spain", tz: "Europe/Madrid", elev: 214,
  };
  // The default place's name and region in each language (places picked later come from the services in the chosen language).
  const DEFAULT_NAMES = {
    en: ["Zaragoza", "Aragon, Spain"], es: ["Zaragoza", "Aragón, España"], fr: ["Saragosse", "Aragon, Espagne"],
    pt: ["Saragoça", "Aragão, Espanha"], de: ["Saragossa", "Aragonien, Spanien"], it: ["Saragozza", "Aragona, Spagna"],
    ru: ["Сарагоса", "Арагон, Испания"], ja: ["サラゴサ", "アラゴン州、スペイン"],
  };
  const defaultNames = () => {
    const [name, region] = DEFAULT_NAMES[I18N.lang] || DEFAULT_NAMES.en;
    return { name, region };
  };

  const ROWS = [
    { label: "today", days: 0 },
    { label: "row1d", days: 1 },
    { label: "row1w", days: 7 },
    { label: "row2w", days: 14 },
    { label: "row1m", months: 1 },
    { label: "row3m", months: 3 },
    { label: "row6m", months: 6 },
  ];

  const state = {
    place: null,   // { lat, lon, name, region, tz, tzApprox, elev }
    dir: 1,        // 1 = future, -1 = past
    refDate: null, // { y, m, d } or null for "today" in the place's time zone
    tl: 3,         // Linke turbidity (air clarity) for the solar-energy model
    pv: { mode: "year", tilt: 35, az: 180, win: [0, 24] }, // solar panel: preset or "custom"
    an: { minutes: 720, dst: false },                      // analemma time of day
    terrain: { on: true, hz: null, failed: false },        // terrain horizon (horizon.js)
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    search: $("search"), results: $("results"), locate: $("locate"),
    title: $("place-title"), meta: $("place-meta"), status: $("status"),
    refdate: $("refdate"), resetDate: $("reset-date"),
    prevDay: $("prev-day"), nextDay: $("next-day"),
    dayName: $("day-name"), summary: $("summary"),
    tbody: document.querySelector("#table tbody"),
    tabs: document.querySelectorAll(".tabs button"),
  };

  // ---------------- Map ----------------

  const map = L.map("map", { worldCopyJump: true }).setView([DEFAULT.lat, DEFAULT.lon], 6);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  const marker = L.marker([DEFAULT.lat, DEFAULT.lon], { draggable: true }).addTo(map);

  map.on("click", (e) => pickPoint(e.latlng.lat, e.latlng.lng));
  marker.on("dragend", () => {
    const p = marker.getLatLng();
    pickPoint(p.lat, p.lng);
  });

  // ---------------- External services ----------------

  async function getJson(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  function searchPlaces(query) {
    const u = new URL("https://geocoding-api.open-meteo.com/v1/search");
    u.search = new URLSearchParams({ name: query, count: 10, language: I18N.lang, format: "json" });
    return getJson(u).then((j) => j.results || []);
  }

  async function lookupTimezone(lat, lon) {
    const u = new URL("https://api.open-meteo.com/v1/forecast");
    u.search = new URLSearchParams({ latitude: lat, longitude: lon, timezone: "auto", forecast_days: 1 });
    const j = await getJson(u);
    if (!j.timezone || j.timezone === "GMT") throw Object.assign(new Error("no time zone"), { elev: j.elevation });
    return { tz: j.timezone, elev: j.elevation };
  }

  /** City/town/village name at that point, or null when it isn't in one. */
  async function reverseGeocode(lat, lon) {
    const u = new URL("https://nominatim.openstreetmap.org/reverse");
    u.search = new URLSearchParams({ format: "jsonv2", lat, lon, zoom: 14, "accept-language": I18N.lang });
    const j = await getJson(u);
    const a = j.address || {};
    const name = a.city || a.town || a.village || a.hamlet;
    if (!name) return null;
    return { name, region: [a.state || a.province || a.county, a.country].filter(Boolean).join(", ") };
  }

  /** Fallback when the time-zone service fails: nautical zone from longitude. */
  function approxTimezone(lon) {
    const h = Math.round(lon / 15);
    if (h === 0) return "Etc/GMT";
    return `Etc/GMT${h > 0 ? "-" : "+"}${Math.abs(h)}`; // Etc/ signs are inverted
  }

  // ---------------- Choosing a place ----------------

  let pickToken = 0;

  async function pickPoint(lat, lon) {
    lat = clamp(lat, -90, 90);
    lon = wrapLon(lon);
    const token = ++pickToken;
    marker.setLatLng([lat, lon]);
    el.title.textContent = formatCoords(lat, lon);
    el.meta.textContent = t("lookingUp");

    const [geo, tz] = await Promise.allSettled([reverseGeocode(lat, lon), lookupTimezone(lat, lon)]);
    if (token !== pickToken) return; // a newer pick superseded this one

    const place = { lat, lon, name: null, region: "", tz: null, tzApprox: false, elev: 0 };
    if (geo.status === "fulfilled" && geo.value) Object.assign(place, geo.value);
    if (tz.status === "fulfilled") Object.assign(place, tz.value);
    else { place.tz = approxTimezone(lon); place.tzApprox = true; place.elev = tz.reason?.elev ?? 0; }
    place.elev = Math.max(0, place.elev || 0);
    setPlace(place, { pan: false });
  }

  function setPlace(place, { pan = true } = {}) {
    state.place = place;
    pickToken++; // cancel pending map lookups
    marker.setLatLng([place.lat, place.lon]);
    if (pan) map.setView([place.lat, place.lon], Math.max(map.getZoom(), 8));
    updateUrl();
    loadTerrain(place);
    render();
  }

  // ---------------- Terrain horizon ----------------
  // Loaded after the first render; everything is drawn again once the skyline is known.

  const TERRAIN_MIN = 1; // degrees: a skyline within ±this of flat is treated as flat (data noise, distant hills)
  const lowest = (hz) => hz.h.reduce((b, v, az) => (v < b.v ? { v, az } : b), { v: Infinity, az: 0 });
  const terrainMatters = (hz) => hz && (hz.max >= TERRAIN_MIN || lowest(hz).v <= -TERRAIN_MIN);
  let terrainToken = 0;

  function loadTerrain(place) {
    const token = ++terrainToken;
    state.terrain.hz = null;
    state.terrain.failed = false;
    applyTerrain();
    if (!window.Horizon) return;
    Horizon.compute(place.lat, place.lon).then((hz) => {
      if (token !== terrainToken) return;
      state.terrain.hz = hz;
      applyTerrain();
      render();
    }).catch(() => {
      if (token !== terrainToken) return;
      state.terrain.failed = true;
      renderTerrainLine();
    });
  }

  /** The skyline in use, or null (flat horizon). */
  const terrainActive = () => {
    const { on, hz } = state.terrain;
    return on && terrainMatters(hz) ? hz : null;
  };
  function applyTerrain() { S.setHorizon(terrainActive()); }

  function renderTerrainLine() {
    const { hz, failed } = state.terrain;
    const line = $("terrain-line");
    const shown = failed || terrainMatters(hz);
    line.hidden = !shown;
    if (!shown) return;
    $("terrain-on").disabled = failed;
    const low = hz && lowest(hz);
    $("terrain-text").textContent = failed ? t("terrainFailed")
      : hz.max >= TERRAIN_MIN ? t("terrainLine", { h: nf(hz.max), dir: I18N.compass(hz.maxAz) })
      : t("terrainLow", { h: nf(low.v, 1), dir: I18N.compass(low.az) }); // a summit or ridge: the land falls away
    line.title = t("terrainInfo");
  }

  $("terrain-on").addEventListener("change", (e) => {
    state.terrain.on = e.target.checked;
    applyTerrain();
    render();
  });

  // ---------------- Search box ----------------

  let searchTimer = 0;
  let searchToken = 0;
  let items = [];
  let active = -1;

  el.search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const q = el.search.value.trim();
    const coords = parseCoords(q);
    if (coords) {
      showResults([{ coords, label: formatCoords(coords.lat, coords.lon), sub: t("goToCoords") }]);
      return;
    }
    if (q.length < 2) return hideResults();
    searchTimer = setTimeout(() => runSearch(q), 250);
  });

  async function runSearch(q) {
    const token = ++searchToken;
    try {
      const res = await searchPlaces(q);
      if (token !== searchToken) return;
      showResults(res.map((r) => ({
        result: r,
        label: r.name,
        sub: [r.admin1, r.country].filter(Boolean).join(", ") +
             (r.population ? ` · ${t("population", { n: r.population.toLocaleString(I18N.locale) })}` : ""),
      })));
    } catch {
      if (token === searchToken) showResults([], t("searchUnavailable"));
    }
  }

  function showResults(list, emptyText = t("noPlaces")) {
    items = list;
    active = list.length ? 0 : -1;
    el.results.innerHTML = "";
    if (!list.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = emptyText;
      el.results.append(li);
    }
    list.forEach((it, i) => {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.textContent = it.label;
      const small = document.createElement("small");
      small.textContent = it.sub;
      li.append(small);
      li.addEventListener("mousedown", (e) => { e.preventDefault(); choose(i); });
      el.results.append(li);
    });
    highlight();
    el.results.hidden = false;
  }

  function hideResults() {
    el.results.hidden = true;
    items = [];
    active = -1;
  }

  function highlight() {
    [...el.results.children].forEach((li, i) => li.setAttribute("aria-selected", i === active));
    el.results.children[active]?.scrollIntoView({ block: "nearest" });
  }

  function choose(i) {
    const it = items[i];
    if (!it) return;
    hideResults();
    el.search.value = "";
    el.search.blur();
    if (it.coords) return pickPoint(it.coords.lat, it.coords.lon).then(() =>
      map.setView([state.place.lat, state.place.lon], Math.max(map.getZoom(), 8)));
    const r = it.result;
    setPlace({
      lat: r.latitude, lon: r.longitude, name: r.name,
      region: [r.admin1, r.country].filter(Boolean).join(", "),
      tz: r.timezone || approxTimezone(r.longitude), tzApprox: !r.timezone,
      elev: Math.max(0, r.elevation || 0),
    });
  }

  el.search.addEventListener("keydown", (e) => {
    if (el.results.hidden || !items.length) return;
    if (e.key === "ArrowDown") { active = (active + 1) % items.length; highlight(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { active = (active - 1 + items.length) % items.length; highlight(); e.preventDefault(); }
    else if (e.key === "Enter") { choose(active); e.preventDefault(); }
    else if (e.key === "Escape") hideResults();
  });
  el.search.addEventListener("blur", () => setTimeout(hideResults, 100));

  el.locate.addEventListener("click", () => {
    if (!navigator.geolocation) return showStatus(t("noGeolocation"));
    el.locate.disabled = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        el.locate.disabled = false;
        map.setView([pos.coords.latitude, pos.coords.longitude], 10);
        pickPoint(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        el.locate.disabled = false;
        showStatus(t("geolocationFailed"));
      },
      { timeout: 10000 },
    );
  });

  // ---------------- Tabs & reference date ----------------

  el.tabs.forEach((b) => b.addEventListener("click", () => {
    state.dir = +b.dataset.dir;
    el.tabs.forEach((t) => t.setAttribute("aria-selected", t === b));
    render();
  }));

  el.refdate.addEventListener("change", () => {
    const [y, m, d] = el.refdate.value.split("-").map(Number);
    state.refDate = y ? { y, m, d } : null;
    render();
  });
  el.resetDate.addEventListener("click", () => { state.refDate = null; render(); });

  function shiftDay(n) {
    if (!state.place) return;
    state.refDate = S.addDays(state.refDate || S.today(state.place.tz), n);
    render();
  }
  el.prevDay.addEventListener("click", () => shiftDay(-1));
  el.nextDay.addEventListener("click", () => shiftDay(1));

  // ---------------- Rendering ----------------

  function render() {
    const p = state.place;
    if (!p) return;

    const today = S.today(p.tz);
    const ref = state.refDate || today;

    el.title.textContent = p.name ? `${p.name}${p.region ? ", " + p.region : ""}` : formatCoords(p.lat, p.lon);
    // Offset in effect at midday of the selected day (local noon ≈ 12:00 UTC − offset).
    const offset = S.offsetMinutes(Date.UTC(ref.y, ref.m - 1, ref.d, 12) - S.offsetMinutes(Date.UTC(ref.y, ref.m - 1, ref.d, 12), p.tz) * 60000, p.tz);
    el.meta.textContent = [
      p.name ? formatCoords(p.lat, p.lon) : t("notInCity"),
      t("timeZoneLine", { tz: p.tz.replace(/_/g, " "), offset: formatOffset(offset) }),
    ].join(" · ");
    showStatus(p.tzApprox ? t("timeZoneApprox") : "");

    const isToday = !state.refDate || sameDay(state.refDate, today);
    updateUrl();
    el.refdate.value = isoDate(ref);
    el.resetDate.disabled = isToday;
    el.dayName.textContent = (isToday ? `${t("today")} · ` : "") + I18N.dateLong(ref);
    renderSummary(S.dayInfo(ref, p.lat, p.lon, p.tz), S.terrainDay(ref, p.lat, p.lon, p.tz));
    renderTerrainLine();
    drawnWidth = $("chart").clientWidth;
    drawnHeight = innerHeight;
    renderChart(p, ref, today);
    renderSunPath(p, ref, isToday);
    renderSolar(p, ref, today, isToday);
    renderPanel(p, ref, isToday);

    const days = ROWS.map((r, i) => {
      const date = r.months ? S.addMonths(ref, state.dir * r.months) : S.addDays(ref, state.dir * r.days);
      const label = i === 0 ? t(isToday ? "today" : "selected") : `${state.dir > 0 ? "+" : "−"}${t(r.label)}`;
      return { label, info: S.dayInfo(date, p.lat, p.lon, p.tz) };
    });
    const base = days[0].info;

    el.tbody.innerHTML = "";
    days.forEach(({ label, info }, i) => {
      const tr = document.createElement("tr");
      if (i === 0) tr.className = "base";

      const th = document.createElement("th");
      th.scope = "row";
      th.textContent = label;
      const small = document.createElement("small");
      small.textContent = formatDate(info.date);
      th.append(small);
      tr.append(th);

      tr.append(
        timeCell(info.sunrise, "c-sun"),
        timeCell(info.sunset, "c-sun"),
        lengthCell(info.daylight),
        changeCell(info.daylight, base.daylight, i === 0),
        timeCell(info.dawn, "c-dawn"),
        timeCell(info.dusk, "c-dusk"),
        lengthCell(info.twilight),
        changeCell(info.twilight, base.twilight, i === 0),
      );
      el.tbody.append(tr);
    });
  }

  function renderChart(p, ref, today) {
    const res = SunChart.render($("chart"), {
      year: ref.y, lat: p.lat, lon: p.lon, tz: p.tz, selected: ref, today,
      onSelect: (date) => { state.refDate = date; render(); },
      fmtDate: formatDate,
      fmtTerrain: terrainText,
      fmt: (ev, kind) => ev.always ? polarText(ev, kind !== "sun")
        : `${pad(ev.hh)}:${pad(ev.mm)}${ev.dayOffset > 0 ? "*" : ev.dayOffset < 0 ? "†" : ""}`,
    });
    $("legend-shade").hidden = !terrainActive();
    const elapsed = ((res.dayOfYear - 1) / res.daysInYear) * 100;
    $("chart-info").textContent = t("yearProgress", { n: res.dayOfYear, total: res.daysInYear, elapsed: nf(elapsed, 1) });
  }

  // Colour bar for the intensity legend, built from the chart's own ramp.
  $("ramp-bar").style.background = `linear-gradient(to right, ${
    Array.from({ length: 11 }, (_, i) => `rgb(${SolarChart.rampColor(i / 10).join(",")})`).join(", ")})`;

  $("clarity").addEventListener("change", (e) => { state.tl = +e.target.value; render(); });

  function renderSolar(p, ref, today, isToday) {
    const res = SolarChart.render($("solar-heat"), $("solar-daily"), {
      year: ref.y, lat: p.lat, lon: p.lon, tz: p.tz, elev: p.elev || 0, tl: state.tl,
      selected: ref, today, fmtDate: formatDate,
      onSelect: (date) => { state.refDate = date; render(); },
    });
    const day = isToday ? t("today") : formatDate(ref);
    const tiles = [
      [t("tileFlat", { day }), `${nf(res.day.flat, 2)} ${t("unitKwh")}`, ""],
      [t("tileSun", { day }), `${nf(res.day.sun, 2)} ${t("unitKwh")}`, ""],
      [t("tilePeak", { day }), res.day.peak > 0 ? `${nf(res.day.peak)} ${t("unitW")}` : "—",
        res.day.peak > 0 ? t("atTime", { t: res.day.peakTime }) : t("sunDoesntRise")],
      [t("perYearFlat"), `${nf(res.year.flat)} ${t("unitKwh")}`, t("avgPerDay", { v: nf(res.year.flat / 365, 2) })],
      [t("perYearSun"), `${nf(res.year.sun)} ${t("unitKwh")}`, t("avgPerDay", { v: nf(res.year.sun / 365, 2) })],
    ];
    const box = $("solar-stats");
    box.innerHTML = "";
    for (const [label, value, note] of tiles) {
      const div = document.createElement("div");
      const span = document.createElement("span");
      span.textContent = label;
      const b = document.createElement("b");
      b.textContent = value;
      div.append(span, b);
      if (note) {
        const small = document.createElement("small");
        small.textContent = note;
        div.append(small);
      }
      box.append(div);
    }
  }

  // ---------------- Solar panel ----------------

  const pvEl = {
    tilt: $("pv-tilt"), az: $("pv-az"), tiltOut: $("pv-tilt-out"), azOut: $("pv-az-out"),
    from: $("pv-from"), to: $("pv-to"), custom: $("pv-custom"),
    presets: document.querySelectorAll(".pv-presets button"),
  };
  for (let h = 0; h <= 24; h++) {
    const label = `${String(h).padStart(2, "0")}:00`;
    if (h < 24) pvEl.from.add(new Option(label, h));
    if (h > 0) pvEl.to.add(new Option(label, h));
  }
  pvEl.from.value = 0;
  pvEl.to.value = 24;

  pvEl.presets.forEach((b) => b.addEventListener("click", () => { state.pv.mode = b.dataset.mode; render(); }));
  for (const input of [pvEl.tilt, pvEl.az]) {
    input.addEventListener("input", () => {
      state.pv.mode = "custom";
      state.pv.tilt = +pvEl.tilt.value;
      state.pv.az = +pvEl.az.value;
      render();
    });
  }
  for (const sel of [pvEl.from, pvEl.to]) {
    sel.addEventListener("change", () => {
      let a = +pvEl.from.value, b = +pvEl.to.value;
      if (b <= a) { if (sel === pvEl.from) b = Math.min(24, a + 1); else a = Math.max(0, b - 1); }
      pvEl.from.value = a; pvEl.to.value = b;
      state.pv.win = [a, b];
      render();
    });
  }

  let pvBestCache = { key: "", angle: null };

  function renderPanel(p, ref, isToday) {
    const pv = state.pv;
    const base = { year: ref.y, lat: p.lat, lon: p.lon, tz: p.tz, elev: p.elev || 0, tl: state.tl, win: pv.win };
    if (pv.mode !== "custom") {
      const key = JSON.stringify([base, pv.mode, S.horizonKey()]);
      if (pvBestCache.key !== key) pvBestCache = { key, angle: SolarPanel.best(base, pv.mode) };
      pv.tilt = pvBestCache.angle.tilt;
      pv.az = pvBestCache.angle.az;
    }

    pvEl.tilt.value = pv.tilt;
    pvEl.az.value = pv.az;
    pvEl.tiltOut.textContent = `${pv.tilt}°${pv.tilt === 0 ? ` ${t("flatNote")}` : pv.tilt === 90 ? ` ${t("verticalNote")}` : ""}`;
    pvEl.azOut.textContent = `${pv.az}° ${I18N.compass(pv.az)}`;
    pvEl.presets.forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === pv.mode));
    pvEl.custom.hidden = pv.mode !== "custom";

    const res = SolarPanel.render($("pv-monthly"), $("pv-day"), { ...base, date: ref, tilt: pv.tilt, az: pv.az });
    $("pv-day-title").textContent = t("dayHourByHour", { day: isToday ? t("today") : formatDate(ref) });

    const allDay = pv.win[0] === 0 && pv.win[1] === 24;
    const hours = allDay ? "" : ` · ${pad(pv.win[0])}–${pad(pv.win[1])} h`;
    const vsFlat = (res.panel.year / res.flat.year - 1) * 100;
    const tiles = [
      [`${t("perYear")}${hours}`, `${nf(res.panel.year)} ${t("unitKwh")}`,
        t("electricity", { v: nf(res.panel.year * 0.2) }), ""],
      [t("vsFlat"), `${vsFlat >= 0 ? "+" : "−"}${nf(Math.abs(vsFlat))}%`,
        t("flatSurfaceValue", { v: nf(res.flat.year) }), vsFlat >= 0 ? "up" : "down"],
      [t("ofMaximum"), `${nf((res.panel.year / res.sun.year) * 100)}%`,
        t("facingSunValue", { v: nf(res.sun.year) }), ""],
      [t("worstMonth"), `${I18N.months()[res.lowest.month]} · ${nf(res.lowest.value, 2)}`, t("perDayUnit"), ""],
      [`${isToday ? t("today") : formatDate(ref)}${hours}`, `${nf(res.day.panel, 2)} ${t("unitKwh")}`,
        t("dayNote", { a: nf(res.day.flat, 2), b: nf(res.day.sun, 2) }), ""],
    ];
    const box = $("pv-stats");
    box.innerHTML = "";
    for (const [label, value, note, cls] of tiles) {
      const div = document.createElement("div");
      const span = document.createElement("span");
      span.textContent = label;
      const b = document.createElement("b");
      b.textContent = value;
      if (cls) b.className = cls;
      const small = document.createElement("small");
      small.textContent = note;
      div.append(span, b, small);
      box.append(div);
    }
  }

  function renderSunPath(p, ref, isToday) {
    const y = ref.y;
    const mk = (date, cls, label, labelEvery = 0) =>
      ({ date, cls, label, labelEvery, info: S.dayInfo(date, p.lat, p.lon, p.tz) });
    const paths = [
      mk({ y, m: 3, d: 20 }, "p-eq", `${t("equinox")} (${I18N.dayMonth({ y, m: 3, d: 20 })})`),
      mk({ y, m: 12, d: 21 }, "p-dec", `${t("decemberSolstice")} (${I18N.dayMonth({ y, m: 12, d: 21 })})`),
      mk({ y, m: 6, d: 21 }, "p-jun", `${t("juneSolstice")} (${I18N.dayMonth({ y, m: 6, d: 21 })})`),
      mk(ref, "p-sel", isToday ? t("today") : formatDate(ref), 3),
    ];
    const fmtTime = (ev) => `${pad(ev.hh)}:${pad(ev.mm)}${ev.dayOffset > 0 ? "*" : ev.dayOffset < 0 ? "†" : ""}`;

    const an = state.an;
    const samples = SunPath.analemmaSamples(ref.y, p.lat, p.lon, p.tz, an.minutes, an.dst);
    SunPath.render($("sunpath"), {
      lat: p.lat, lon: p.lon, tz: p.tz, paths, fmtTime, fmtDate: formatDate, selected: ref,
      now: isToday ? Date.now() : null,
      analemma: { samples, minutes: an.minutes },
      horizon: terrainActive(),
    });
    SunPath.renderAnalemma($("analemma"), { samples, minutes: an.minutes, lon: p.lon, selected: ref, fmtDate: formatDate,
      horizon: terrainActive() });
    $("an-time-out").textContent = `${pad(Math.floor(an.minutes / 60))}:${pad(an.minutes % 60)}${an.dst ? "" : ` ${t("winterTime")}`}`;
    $("legend-terrain").hidden = !terrainActive();
    $("sunpath-title").textContent = `${t("sunPath")} · ${isToday ? t("todayLower") : formatDate(ref)}`;

    // Side table: selected day first, then the reference days.
    const tbody = $("sunpath-rows");
    tbody.innerHTML = "";
    for (const path of [paths[3], paths[2], paths[1], paths[0]]) {
      const tr = document.createElement("tr");
      const th = document.createElement("th");
      th.innerHTML = `<i class="sw-path ${path.cls}"></i>`;
      th.append(path.label);
      tr.append(th);
      for (const ev of [path.info.sunrise, null, path.info.sunset]) {
        const td = document.createElement("td");
        if (!ev) {
          const alt = S.sunPosition(path.info.noon.ms, p.lat, p.lon).alt;
          td.textContent = `${nf(alt, 1)}°`;
        } else if (ev.always) {
          td.textContent = polarText(ev, false);
        } else {
          const az = S.sunPosition(ev.ms, p.lat, p.lon).az;
          td.textContent = fmtTime(ev);
          const small = document.createElement("small");
          small.textContent = `${nf(az)}° ${I18N.compass(az)}`;
          td.append(small);
        }
        tr.append(td);
      }
      tbody.append(tr);
    }
  }

  $("an-time").addEventListener("input", (e) => {
    state.an.minutes = +e.target.value;
    if (state.place) renderSunPath(state.place, state.refDate || S.today(state.place.tz), !state.refDate);
  });
  $("an-dst").addEventListener("change", (e) => {
    state.an.dst = e.target.checked;
    if (state.place) renderSunPath(state.place, state.refDate || S.today(state.place.tz), !state.refDate);
  });

  // Charts are drawn at their real width: redraw when the available width changes.
  let drawnWidth = 0;
  let drawnHeight = 0;
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const w = $("chart").clientWidth;
      // Width changes redraw everything; height changes matter for the sun path (capped by window height).
      if (state.place && (Math.abs(w - drawnWidth) > 4 || Math.abs(innerHeight - drawnHeight) > 40)) render();
    }, 150);
  });

  // Keep the "sun now" marker moving while today is shown.
  setInterval(() => {
    if (state.place && (!state.refDate || sameDay(state.refDate, S.today(state.place.tz)))) {
      renderSunPath(state.place, S.today(state.place.tz), true);
    }
  }, 60000);

  /** "12:24–16:00" (first to last moment above the skyline) or "hidden all day". */
  function terrainText(td) {
    if (!td.periods.length) return t("terrainHiddenAllDay");
    const f = (e, open) => (open ? "" : `${pad(e.hh)}:${pad(e.mm)}${e.dayOffset > 0 ? "*" : e.dayOffset < 0 ? "†" : ""}`);
    return `${f(td.first.from, td.first.openStart)}–${f(td.last.to, td.last.openEnd)}`;
  }

  function renderSummary(info, terrain) {
    const cards = [
      [t("dawn"), info.dawn, "c-dawn"],
      [t("sunrise"), info.sunrise, "c-sun"],
      [t("solarNoon"), info.noon, ""],
      [t("sunset"), info.sunset, "c-sun"],
      [t("dusk"), info.dusk, "c-dusk"],
      [t("daylight"), info.daylight, ""],
    ];
    if (terrain) cards.push([t("terrainOver"), { terrain }, "c-terrain"]);
    el.summary.innerHTML = "";
    for (const [name, v, cls] of cards) {
      const div = document.createElement("div");
      div.className = cls;
      const span = document.createElement("span");
      span.textContent = name;
      const b = document.createElement("b");
      if (v.terrain) {
        b.textContent = terrainText(v.terrain);
        const small = document.createElement("small");
        small.textContent = t("hoursMinutes", { h: Math.floor(v.terrain.minutes / 60), m: pad(v.terrain.minutes % 60) });
        div.append(span, b, small);
        el.summary.append(div);
        continue;
      } else if ("minutes" in v) {
        b.textContent = t("hoursMinutes", { h: Math.floor(v.minutes / 60), m: pad(v.minutes % 60) });
      } else if (v.always) {
        b.textContent = polarText(v, cls !== "c-sun");
      } else {
        b.textContent = `${pad(v.hh)}:${pad(v.mm)}${v.dayOffset > 0 ? "*" : v.dayOffset < 0 ? "†" : ""}`;
        if (v.dst) div.classList.add("dst");
      }
      div.append(span, b);
      el.summary.append(div);
    }
  }

  /** Label for an event that doesn't happen (polar day/night, white nights). */
  function polarText(ev, twilight) {
    if (twilight) return t(ev.always === "up" ? "noDarkness" : "noTwilight");
    return t(ev.always === "up" ? "neverSets" : "neverRises");
  }

  function timeCell(ev, cls) {
    const td = document.createElement("td");
    td.className = cls;
    if (ev.always) {
      td.classList.add("polar");
      td.textContent = polarText(ev, cls !== "c-sun");
      return td;
    }
    td.textContent = `${pad(ev.hh)}:${pad(ev.mm)}`;
    if (ev.dayOffset) {
      const sup = document.createElement("sup");
      sup.textContent = ev.dayOffset > 0 ? "*" : "†";
      td.append(sup);
    }
    if (ev.dst) td.classList.add("dst");
    return td;
  }

  function lengthCell(span) {
    const td = document.createElement("td");
    td.textContent = `${Math.floor(span.minutes / 60)}:${pad(span.minutes % 60)}`;
    if (span.always) td.title = t(span.always === "up" ? "sunUpAllDay" : "sunDownAllDay");
    return td;
  }

  function changeCell(span, base, isBase) {
    const td = document.createElement("td");
    if (isBase) return td;
    const diff = span.minutes - base.minutes;
    if (diff === 0) { td.textContent = t("same"); return td; }
    const a = Math.abs(diff);
    td.textContent = t(diff > 0 ? "longer" : "shorter", { t: `${pad(Math.floor(a / 60))}:${pad(a % 60)}` });
    td.className = diff > 0 ? "longer" : "shorter";
    return td;
  }

  function showStatus(text) {
    el.status.textContent = text;
    el.status.hidden = !text;
  }

  // ---------------- URL (shareable links) ----------------

  function updateUrl() {
    const p = state.place;
    const q = new URLSearchParams({ lat: p.lat.toFixed(5), lon: p.lon.toFixed(5), tz: p.tz });
    if (p.name) q.set("name", p.name);
    if (p.region) q.set("region", p.region);
    if (p.tzApprox) q.set("approx", "1");
    if (p.elev) q.set("elev", Math.round(p.elev));
    if (state.refDate) q.set("date", isoDate(state.refDate));
    if (state.langInUrl) q.set("lang", I18N.lang);
    history.replaceState(null, "", `?${q}${location.hash}`);
  }

  function placeFromUrl() {
    const q = new URLSearchParams(location.search);
    const lat = parseFloat(q.get("lat"));
    const lon = parseFloat(q.get("lon"));
    if (!isFinite(lat) || !isFinite(lon)) return null;
    let tz = q.get("tz");
    try { if (tz) S.offsetMinutes(Date.now(), tz); } catch { tz = null; }
    return { lat, lon, name: q.get("name"), region: q.get("region") || "", tz, tzApprox: q.get("approx") === "1",
      elev: Math.max(0, parseFloat(q.get("elev")) || 0) };
  }

  // ---------------- Helpers ----------------

  function parseCoords(s) {
    const m = s.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (!m) return null;
    const lat = +m[1], lon = +m[2];
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return { lat, lon };
  }

  function formatCoords(lat, lon) {
    return `${nf(Math.abs(lat), 4)}° ${I18N.cardinal(lat >= 0 ? 0 : 2)}, ${nf(Math.abs(lon), 4)}° ${I18N.cardinal(lon >= 0 ? 1 : 3)}`;
  }

  function formatOffset(min) {
    const s = min < 0 ? "−" : "+";
    const a = Math.abs(min);
    return `${s}${Math.floor(a / 60)}${a % 60 ? ":" + pad(a % 60) : ""}`;
  }

  const formatDate = (d) => I18N.dateShort(d);

  const isoDate = (d) => `${String(d.y).padStart(4, "0")}-${pad(d.m)}-${pad(d.d)}`;
  const sameDay = (a, b) => a.y === b.y && a.m === b.m && a.d === b.d;
  const pad = (n) => String(n).padStart(2, "0");
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;

  // ---------------- Language ----------------

  const langSel = $("lang");
  for (const [code, { name }] of Object.entries(I18N.LANGS)) langSel.add(new Option(name, code));
  state.langInUrl = new URLSearchParams(location.search).has("lang");

  function updateLegalLink() {
    $("legal-link").href = `${I18N.base}${I18N.lang === "en" ? "legal.html" : `legal.${I18N.lang}.html`}`;
  }

  // Each language has its own page: go there, keeping the place, day and section.
  langSel.addEventListener("change", () => {
    const lang = langSel.value;
    const q = new URLSearchParams(location.search);
    q.delete("lang");
    // The default place is named in each language: let the new page show it in its own words.
    if (state.place?.isDefault) for (const k of ["lat", "lon", "tz", "name", "region", "elev", "approx"]) q.delete(k);
    if (lang === "en") q.set("lang", "en"); // the root page would otherwise follow the browser's language
    location.href = `${I18N.pageUrl(lang)}${q.toString() ? "?" + q : ""}${location.hash}`;
  });

  // ---------------- Start ----------------

  I18N.ready.then(start);

  function start() {
  langSel.value = I18N.lang;
  updateLegalLink();

  const urlDate = new URLSearchParams(location.search).get("date");
  const dm = urlDate && urlDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dm) state.refDate = { y: +dm[1], m: +dm[2], d: +dm[3] };

  const fromUrl = placeFromUrl();
  if (fromUrl && fromUrl.tz) {
    setPlace(fromUrl);
    map.setView([fromUrl.lat, fromUrl.lon], 8);
  } else if (fromUrl) {
    map.setView([fromUrl.lat, fromUrl.lon], 8);
    pickPoint(fromUrl.lat, fromUrl.lon);
  } else {
    setPlace({ ...DEFAULT, ...defaultNames(), isDefault: true, tzApprox: false }, { pan: false });
  }
  if (window.countVisit) window.countVisit(I18N.lang); // visit.js
  }

})();
