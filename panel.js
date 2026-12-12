/*
 * Solar panel: clear-sky sunlight on a tilted, oriented surface.
 * Sunlight on the panel = direct beam × cos(angle of incidence)
 *                       + sky diffuse × (1 + cos tilt) / 2       (isotropic sky)
 *                       + ground reflection × albedo × (1 − cos tilt) / 2
 */
(function (root) {
  "use strict";
  const S = root.SunTimes;
  const NS = "http://www.w3.org/2000/svg";
  const RAD = Math.PI / 180;
  const ALBEDO = 0.2;
  const STEP_MIN = 20; // sampling for yearly figures
  const t = (k, v) => root.I18N.t(k, v);
  const nf = (v, d = 0) => root.I18N.nf(v, d);

  // ---------- Physics ----------

  /** Sunlight (W/m²) on a panel from one clear-sky sample. */
  function onPanel(c, tilt, az) {
    if (c.ghi <= 0) return 0;
    const b = tilt * RAD, a = az * RAD;
    const z = (90 - c.alt) * RAD, sa = c.az * RAD;
    const cosAoi = Math.cos(z) * Math.cos(b) + Math.sin(z) * Math.sin(b) * Math.cos(sa - a);
    return c.dni * Math.max(0, cosAoi) + c.dhi * (1 + Math.cos(b)) / 2 + c.ghi * ALBEDO * (1 - Math.cos(b)) / 2;
  }

  /** Daylight samples of a whole year, in flat arrays for fast evaluation. */
  let cache = { key: "", data: null };
  function yearSamples(year, lat, lon, tz, elev, tl) {
    const key = [year, lat, lon, tz, elev, tl, S.horizonKey()].join("|");
    if (cache.key === key) return cache.data;
    const per = 1440 / STEP_MIN;
    const cap = 366 * per;
    const d = {
      cz: new Float64Array(cap), sz: new Float64Array(cap), cA: new Float64Array(cap), sA: new Float64Array(cap),
      dni: new Float64Array(cap), dhi: new Float64Array(cap), ghi: new Float64Array(cap),
      month: new Uint8Array(cap), hour: new Float32Array(cap), n: 0,
      daysInMonth: new Array(12).fill(0),
    };
    let date = { y: year, m: 1, d: 1 };
    while (date.y === year) {
      d.daysInMonth[date.m - 1]++;
      const off = S.offsetMinutes(Date.UTC(date.y, date.m - 1, date.d, 12), tz);
      const t0 = Date.UTC(date.y, date.m - 1, date.d) - off * 60000;
      for (let k = 0; k < per; k++) {
        const mins = (k + 0.5) * STEP_MIN;
        const c = S.clearSky(t0 + mins * 60000, lat, lon, elev, tl);
        if (c.ghi <= 0) continue;
        const i = d.n++;
        const z = (90 - c.alt) * RAD, sa = c.az * RAD;
        d.cz[i] = Math.cos(z); d.sz[i] = Math.sin(z); d.cA[i] = Math.cos(sa); d.sA[i] = Math.sin(sa);
        d.dni[i] = c.dni; d.dhi[i] = c.dhi; d.ghi[i] = c.ghi;
        d.month[i] = date.m - 1; d.hour[i] = mins / 60;
      }
      date = S.addDays(date, 1);
    }
    cache = { key, data: d };
    return d;
  }

  const inWindow = (h, win) => h >= win[0] && h < win[1];

  /** Monthly average kWh/m² per day on a panel (or flat / facing-sun with tilt=null). */
  function evaluate(d, tilt, az, win, kind = "panel") {
    const sums = new Array(12).fill(0);
    const cb = Math.cos(tilt * RAD), sb = Math.sin(tilt * RAD);
    const cAp = Math.cos(az * RAD), sAp = Math.sin(az * RAD);
    const diff = (1 + cb) / 2, refl = ALBEDO * (1 - cb) / 2;
    for (let i = 0; i < d.n; i++) {
      if (!inWindow(d.hour[i], win)) continue;
      let v;
      if (kind === "flat") v = d.ghi[i];
      else if (kind === "sun") v = d.dni[i] + d.dhi[i];
      else {
        const cosAoi = d.cz[i] * cb + d.sz[i] * sb * (d.cA[i] * cAp + d.sA[i] * sAp);
        v = d.dni[i] * (cosAoi > 0 ? cosAoi : 0) + d.dhi[i] * diff + d.ghi[i] * refl;
      }
      sums[d.month[i]] += v;
    }
    const toKwh = STEP_MIN / 60 / 1000;
    const monthly = sums.map((s, m) => (s * toKwh) / d.daysInMonth[m]);
    const year = sums.reduce((a, s) => a + s * toKwh, 0);
    return { monthly, year };
  }

  const OBJECTIVES = {
    year: (r) => r.year,
    steady: (r) => Math.min(...r.monthly),
  };

  /** Best tilt and direction for an objective: coarse grid, then a fine one. */
  function optimize(d, win, objective, lat) {
    const score = OBJECTIVES[objective];
    const facing = lat >= 0 ? 180 : 0;  // towards the equator
    let best = { tilt: 0, az: facing, s: -Infinity };
    const tryAt = (tilt, az) => {
      if (tilt < 0 || tilt > 90) return;
      const s = score(evaluate(d, tilt, ((az % 360) + 360) % 360, win));
      if (s > best.s + 1e-9) best = { tilt, az: ((az % 360) + 360) % 360, s };
    };
    for (let tilt = 0; tilt <= 90; tilt += 5) {
      for (let off = -90; off <= 90; off += 10) tryAt(tilt, facing + off);
    }
    const c = { ...best };
    for (let tilt = c.tilt - 5; tilt <= c.tilt + 5; tilt++) {
      for (let az = c.az - 10; az <= c.az + 10; az += 2) tryAt(tilt, az);
    }
    return { tilt: best.tilt, az: best.az };
  }

  // ---------- Charts ----------

  function node(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.append(e);
    return e;
  }
  function text(parent, x, y, str, cls, anchor = "start") {
    const t = node("text", { x, y, class: cls, "text-anchor": anchor }, parent);
    t.textContent = str;
    return t;
  }
  function niceStep(max) {
    for (const s of [0.5, 1, 2, 5, 10, 20, 50, 100, 200, 250, 500]) if (max / s <= 6) return s;
    return 1000;
  }

  function makeTip(el) {
    const tip = document.createElement("div");
    tip.className = "chart-tip";
    tip.hidden = true;
    el.append(tip);
    return {
      show(evt, title, rows) {
        tip.innerHTML = "";
        const t = document.createElement("strong");
        t.textContent = title;
        tip.append(t);
        for (const [cls, label, value] of rows) {
          const row = document.createElement("div");
          if (cls) row.innerHTML = `<i class="sw ${cls}"></i>`;
          row.append(label);
          const b = document.createElement("b");
          b.textContent = value;
          row.append(b);
          tip.append(row);
        }
        const cr = el.getBoundingClientRect();
        const px = evt.clientX - cr.left;
        tip.hidden = false;
        tip.style.left = `${px + 14 + tip.offsetWidth > cr.width ? px - tip.offsetWidth - 14 : px + 14}px`;
        tip.style.top = `${Math.max(0, evt.clientY - cr.top - tip.offsetHeight / 2)}px`;
      },
      hide() { tip.hidden = true; },
    };
  }

  // Drawn at the container's real width (1 unit = 1 px).
  let W = 600, H = 300;
  const M = { top: 14, right: 46, bottom: 28, left: 10 };
  let PW = W - M.left - M.right, PH = H - M.top - M.bottom;

  /** Monthly bars (panel) with flat and facing-sun lines for comparison. */
  function monthlyChart(el, panel, flat, sun) {
    const MONTHS = root.I18N.monthsFor(PW / 12);
    el.innerHTML = "";
    const svg = node("svg", { viewBox: `0 0 ${W} ${H}`, class: "year-chart", role: "img",
      "aria-label": t("monthlyAria") }, el);
    const max = Math.max(...sun, ...panel, 0.1);
    const step = niceStep(max);
    const top = Math.ceil(max / step) * step;
    const y = (v) => M.top + PH - (v / top) * PH;
    const bw = PW / 12;
    const cx = (m) => M.left + bw * (m + 0.5);

    const grid = node("g", { class: "grid" }, svg);
    for (let v = 0; v <= top + 1e-9; v += step) {
      node("line", { x1: M.left, x2: M.left + PW, y1: y(v), y2: y(v), class: v === 0 ? "base" : "minor" }, grid);
      text(svg, M.left + PW + 6, y(v) + 4, nf(v, Number.isInteger(v) ? 0 : 1), "tick");
    }
    panel.forEach((v, m) => {
      const h = Math.max(0, y(0) - y(v));
      node("path", { d: roundedTop(cx(m) - bw * 0.3, y(v), bw * 0.6, h, 4), class: "bar-panel" }, svg);
      text(svg, cx(m), H - 9, MONTHS[m], "tick", "middle");
    });
    for (const [vals, cls] of [[flat, "e-flat"], [sun, "e-sun"]]) {
      node("polyline", { points: vals.map((v, m) => `${cx(m)},${y(v)}`).join(" "), class: `energy-line ${cls}` }, svg);
      vals.forEach((v, m) => node("circle", { cx: cx(m), cy: y(v), r: 3.5, class: `energy-dot ${cls}` }, svg));
    }

    const tip = makeTip(el);
    const hl = node("rect", { y: M.top, height: PH, width: bw, class: "hover-band", visibility: "hidden" }, svg);
    svg.insertBefore(hl, svg.firstChild.nextSibling);
    for (let m = 0; m < 12; m++) {
      const r = node("rect", { x: M.left + bw * m, y: M.top, width: bw, height: PH, fill: "transparent" }, svg);
      r.addEventListener("pointermove", (evt) => {
        hl.setAttribute("x", M.left + bw * m);
        hl.setAttribute("visibility", "visible");
        tip.show(evt, t("monthAverage", { month: root.I18N.months()[m] }), [
          ["b-panel", t("panel"), `${nf(panel[m], 2)} ${t("unitKwh")}`],
          ["b-flat", t("flatSurface"), `${nf(flat[m], 2)} ${t("unitKwh")}`],
          ["b-track", t("facingSun"), `${nf(sun[m], 2)} ${t("unitKwh")}`],
        ]);
      });
      r.addEventListener("pointerleave", () => { tip.hide(); hl.setAttribute("visibility", "hidden"); });
    }
  }

  function roundedTop(x, y, w, h, r) {
    r = Math.min(r, h, w / 2);
    return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
  }

  /** The selected day, hour by hour: panel vs flat vs facing the sun. */
  function dayChart(el, opts, win) {
    const { date, lat, lon, tz, elev, tl, tilt, az } = opts;
    const off = S.offsetMinutes(Date.UTC(date.y, date.m - 1, date.d, 12), tz);
    const t0 = Date.UTC(date.y, date.m - 1, date.d) - off * 60000;
    const pts = [];
    let tot = { panel: 0, flat: 0, sun: 0 };
    for (let k = 0; k <= 144; k++) {
      const c = S.clearSky(t0 + k * 600000, lat, lon, elev, tl);
      const p = { h: k / 6, panel: onPanel(c, tilt, az), flat: c.ghi, sun: c.ghi > 0 ? c.dni + c.dhi : 0 };
      pts.push(p);
      if (k < 144 && inWindow(p.h, win)) for (const key in tot) tot[key] += p[key] / 6 / 1000;
    }

    el.innerHTML = "";
    const svg = node("svg", { viewBox: `0 0 ${W} ${H}`, class: "year-chart", role: "img",
      "aria-label": t("dayAria") }, el);
    const max = Math.max(100, ...pts.map((p) => Math.max(p.panel, p.sun)));
    const step = niceStep(max);
    const top = Math.ceil(max / step) * step;
    const x = (h) => M.left + (h / 24) * PW;
    const y = (v) => M.top + PH - (v / top) * PH;

    // Hours that don't count are shaded.
    if (win[0] > 0) node("rect", { x: x(0), y: M.top, width: x(win[0]) - x(0), height: PH, class: "off-hours" }, svg);
    if (win[1] < 24) node("rect", { x: x(win[1]), y: M.top, width: x(24) - x(win[1]), height: PH, class: "off-hours" }, svg);

    const grid = node("g", { class: "grid" }, svg);
    for (let v = 0; v <= top + 1e-9; v += step) {
      node("line", { x1: M.left, x2: M.left + PW, y1: y(v), y2: y(v), class: v === 0 ? "base" : "minor" }, grid);
      text(svg, M.left + PW + 6, y(v) + 4, nf(v), "tick");
    }
    for (let h = 0; h <= 24; h += 3) {
      node("line", { x1: x(h), x2: x(h), y1: M.top, y2: M.top + PH, class: "minor" }, grid);
      text(svg, x(h), H - 9, `${String(h).padStart(2, "0")}h`, "tick", "middle");
    }
    for (const [key, cls] of [["sun", "e-sun"], ["flat", "e-flat"], ["panel", "e-panel"]]) {
      node("polyline", { points: pts.map((p) => `${x(p.h).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" "), class: `energy-line ${cls}` }, svg);
    }

    const cross = node("line", { y1: M.top, y2: M.top + PH, class: "cross", visibility: "hidden" }, svg);
    const tip = makeTip(el);
    const hit = node("rect", { x: M.left, y: M.top, width: PW, height: PH, fill: "transparent" }, svg);
    hit.addEventListener("pointermove", (evt) => {
      const r = svg.getBoundingClientRect();
      const vx = ((evt.clientX - r.left) / r.width) * W;
      const k = Math.max(0, Math.min(144, Math.round(((vx - M.left) / PW) * 144)));
      const p = pts[k];
      cross.setAttribute("x1", x(p.h)); cross.setAttribute("x2", x(p.h));
      cross.setAttribute("visibility", "visible");
      const hh = Math.floor(p.h), mm = Math.round((p.h - hh) * 60);
      tip.show(evt, `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`, [
        ["b-panel", t("panel"), `${nf(p.panel)} ${t("unitW")}`],
        ["b-flat", t("flatSurface"), `${nf(p.flat)} ${t("unitW")}`],
        ["b-track", t("facingSun"), `${nf(p.sun)} ${t("unitW")}`],
      ]);
    });
    hit.addEventListener("pointerleave", () => { tip.hide(); cross.setAttribute("visibility", "hidden"); });
    return tot;
  }

  /**
   * opts: { year, date, lat, lon, tz, elev, tl, tilt, az, win:[from,to] }
   * Returns the figures for the stat tiles.
   */
  function render(monthlyEl, dayEl, opts) {
    W = Math.max(300, Math.round(monthlyEl.clientWidth || 600));
    H = Math.round(Math.min(300, Math.max(220, W * 0.5)));
    PW = W - M.left - M.right;
    PH = H - M.top - M.bottom;
    const d = yearSamples(opts.year, opts.lat, opts.lon, opts.tz, opts.elev, opts.tl);
    const panel = evaluate(d, opts.tilt, opts.az, opts.win);
    const flat = evaluate(d, 0, 0, opts.win, "flat");
    const sun = evaluate(d, 0, 0, opts.win, "sun");
    monthlyChart(monthlyEl, panel.monthly, flat.monthly, sun.monthly);
    const day = dayChart(dayEl, opts, opts.win);
    const lowest = panel.monthly.reduce((b, v, m) => (v < panel.monthly[b] ? m : b), 0);
    return { panel, flat, sun, day, lowest: { month: lowest, value: panel.monthly[lowest] } };
  }

  function best(opts, objective) {
    const d = yearSamples(opts.year, opts.lat, opts.lon, opts.tz, opts.elev, opts.tl);
    return optimize(d, opts.win, objective, opts.lat);
  }

  root.SolarPanel = { render, best, onPanel };
})(globalThis);
