/*
 * Solar energy: clear-sky irradiance through a whole year.
 *  - Intensity map: day of year × local clock time, coloured by W/m² on a flat surface.
 *  - Daily energy: kWh/m² per day on a flat surface and on one that faces the sun.
 */
(function (root) {
  "use strict";
  const S = root.SunTimes;
  const NS = "http://www.w3.org/2000/svg";

  // Drawn at the container's real width (1 unit = 1 px).
  let W = 1000;
  const M = { top: 10, right: 44, bottom: 30, left: 12 };
  let PW = W - M.left - M.right;
  const clampN = (v, lo, hi) => Math.round(Math.min(hi, Math.max(lo, v)));

  const SLOTS = 144;            // 10-minute slots per day
  const SLOT_MS = 600000;
  const MAX_W = 1000;           // colour scale top (W/m²)
  const t = (k, v) => root.I18N.t(k, v);
  const nf = (v, d = 0) => root.I18N.nf(v, d);

  // Sequential warm ramp: pale (weak) → deep orange (strong).
  const RAMP = [[0, [255, 246, 214]], [0.3, [253, 210, 110]], [0.6, [245, 146, 40]], [0.85, [214, 90, 10]], [1, [150, 52, 4]]];
  function rampColor(v) {
    v = Math.max(0, Math.min(1, v));
    for (let i = 1; i < RAMP.length; i++) {
      if (v <= RAMP[i][0]) {
        const [a, ca] = RAMP[i - 1], [b, cb] = RAMP[i];
        const f = (v - a) / (b - a);
        return ca.map((c, k) => Math.round(c + (cb[k] - c) * f));
      }
    }
    return RAMP[RAMP.length - 1][1];
  }

  let cache = { key: "", data: null };

  function yearData(year, lat, lon, tz, elev, tl) {
    const key = [year, lat, lon, tz, elev, tl, S.horizonKey()].join("|");
    if (cache.key === key) return cache.data;

    const days = [];
    const ghi = new Float32Array(366 * SLOTS);
    const dni = new Float32Array(366 * SLOTS);
    let date = { y: year, m: 1, d: 1 };
    let totalFlat = 0, totalSun = 0;
    while (date.y === year) {
      const i = days.length;
      const off = S.offsetMinutes(Date.UTC(date.y, date.m - 1, date.d, 12), tz);
      const t0 = Date.UTC(date.y, date.m - 1, date.d) - off * 60000; // local midnight
      let flat = 0, sun = 0, peak = 0, peakSlot = 0;
      for (let k = 0; k < SLOTS; k++) {
        const c = S.clearSky(t0 + (k + 0.5) * SLOT_MS, lat, lon, elev, tl);
        ghi[i * SLOTS + k] = c.ghi;
        dni[i * SLOTS + k] = c.dni;
        flat += c.ghi;
        sun += c.dni + c.dhi;
        if (c.ghi > peak) { peak = c.ghi; peakSlot = k; }
      }
      const toKwh = SLOT_MS / 3600000 / 1000;
      days.push({ date, flat: flat * toKwh, sun: sun * toKwh, peak, peakSlot });
      totalFlat += flat * toKwh;
      totalSun += sun * toKwh;
      date = S.addDays(date, 1);
    }
    cache = { key, data: { days, ghi, dni, totalFlat, totalSun } };
    return cache.data;
  }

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

  const slotTime = (k) => `${String(Math.floor(k / 6)).padStart(2, "0")}:${String((k % 6) * 10).padStart(2, "0")}`;

  /** Shared x axis: month separators and names. */
  function monthAxis(svg, grid, year, n, x, top, bottom, labelY) {
    const MONTHS = root.I18N.monthsFor(PW / 12);
    for (let m = 0; m < 12; m++) {
      const start = (Date.UTC(year, m, 1) - Date.UTC(year, 0, 1)) / 86400000;
      const end = m === 11 ? n : (Date.UTC(year, m + 1, 1) - Date.UTC(year, 0, 1)) / 86400000;
      if (m > 0) node("line", { x1: x(start), x2: x(start), y1: top, y2: bottom, class: "minor" }, grid);
      text(svg, x((start + end) / 2), labelY, MONTHS[m], "tick", "middle");
    }
  }

  /**
   * opts: { year, lat, lon, tz, elev, tl, selected, today, onSelect(date), fmtDate(date) }
   * Returns the numbers for the stat tiles.
   */
  function render(heatEl, dailyEl, opts) {
    W = Math.max(300, Math.round(heatEl.clientWidth || 1000));
    PW = W - M.left - M.right;
    const data = yearData(opts.year, opts.lat, opts.lon, opts.tz, opts.elev, opts.tl);
    const n = data.days.length;
    const x = (i) => M.left + (i / n) * PW;
    const selIdx = opts.selected.y === opts.year
      ? Math.round((Date.UTC(opts.selected.y, opts.selected.m - 1, opts.selected.d) - Date.UTC(opts.year, 0, 1)) / 86400000)
      : -1;
    const todayIdx = opts.today.y === opts.year
      ? Math.round((Date.UTC(opts.today.y, opts.today.m - 1, opts.today.d) - Date.UTC(opts.year, 0, 1)) / 86400000)
      : -1;

    const charts = [];

    // ---------- Intensity map ----------
    {
      const H = clampN(W * 0.3, 220, 330), PH = H - M.top - M.bottom;
      const y = (hours) => M.top + PH - (hours / 24) * PH;
      heatEl.innerHTML = "";
      const svg = node("svg", { viewBox: `0 0 ${W} ${H}`, class: "year-chart", role: "img",
        "aria-label": t("intensityAria") }, heatEl);
      node("rect", { x: M.left, y: M.top, width: PW, height: PH, class: "heat-bg" }, svg);

      const cv = document.createElement("canvas");
      cv.width = n; cv.height = SLOTS;
      const ctx = cv.getContext("2d");
      const img = ctx.createImageData(n, SLOTS);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < SLOTS; k++) {
          const v = data.ghi[i * SLOTS + k];
          if (v <= 0) continue;
          const [r, g, b] = rampColor(v / MAX_W);
          const p = ((SLOTS - 1 - k) * n + i) * 4;
          img.data[p] = r; img.data[p + 1] = g; img.data[p + 2] = b; img.data[p + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      node("image", { href: cv.toDataURL(), x: M.left, y: M.top, width: PW, height: PH,
        preserveAspectRatio: "none", style: "image-rendering: pixelated" }, svg);

      const grid = node("g", { class: "grid" }, svg);
      for (let h = 0; h <= 24; h += 2) {
        node("line", { x1: M.left, x2: M.left + PW, y1: y(h), y2: y(h), class: h % 6 ? "minor" : "major" }, grid);
        text(svg, M.left + PW + 6, y(h) + 4, `${String(h).padStart(2, "0")}:00`, "tick");
      }
      monthAxis(svg, grid, opts.year, n, x, M.top, M.top + PH, H - 10);
      charts.push({ svg, el: heatEl, top: M.top, bottom: M.top + PH, slotAt: (vy) => Math.floor(((M.top + PH - vy) / PH) * SLOTS) });
    }

    // ---------- Daily energy ----------
    {
      const H = clampN(W * 0.24, 190, 260), PH = H - M.top - M.bottom;
      const maxV = Math.max(2, Math.ceil(Math.max(...data.days.map((d) => d.sun)) / 2) * 2);
      const y = (v) => M.top + PH - (v / maxV) * PH;
      dailyEl.innerHTML = "";
      const svg = node("svg", { viewBox: `0 0 ${W} ${H}`, class: "year-chart", role: "img",
        "aria-label": t("energyAria") }, dailyEl);
      const grid = node("g", { class: "grid" }, svg);
      for (let v = 0; v <= maxV; v += 2) {
        node("line", { x1: M.left, x2: M.left + PW, y1: y(v), y2: y(v), class: v === 0 ? "base" : "minor" }, grid);
        text(svg, M.left + PW + 6, y(v) + 4, String(v), "tick");
      }
      monthAxis(svg, grid, opts.year, n, x, M.top, M.top + PH, H - 10);

      const line = (key) => data.days.map((d, i) => `${x(i + 0.5).toFixed(1)},${y(d[key]).toFixed(1)}`).join(" ");
      node("polygon", { points: `${x(0.5)},${y(0)} ${line("flat")} ${x(n - 0.5)},${y(0)}`, class: "energy-area" }, svg);
      node("polyline", { points: line("sun"), class: "energy-line e-sun" }, svg);
      node("polyline", { points: line("flat"), class: "energy-line e-flat" }, svg);

      // Direct labels near the start of each line.
      const li = Math.round(n * 0.04);
      text(svg, x(li), y(data.days[li].sun) - 8, t("facingSun"), "series-label");
      text(svg, x(li), y(data.days[li].flat) - 8, t("flatSurface"), "series-label");

      charts.push({ svg, el: dailyEl, top: M.top, bottom: M.top + PH, slotAt: null, y });
    }

    // ---------- Markers, hover and click (shared by both charts) ----------
    for (const c of charts) {
      if (todayIdx >= 0) node("line", { x1: x(todayIdx + 0.5), x2: x(todayIdx + 0.5), y1: c.top, y2: c.bottom, class: "today" }, c.svg);
      if (selIdx >= 0) node("line", { x1: x(selIdx + 0.5), x2: x(selIdx + 0.5), y1: c.top - 6, y2: c.bottom, class: "selected" }, c.svg);
      c.cross = node("line", { y1: c.top, y2: c.bottom, class: "cross", visibility: "hidden" }, c.svg);
      if (!c.slotAt) {
        c.dotFlat = node("circle", { r: 4.5, class: "energy-dot e-flat", visibility: "hidden" }, c.svg);
        c.dotSun = node("circle", { r: 4.5, class: "energy-dot e-sun", visibility: "hidden" }, c.svg);
      }
      c.hit = node("rect", { x: M.left, y: c.top, width: PW, height: c.bottom - c.top, fill: "transparent", style: "cursor:pointer" }, c.svg);
      c.tip = document.createElement("div");
      c.tip.className = "chart-tip";
      c.tip.hidden = true;
      c.el.append(c.tip);
    }

    const pointer = (c, evt) => {
      const r = c.svg.getBoundingClientRect();
      const vb = c.svg.viewBox.baseVal;
      return [((evt.clientX - r.left) / r.width) * vb.width, ((evt.clientY - r.top) / r.height) * vb.height];
    };
    const dayAt = (vx) => Math.max(0, Math.min(n - 1, Math.floor(((vx - M.left) / PW) * n)));

    for (const c of charts) {
      c.hit.addEventListener("pointermove", (evt) => {
        const [vx, vy] = pointer(c, evt);
        const i = dayAt(vx);
        const d = data.days[i];
        for (const o of charts) {
          o.cross.setAttribute("x1", x(i + 0.5));
          o.cross.setAttribute("x2", x(i + 0.5));
          o.cross.setAttribute("visibility", "visible");
        }
        const tip = c.tip;
        tip.innerHTML = "";
        const add = (label, value) => {
          const row = document.createElement("div");
          row.append(label);
          const b = document.createElement("b");
          b.textContent = value;
          row.append(b);
          tip.append(row);
        };
        const title = document.createElement("strong");
        title.textContent = opts.fmtDate(d.date);
        tip.append(title);
        if (c.slotAt) {
          const k = Math.max(0, Math.min(SLOTS - 1, c.slotAt(vy)));
          const g = data.ghi[i * SLOTS + k];
          add(t("atClock", { t: slotTime(k) }), g > 0 ? `${nf(g)} ${t("unitW")}` : t("sunDown"));
          if (g > 0) add(t("directBeam"), `${nf(data.dni[i * SLOTS + k])} ${t("unitW")}`);
        } else {
          c.dotFlat.setAttribute("cx", x(i + 0.5)); c.dotFlat.setAttribute("cy", c.y(d.flat));
          c.dotSun.setAttribute("cx", x(i + 0.5)); c.dotSun.setAttribute("cy", c.y(d.sun));
          c.dotFlat.setAttribute("visibility", "visible");
          c.dotSun.setAttribute("visibility", "visible");
        }
        add(t("flatSurface"), `${nf(d.flat, 2)} ${t("unitKwh")}`);
        add(t("facingSun"), `${nf(d.sun, 2)} ${t("unitKwh")}`);
        if (d.peak > 0) add(t("peak"), t("peakAt", { w: nf(d.peak), t: slotTime(d.peakSlot) }));

        const cr = c.el.getBoundingClientRect();
        const px = evt.clientX - cr.left;
        tip.hidden = false;
        tip.style.left = `${px + 14 + tip.offsetWidth > cr.width ? px - tip.offsetWidth - 14 : px + 14}px`;
        tip.style.top = `${Math.max(0, evt.clientY - cr.top - tip.offsetHeight / 2)}px`;
      });
      c.hit.addEventListener("pointerleave", () => {
        for (const o of charts) {
          o.cross.setAttribute("visibility", "hidden");
          o.tip.hidden = true;
          o.dotFlat?.setAttribute("visibility", "hidden");
          o.dotSun?.setAttribute("visibility", "hidden");
        }
      });
      c.hit.addEventListener("click", (evt) => opts.onSelect(data.days[dayAt(pointer(c, evt)[0])].date));
    }

    const sel = selIdx >= 0 ? data.days[selIdx] : null;
    return {
      day: sel && { flat: sel.flat, sun: sel.sun, peak: sel.peak, peakTime: slotTime(sel.peakSlot) },
      year: { flat: data.totalFlat, sun: data.totalSun },
    };
  }

  root.SolarChart = { render, rampColor, MAX_W };
})(globalThis);
