/*
 * Year graph: night, dawn, daylight and dusk for every day of a year,
 * in local clock time (so daylight-saving jumps show as steps).
 */
(function (root) {
  "use strict";
  const S = root.SunTimes;
  const NS = "http://www.w3.org/2000/svg";

  // Drawn at the container's real width (1 unit = 1 px) so text keeps its size on any screen.
  let W = 1000, H = 420;
  const M = { top: 12, right: 44, bottom: 30, left: 12 };
  let PW = W - M.left - M.right;
  let PH = H - M.top - M.bottom;
  const clampN = (v, lo, hi) => Math.round(Math.min(hi, Math.max(lo, v)));

  const t = (k, v) => root.I18N.t(k, v);
  const BANDS = ["dawn", "sun", "dusk"];

  let cache = { key: "", days: null };

  /** Daily data for one year; cached per place and year. */
  function yearData(year, lat, lon, tz) {
    const key = [year, lat, lon, tz, S.horizonKey()].join("|");
    if (cache.key === key) return cache.days;
    const days = [];
    let date = { y: year, m: 1, d: 1 };
    while (date.y === year) {
      const info = S.dayInfo(date, lat, lon, tz);
      const terrain = S.terrainDay(date, lat, lon, tz);
      const bands = bandsFor(info);
      if (terrain) {
        // Morning, evening and any midday shade as separate bands, so each is drawn as one smooth shape.
        // Shade: daylight with the sun behind the terrain. Extra: sun above a skyline that dips below
        // the flat horizon (higher than the land around), before sunrise or after sunset.
        const up = terrain.periods.flatMap((p) => pieces(p.openStart ? 0 : hours(p.from), p.openEnd ? 24 : hours(p.to)));
        const split = (list, name) => {
          bands[name + "A"] = list.slice(0, 1);
          bands[name + "B"] = list.length > 1 ? list.slice(-1) : [];
          bands[name + "M"] = list.slice(1, -1);
        };
        split(subtract(bands.sun, up), "shade");
        split(subtract(up, bands.sun), "extra");
      }
      days.push({ info, bands, terrain });
      date = S.addDays(date, 1);
    }
    cache = { key, days };
    return days;
  }

  const hours = (e) => e.hh + e.mm / 60 + 24 * e.dayOffset;

  /** Split [a, b] (hours, may cross midnight) into pieces inside [0, 24]. */
  function pieces(a, b) {
    if (b < a) b += 24;
    const out = [];
    for (const shift of [-24, 0, 24]) {
      const lo = Math.max(0, a + shift), hi = Math.min(24, b + shift);
      if (hi > lo) out.push([lo, hi]);
    }
    return out;
  }

  /** For one day: list of [from, to] hour intervals per band. */
  function bandsFor(i) {
    const b = { dawn: [], sun: [], dusk: [] };
    const { sunrise: r, sunset: s, dawn: d, dusk: k, noon: n } = i;

    if (r.always === "up") { b.sun.push([0, 24]); return b; }

    if (r.always === "down") {                    // polar night: twilight around noon, if any
      if (!d.always) b.dawn.push(...pieces(hours(d), hours(n)));
      if (!k.always) b.dusk.push(...pieces(hours(n), hours(k)));
      return b;
    }

    b.sun.push(...pieces(hours(r), hours(s)));
    // White nights: when twilight never ends, it runs to/from solar midnight.
    // Morning and evening can differ on the day it starts or ends.
    const mid = (hours(s) + hours(r) + 24) / 2;
    b.dawn.push(...pieces(d.always ? mid : hours(d), hours(r)));
    b.dusk.push(...pieces(hours(s), k.always ? mid : hours(k)));
    return b;
  }

  /** Intervals of `a` not covered by any interval of `b` (hours); slivers under a minute are dropped. */
  function subtract(a, b) {
    let out = a.map((iv) => [...iv]);
    for (const [c, d] of b) {
      out = out.flatMap(([lo, hi]) => {
        if (d <= lo || c >= hi) return [[lo, hi]];
        const parts = [];
        if (c > lo) parts.push([lo, c]);
        if (d < hi) parts.push([d, hi]);
        return parts;
      });
    }
    return out.filter(([lo, hi]) => hi - lo > 1 / 60);
  }

  const x = (dayIndex, n) => M.left + (dayIndex / n) * PW;
  const y = (h) => M.top + PH - (h / 24) * PH;

  function node(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.append(e);
    return e;
  }

  /**
   * Draw one band. Runs of days with a single, continuous interval become a
   * smooth polygon; anything else (polar edges, midnight wrap) becomes columns.
   */
  function drawBand(g, days, band, cls = `b-${band}`) {
    const n = days.length;
    let run = [];
    const flush = () => {
      if (!run.length) return;
      const top = [], bottom = [];
      run.forEach(({ i, iv }, k) => {
        const xs = k === 0 ? [x(i, n)] : [];
        xs.push(x(i + 0.5, n));
        if (k === run.length - 1) xs.push(x(i + 1, n));
        for (const xx of xs) { top.push(`${xx.toFixed(1)},${y(iv[1]).toFixed(1)}`); bottom.push(`${xx.toFixed(1)},${y(iv[0]).toFixed(1)}`); }
      });
      node("polygon", { points: top.concat(bottom.reverse()).join(" "), class: cls }, g);
      run = [];
    };

    days.forEach((d, i) => {
      const ivs = d.bands[band];
      if (ivs.length === 1) {
        const prev = run[run.length - 1];
        // Break the run at daylight-saving jumps so they show as clean steps.
        if (prev && (Math.abs(prev.iv[0] - ivs[0][0]) > 0.5 || Math.abs(prev.iv[1] - ivs[0][1]) > 0.5)) flush();
        run.push({ i, iv: ivs[0] });
      } else {
        flush();
        for (const [lo, hi] of ivs) {
          node("rect", { x: x(i, n), y: y(hi), width: PW / n + 0.4, height: y(lo) - y(hi), class: cls }, g);
        }
      }
    });
    flush();
  }

  /**
   * Render into `container`.
   * opts: { year, lat, lon, tz, selected:{y,m,d}, today:{y,m,d}, onSelect(date), fmt(event) }
   */
  function render(container, opts) {
    W = Math.max(300, Math.round(container.clientWidth || 1000));
    H = clampN(W * 0.42, 260, 420);
    PW = W - M.left - M.right;
    PH = H - M.top - M.bottom;
    const days = yearData(opts.year, opts.lat, opts.lon, opts.tz);
    const n = days.length;
    container.innerHTML = "";

    const svg = node("svg", { viewBox: `0 0 ${W} ${H}`, class: "year-chart", role: "img",
      "aria-label": t("yearGraphAria") }, container);

    node("rect", { x: M.left, y: M.top, width: PW, height: PH, class: "b-night" }, svg);
    const bands = node("g", {}, svg);
    for (const b of BANDS) drawBand(bands, days, b);
    if (days[0].terrain) {
      for (const b of ["extraA", "extraB", "extraM"]) drawBand(bands, days, b, "b-sun");
      for (const b of ["shadeA", "shadeB", "shadeM"]) drawBand(bands, days, b, "b-shade");
    }

    // Grid: hours (every 1 h, labelled every 2 h) and month starts.
    const grid = node("g", { class: "grid" }, svg);
    for (let h = 0; h <= 24; h++) {
      node("line", { x1: M.left, x2: M.left + PW, y1: y(h), y2: y(h), class: h % 6 ? "minor" : "major" }, grid);
      if (h % 2 === 0) {
        const t = node("text", { x: M.left + PW + 6, y: y(h) + 4, class: "tick" }, svg);
        t.textContent = `${String(h).padStart(2, "0")}:00`;
      }
    }
    const MONTHS = root.I18N.monthsFor(PW / 12);
    for (let m = 0; m < 12; m++) {
      const start = dayIndex({ y: opts.year, m: m + 1, d: 1 }, opts.year);
      const end = m === 11 ? n : dayIndex({ y: opts.year, m: m + 2, d: 1 }, opts.year);
      if (m > 0) node("line", { x1: x(start, n), x2: x(start, n), y1: M.top, y2: M.top + PH, class: "minor" }, grid);
      const t = node("text", { x: x((start + end) / 2, n), y: H - 10, class: "tick", "text-anchor": "middle" }, svg);
      t.textContent = MONTHS[m];
    }

    // Today and selected-day markers.
    if (opts.today.y === opts.year) {
      const i = dayIndex(opts.today, opts.year) + 0.5;
      node("line", { x1: x(i, n), x2: x(i, n), y1: M.top, y2: M.top + PH, class: "today" }, svg);
    }
    if (opts.selected.y === opts.year) {
      const i = dayIndex(opts.selected, opts.year) + 0.5;
      node("line", { x1: x(i, n), x2: x(i, n), y1: M.top - 6, y2: M.top + PH, class: "selected" }, svg);
    }

    // Hover crosshair + tooltip; click to choose the day.
    const cross = node("line", { y1: M.top, y2: M.top + PH, class: "cross", visibility: "hidden" }, svg);
    const hit = node("rect", { x: M.left, y: M.top, width: PW, height: PH, fill: "transparent", style: "cursor:pointer" }, svg);
    const tip = document.createElement("div");
    tip.className = "chart-tip";
    tip.hidden = true;
    container.append(tip);

    const dayAt = (evt) => {
      const r = svg.getBoundingClientRect();
      const vx = ((evt.clientX - r.left) / r.width) * W;
      return Math.max(0, Math.min(n - 1, Math.floor(((vx - M.left) / PW) * n)));
    };

    hit.addEventListener("pointermove", (evt) => {
      const i = dayAt(evt);
      const d = days[i].info;
      cross.setAttribute("x1", x(i + 0.5, n));
      cross.setAttribute("x2", x(i + 0.5, n));
      cross.setAttribute("visibility", "visible");
      tip.innerHTML = "";
      const title = document.createElement("strong");
      title.textContent = opts.fmtDate(d.date);
      tip.append(title);
      for (const [label, ev, cls] of [[t("dawn"), d.dawn, "dawn"], [t("sunrise"), d.sunrise, "sun"], [t("sunset"), d.sunset, "sun"], [t("dusk"), d.dusk, "dusk"]]) {
        const row = document.createElement("div");
        row.innerHTML = `<i class="sw b-${cls}"></i>`;
        row.append(`${label} `);
        const b = document.createElement("b");
        b.textContent = opts.fmt(ev, cls);
        row.append(b);
        tip.append(row);
      }
      if (days[i].terrain) {
        const row = document.createElement("div");
        row.innerHTML = `<i class="sw b-shade"></i>`;
        row.append(`${t("terrainOver")} `);
        const b = document.createElement("b");
        b.textContent = opts.fmtTerrain(days[i].terrain);
        row.append(b);
        tip.append(row);
      }
      const len = document.createElement("div");
      len.textContent = `${t("daylight")} ${t("hoursMinutes", { h: Math.floor(d.daylight.minutes / 60), m: String(d.daylight.minutes % 60).padStart(2, "0") })}`;
      tip.append(len);

      const cr = container.getBoundingClientRect();
      const px = evt.clientX - cr.left;
      tip.hidden = false;
      tip.style.left = `${px + 14 + tip.offsetWidth > cr.width ? px - tip.offsetWidth - 14 : px + 14}px`;
      tip.style.top = `${Math.max(0, evt.clientY - cr.top - tip.offsetHeight / 2)}px`;
    });
    hit.addEventListener("pointerleave", () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); });
    hit.addEventListener("click", (evt) => opts.onSelect(days[dayAt(evt)].info.date));

    return { dayOfYear: opts.selected.y === opts.year ? dayIndex(opts.selected, opts.year) + 1 : null, daysInYear: n };
  }

  function dayIndex(date, year) {
    return Math.round((Date.UTC(date.y, date.m - 1, date.d) - Date.UTC(year, 0, 1)) / 86400000);
  }

  root.SunChart = { render };
})(globalThis);
