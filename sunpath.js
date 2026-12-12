/*
 * Sun path diagram: the sky seen from above, horizon as the circle, zenith in
 * the centre, north up. Paths below the horizon are drawn just outside it.
 */
(function (root) {
  "use strict";
  const S = root.SunTimes;
  const NS = "http://www.w3.org/2000/svg";

  const t = (k, v) => root.I18N.t(k, v);
  const nf = (v, d = 0) => root.I18N.nf(v, d);
  const compass = (az) => root.I18N.compass(az);
  const cardinalAt = (az) => (az % 90 === 0 ? root.I18N.cardinal(az / 90) : null);

  const SIZE = 620;
  const C = SIZE / 2;
  const R = 236;             // horizon radius
  const MIN_ALT = -12;       // how far below the horizon paths are drawn
  const OBLIQUITY = 23.44;   // the sun's declination never leaves ±this
  const STEP = 4 * 60000;    // path sampling: every 4 minutes

  const rOf = (alt) => ((90 - alt) / 90) * R;
  const xy = (alt, az) => {
    const r = rOf(alt), a = (az * Math.PI) / 180;
    return [C + r * Math.sin(a), C - r * Math.cos(a)];
  };

  /** Skyline height (°) towards `az`, interpolated; h = Float32Array(360). */
  const skylineAt = (h, az) => {
    const a = ((az % 360) + 360) % 360, i = Math.floor(a), f = a - i;
    return h[i] * (1 - f) + h[(i + 1) % 360] * f;
  };
  /** SVG path: closed skyline at clip(h) plus the flat horizon circle (fill-rule evenodd fills the area between). */
  const skylineRing = (h, clip) => {
    let d = "";
    for (let az = 0; az <= 360; az++) {
      const [x, y] = xy(clip(h[az % 360]), az);
      d += `${az ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    }
    return d + `ZM${C - R},${C}A${R},${R} 0 1,0 ${C + R},${C}A${R},${R} 0 1,0 ${C - R},${C}Z`;
  };

  function node(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.append(e);
    return e;
  }
  function text(parent, x, y, str, cls, anchor = "middle") {
    const t = node("text", { x: x.toFixed(1), y: y.toFixed(1), class: cls, "text-anchor": anchor }, parent);
    t.textContent = str;
    return t;
  }

  // ---------- Annual variation: every sky point the sun can reach ----------

  let areaCache = { lat: null, url: "" };
  function annualArea(lat) {
    if (areaCache.lat === lat) return areaCache.url;
    const px = 2 * R * 2; // 2× resolution for smooth edges
    const cv = document.createElement("canvas");
    cv.width = cv.height = px;
    const ctx = cv.getContext("2d");
    const img = ctx.createImageData(px, px);
    const phi = (lat * Math.PI) / 180;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    const limit = Math.sin((OBLIQUITY * Math.PI) / 180);
    for (let j = 0; j < px; j++) {
      for (let i = 0; i < px; i++) {
        const dx = (i + 0.5) / (px / 2) - 1, dy = (j + 0.5) / (px / 2) - 1;
        const rr = Math.hypot(dx, dy);
        if (rr > 1) continue;
        const alt = (1 - rr) * (Math.PI / 2);
        const az = Math.atan2(dx, -dy);
        const sinDecl = sp * Math.sin(alt) + cp * Math.cos(alt) * Math.cos(az);
        if (Math.abs(sinDecl) <= limit) {
          const k = (j * px + i) * 4;
          img.data[k] = 255; img.data[k + 1] = 233; img.data[k + 2] = 138; img.data[k + 3] = 200;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    areaCache = { lat, url: cv.toDataURL() };
    return areaCache.url;
  }

  // ---------- One day's path ----------

  function samplesFor(date, lat, lon, tz) {
    const noonUtc = Date.UTC(date.y, date.m - 1, date.d, 12);
    const t0 = Date.UTC(date.y, date.m - 1, date.d) - S.offsetMinutes(noonUtc, tz) * 60000;
    const out = [];
    for (let t = t0; t <= t0 + 86400000; t += STEP) {
      const p = S.sunPosition(t, lat, lon);
      const lp = S.localParts(t, tz);
      out.push({ t, alt: p.alt, az: p.az, hh: lp.hh, mm: lp.mm, xy: xy(Math.max(p.alt, MIN_ALT - 1), p.az) });
    }
    return out;
  }

  function drawPath(g, samples, cls, floor = () => 0) {
    // Split into runs above / below the horizon (or a skyline below it); break where out of range.
    let run = [], kind = null;
    const flush = () => {
      if (run.length > 1) {
        node("polyline", {
          points: run.map((s) => s.xy.map((v) => v.toFixed(1)).join(",")).join(" "),
          class: `path ${cls} ${kind}`,
        }, g);
      }
      run = [];
    };
    for (const s of samples) {
      const k = s.alt >= floor(s.az) ? "above" : s.alt >= MIN_ALT ? "below" : null;
      if (k !== kind) {
        const last = run[run.length - 1];
        flush();
        if (last && k) run.push(last); // connect across the horizon
        kind = k;
      }
      if (k) run.push(s);
    }
    flush();
  }

  /** Hour dots (and optional labels) on full local hours. */
  function drawHours(g, samples, cls, labelEvery) {
    for (const s of samples) {
      if (s.mm !== 0 || s.alt < MIN_ALT) continue;
      node("circle", { cx: s.xy[0], cy: s.xy[1], r: s.alt >= 0 ? 3.5 : 2.5, class: `hour ${cls}` }, g);
      if (labelEvery && s.hh % labelEvery === 0 && s.alt >= 0) {
        const [x, y] = outward(s.xy, 13);
        text(g, x, y + 4, String(s.hh).padStart(2, "0"), "hour-label");
      }
    }
  }

  /** Point moved `d` px away from the centre. */
  function outward([x, y], d) {
    const dx = x - C, dy = y - C, l = Math.hypot(dx, dy) || 1;
    return [x + (dx / l) * d, y + (dy / l) * d];
  }

  // ---------- Analemma: the sun at the same time every day of the year ----------

  /**
   * minutes: time of day (local). useDst: follow summer-time clock changes;
   * otherwise standard time all year (the classic single figure 8).
   */
  function analemmaSamples(year, lat, lon, tz, minutes, useDst) {
    const std = Math.min(S.offsetMinutes(Date.UTC(year, 0, 1, 12), tz), S.offsetMinutes(Date.UTC(year, 6, 1, 12), tz));
    const out = [];
    let date = { y: year, m: 1, d: 1 };
    while (date.y === year) {
      const off = useDst ? S.offsetMinutes(Date.UTC(date.y, date.m - 1, date.d, 12), tz) : std;
      const t = Date.UTC(date.y, date.m - 1, date.d) + (minutes - off) * 60000;
      const p = S.sunPosition(t, lat, lon);
      out.push({ date, t, alt: p.alt, az: p.az, eot: S.solarPosition(t).eqTime, off });
      date = S.addDays(date, 1);
    }
    return out;
  }

  // ---------- Render ----------

  /**
   * opts: { lat, lon, tz, selected, today, paths: [{date, cls, label, labelEvery, info}], fmtTime(ms) }
   */
  function render(container, opts) {
    container.innerHTML = "";
    const svg = node("svg", { viewBox: `0 0 ${SIZE} ${SIZE}`, class: "sunpath-svg", role: "img",
      "aria-label": t("sunPathAria") }, container);
    // The diagram scales with the screen; --k keeps its labels readable when it gets small.
    const shown = svg.getBoundingClientRect().width || container.clientWidth || SIZE;
    svg.style.setProperty("--k", Math.min(1.6, Math.max(1, SIZE / shown)).toFixed(2));

    // Sky below and above the horizon.
    node("circle", { cx: C, cy: C, r: rOf(MIN_ALT), class: "sp-below" }, svg);
    node("circle", { cx: C, cy: C, r: R, class: "sp-sky" }, svg);
    node("image", { href: annualArea(opts.lat), x: C - R, y: C - R, width: 2 * R, height: 2 * R }, svg);
    // Where the skyline dips below the flat horizon (land falling away), sky is visible beyond the circle.
    if (opts.horizon && opts.horizon.h.some((v) => v < 0)) {
      node("path", { d: skylineRing(opts.horizon.h, (v) => Math.max(MIN_ALT, Math.min(0, v))), class: "sp-sky", "fill-rule": "evenodd" }, svg);
    }

    // Grid: altitude rings and azimuth spokes.
    const grid = node("g", { class: "sp-grid" }, svg);
    for (let a = 10; a < 90; a += 10) node("circle", { cx: C, cy: C, r: rOf(a) }, grid);
    for (let az = 0; az < 360; az += 30) {
      const [x, y] = xy(0, az);
      node("line", { x1: C, y1: C, x2: x, y2: y }, grid);
      const [lx, ly] = xy(MIN_ALT - 4.5, az);
      const name = cardinalAt(az);
      text(svg, lx, ly + 5, name || `${az}°`, name ? "sp-cardinal" : "sp-az");
    }
    node("circle", { cx: C, cy: C, r: R, class: "sp-horizon" }, svg);
    for (let a = 10; a < 90; a += 10) {
      const [x, y] = xy(a, 0);
      text(svg, x + 4, y - 3, `${a}°`, "sp-alt", "start");
    }

    // Paths, reference days first so the selected day is on top.
    const all = [];
    const paths = node("g", {}, svg);
    for (const p of opts.paths) {
      const samples = samplesFor(p.date, opts.lat, opts.lon, opts.tz);
      drawPath(paths, samples, p.cls, opts.horizon ? (az) => Math.min(0, skylineAt(opts.horizon.h, az)) : undefined);
      drawHours(paths, samples, p.cls, p.labelEvery);
      for (const s of samples) if (s.alt >= MIN_ALT) all.push({ s, p });

      // Sunrise / sunset markers with times.
      if (p.info && p.labelEvery) {
        for (const ev of [p.info.sunrise, p.info.sunset]) {
          if (ev.always) continue;
          const pos = S.sunPosition(ev.ms, opts.lat, opts.lon);
          const pt = xy(pos.alt, pos.az);
          node("rect", { x: pt[0] - 5, y: pt[1] - 5, width: 10, height: 10, rx: 2, class: `riseset ${p.cls}` }, paths);
          const [x, y] = outward(pt, -24); // inside the horizon, clear of the azimuth labels
          text(paths, x, y + 4, opts.fmtTime(ev), "riseset-label");
        }
      }
    }

    // Analemma for the chosen time of day.
    if (opts.analemma) {
      const a = opts.analemma;
      let run = [];
      const flush = () => {
        if (run.length > 1) node("polyline", { points: run.map((s) => s.xy.join(",")).join(" "), class: `analemma ${run.kind}` }, paths);
        run = [];
      };
      for (const s of a.samples) {
        const kind = s.alt >= 0 ? "above" : s.alt >= MIN_ALT ? "below" : null;
        const prev = run[run.length - 1];
        // Break where it leaves the drawn sky or jumps (summer-time change).
        if (!kind || (prev && (Math.abs(prev.off - s.off) > 0 || run.kind !== kind))) {
          const keep = prev && kind && prev.off === s.off ? prev : null;
          flush();
          if (keep) run.push(keep);
        }
        if (!kind) continue;
        s.xy = xy(s.alt, s.az).map((v) => +v.toFixed(1));
        run.kind = kind;
        run.push(s);
        all.push({ s: { ...s, hh: Math.floor(a.minutes / 60), mm: a.minutes % 60 }, p: { label: opts.fmtDate(s.date) } });
      }
      flush();
      const sel = a.samples.find((s) => s.date.m === opts.selected.m && s.date.d === opts.selected.d);
      if (sel && sel.alt >= MIN_ALT) {
        const [x, y] = xy(sel.alt, sel.az);
        node("circle", { cx: x, cy: y, r: 5.5, class: "analemma-sel" }, paths);
      }
    }

    // Terrain skyline: the ring between the flat horizon and the mountains, over the paths so hidden parts
    // look dimmed; then the skyline itself as a line, also where it dips below the flat horizon.
    if (opts.horizon) {
      const h = opts.horizon.h;
      const ring = node("path", { d: skylineRing(h, (v) => Math.max(0, v)), class: "sp-terrain", "fill-rule": "evenodd" }, svg);
      node("title", {}, ring).textContent = t("terrain");
      const pts = [];
      for (let az = 0; az <= 360; az++) pts.push(xy(Math.max(MIN_ALT, h[az % 360]), az).map((v) => v.toFixed(1)).join(","));
      node("polyline", { points: pts.join(" "), class: "sp-skyline" }, svg);
    }

    // Current sun position (only when the selected day is today).
    if (opts.now) {
      const pos = S.sunPosition(opts.now, opts.lat, opts.lon);
      if (pos.alt >= MIN_ALT) {
        const [x, y] = xy(pos.alt, pos.az);
        const sun = node("circle", { cx: x, cy: y, r: 9, class: "sp-now" }, svg);
        node("title", {}, sun).textContent =
          t("sunNowTitle", { alt: nf(pos.alt, 1), az: nf(pos.az), dir: compass(pos.az) });
      }
    }

    // Hover: nearest point on any path.
    const marker = node("circle", { r: 6, class: "sp-hover", visibility: "hidden" }, svg);
    const tip = document.createElement("div");
    tip.className = "chart-tip";
    tip.hidden = true;
    container.append(tip);

    svg.addEventListener("pointermove", (evt) => {
      const r = svg.getBoundingClientRect();
      const vx = ((evt.clientX - r.left) / r.width) * SIZE;
      const vy = ((evt.clientY - r.top) / r.height) * SIZE;
      let best = null, bd = 14 * 14;
      for (const it of all) {
        const d = (it.s.xy[0] - vx) ** 2 + (it.s.xy[1] - vy) ** 2;
        if (d < bd) { bd = d; best = it; }
      }
      if (!best) { tip.hidden = true; marker.setAttribute("visibility", "hidden"); return; }
      const { s, p } = best;
      marker.setAttribute("cx", s.xy[0]);
      marker.setAttribute("cy", s.xy[1]);
      marker.setAttribute("visibility", "visible");
      tip.innerHTML = "";
      const title = document.createElement("strong");
      title.textContent = `${p.label} · ${String(s.hh).padStart(2, "0")}:${String(s.mm).padStart(2, "0")}`;
      const l1 = document.createElement("div");
      l1.textContent = `${t("altitudeValue", { v: nf(s.alt, 1) })}${s.alt < 0 ? ` ${t("belowHorizon")}` : ""}`;
      const l2 = document.createElement("div");
      l2.textContent = t("azimuthValue", { v: nf(s.az), dir: compass(s.az) });
      tip.append(title, l1, l2);
      const cr = container.getBoundingClientRect();
      const px = evt.clientX - cr.left;
      tip.hidden = false;
      tip.style.left = `${px + 16 + tip.offsetWidth > cr.width ? px - tip.offsetWidth - 16 : px + 16}px`;
      tip.style.top = `${Math.max(0, evt.clientY - cr.top - tip.offsetHeight / 2)}px`;
    });
    svg.addEventListener("pointerleave", () => { tip.hidden = true; marker.setAttribute("visibility", "hidden"); });
  }

  // ---------- Analemma "camera view" ----------

  const vec = (alt, az) => {
    const a = alt * Math.PI / 180, z = az * Math.PI / 180;
    return [Math.cos(a) * Math.sin(z), Math.cos(a) * Math.cos(z), Math.sin(a)]; // east, north, up
  };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

  /**
   * The analemma as a camera pointed at it would see it (azimuthal equidistant
   * projection around the figure's centre, so shapes and angles stay true).
   * opts: { samples, minutes, lon, selected, fmtDate, horizon? }
   */
  function renderAnalemma(container, opts) {
    const VW = Math.round(Math.min(1000, Math.max(300, container.clientWidth || 520)));
    const VH = Math.round(Math.min(560, Math.max(260, VW * 0.75))), PAD = 34;
    container.innerHTML = "";
    const pts = opts.samples.filter((s) => s.alt >= MIN_ALT);
    if (!pts.length) {
      const p = document.createElement("p");
      p.className = "notes";
      p.textContent = t("analemmaBelow");
      container.append(p);
      return;
    }

    // Camera basis: centre of the figure, "up" towards the zenith.
    const c = norm(pts.reduce((acc, s) => { const v = vec(s.alt, s.az); return [acc[0] + v[0], acc[1] + v[1], acc[2] + v[2]]; }, [0, 0, 0]));
    const ref = Math.abs(c[2]) > 0.98 ? [0, 1, 0] : [0, 0, 1];
    const n = norm(ref.map((u, i) => u - dot(ref, c) * c[i]));
    const e = norm(cross(c, n)); // to the right
    const proj = (alt, az) => {
      const v = vec(alt, az);
      const d = dot(v, c);
      if (d < 0.05) return null; // behind the camera
      const th = Math.acos(Math.min(1, d)) * 180 / Math.PI;
      const ve = dot(v, e), vn = dot(v, n), r = Math.hypot(ve, vn) || 1;
      return [th * ve / r, th * vn / r];
    };

    // Scale: fit the figure with a margin, same scale on both axes.
    const P = pts.map((s) => proj(s.alt, s.az));
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    const minX = Math.min(...xs) - 4, maxX = Math.max(...xs) + 4, minY = Math.min(...ys) - 4, maxY = Math.max(...ys) + 4;
    const k = Math.min((VW - 2 * PAD) / (maxX - minX), (VH - 2 * PAD) / (maxY - minY));
    const ox = VW / 2 - k * (minX + maxX) / 2, oy = VH / 2 + k * (minY + maxY) / 2;
    const toV = (p) => [ox + k * p[0], oy - k * p[1]];
    const inView = ([x, y]) => x >= 0 && x <= VW && y >= 0 && y <= VH;

    const svg = node("svg", { viewBox: `0 0 ${VW} ${VH}`, class: "sunpath-svg analemma-svg", role: "img",
      "aria-label": t("analemmaAria") }, container);
    const clipId = `an-clip-${Math.random().toString(36).slice(2, 8)}`;
    const defs = node("defs", {}, svg);
    node("rect", { x: 0, y: 0, width: VW, height: VH, rx: 8 }, node("clipPath", { id: clipId }, defs));
    node("rect", { x: 0, y: 0, width: VW, height: VH, rx: 8, class: "an-sky" }, svg);
    const g = node("g", { "clip-path": `url(#${clipId})` }, svg);

    const curve = (fn, from, to, step) => {
      const out = [];
      for (let t = from; t <= to + 1e-9; t += step) {
        const p = proj(...fn(t));
        out.push(p ? toV(p) : null);
      }
      return out;
    };
    const drawCurve = (points, cls) => {
      let seg = [];
      const flush = () => { if (seg.length > 1) node("polyline", { points: seg.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" "), class: cls }, g); seg = []; };
      for (const p of points) { if (p) seg.push(p); else flush(); }
      flush();
    };

    // Ground below the horizon (with terrain, the skyline drawn further down is the ground).
    const horizon = curve((az) => [0, az], 0, 360, 1).filter(Boolean).sort((a, b) => a[0] - b[0]);
    if (horizon.length > 1 && !opts.horizon) {
      const pts2 = [[horizon[0][0], VH + 50], ...horizon, [horizon[horizon.length - 1][0], VH + 50]];
      node("polygon", { points: pts2.map((p) => p.join(",")).join(" "), class: "an-ground" }, g);
    }

    // Grid: altitude every 10°, azimuth every 10°, labelled at the view's edges.
    const labels = node("g", {}, svg);
    for (let alt = -10; alt <= 80; alt += 10) {
      const line = curve((az) => [alt, az], 0, 360, 1);
      drawCurve(line, alt === 0 ? "an-horizon" : "an-grid");
      const vis = line.filter((p) => p && inView(p));
      if (vis.length) {
        const left = vis.reduce((a, b) => (b[0] < a[0] ? b : a));
        if (left[1] > 12 && left[1] < VH - 12) {
          const t = node("text", { x: Math.max(4, left[0] + 4), y: left[1] - 4, class: "an-tick" }, labels);
          t.textContent = `${alt}°`;
        }
      }
    }
    for (let az = 0; az < 360; az += 10) {
      const line = curve((alt) => [alt, az], -20, 89, 1);
      drawCurve(line, "an-grid");
      const vis = line.filter((p) => p && inView(p));
      if (vis.length && az % 20 === 0) {
        const bottom = vis.reduce((a, b) => (b[1] > a[1] ? b : a));
        if (bottom[0] > 24 && bottom[0] < VW - 24) {
          const name = cardinalAt(az);
          const lbl = node("text", { x: bottom[0], y: Math.min(VH - 6, bottom[1] - 4), class: "an-tick", "text-anchor": "middle" }, labels);
          lbl.textContent = name ? `${az}° ${name}` : `${az}°`;
        }
      }
    }

    // The figure itself, broken at summer-time jumps.
    let seg = [];
    const flushSeg = () => { if (seg.length > 1) node("polyline", { points: seg.map((p) => p.join(",")).join(" "), class: "analemma above" }, g); seg = []; };
    let prevOff = null;
    const V = [];
    for (const s of opts.samples) {
      const p = s.alt >= MIN_ALT ? proj(s.alt, s.az) : null;
      if (!p || (prevOff !== null && s.off !== prevOff)) flushSeg();
      prevOff = s.off;
      if (!p) continue;
      const v = toV(p).map((x) => +x.toFixed(1));
      seg.push(v);
      V.push({ s, v });
    }
    flushSeg();

    // Terrain skyline, drawn over the figure (like on the sun path) so days behind the mountains look dimmed.
    const hz = opts.horizon;
    const skyAt = (az) => skylineAt(hz.h, az);
    if (hz) {
      const azC = Math.atan2(c[0], c[1]) * 180 / Math.PI; // direction the camera faces
      const line = [];
      for (let az = azC - 179; az <= azC + 179; az += 0.5) {
        const p = proj(skyAt(az), az);
        if (p) line.push(toV(p));
      }
      if (line.length > 1) {
        const poly = [[line[0][0], VH + 50], ...line, [line[line.length - 1][0], VH + 50]];
        const shape = node("polygon", { points: poly.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" "), class: "sp-terrain" }, g);
        node("title", {}, shape).textContent = t("terrain");
      }
    }

    // Month marks (1st of each month) with labels pushed away from the figure's centre.
    const cx = V.reduce((a, b) => a + b.v[0], 0) / V.length, cy = V.reduce((a, b) => a + b.v[1], 0) / V.length;
    const MONTHS = root.I18N.months();
    const sel = V.find(({ s }) => s.date.m === opts.selected.m && s.date.d === opts.selected.d);
    // Spots labels must avoid: placed labels, the selected-day dot.
    const taken = sel ? [[sel.v[0], sel.v[1] + 4]] : [];
    const free = ([x, y]) => taken.every(([tx, ty]) => Math.abs(tx - x) > 30 || Math.abs(ty - y) > 15);
    for (const { s, v } of V) {
      if (s.date.d !== 1) continue;
      node("circle", { cx: v[0], cy: v[1], r: 3.5, class: "an-month" }, g);
      const dx = v[0] - cx, dy = v[1] - cy, l = Math.hypot(dx, dy) || 1;
      // Try outward first, then sideways and inward; skip the label if nothing is free.
      const dirs = [[dx / l, dy / l], [1, 0], [-1, 0], [-dx / l, -dy / l], [0, -1], [0, 1]];
      const spot = dirs.map(([ux, uy]) => [v[0] + ux * 20, v[1] + uy * 16 + 4]).find(free);
      if (!spot) continue;
      taken.push(spot);
      const t = node("text", { x: spot[0], y: spot[1], class: "an-month-label", "text-anchor": "middle" }, g);
      t.textContent = MONTHS[s.date.m - 1];
    }
    if (sel) node("circle", { cx: sel.v[0], cy: sel.v[1], r: 6.5, class: "analemma-sel" }, g);

    // Hover: nearest day.
    const marker = node("circle", { r: 7, class: "sp-hover", visibility: "hidden" }, svg);
    const tip = document.createElement("div");
    tip.className = "chart-tip";
    tip.hidden = true;
    container.append(tip);
    svg.addEventListener("pointermove", (evt) => {
      const r = svg.getBoundingClientRect();
      const vx = ((evt.clientX - r.left) / r.width) * VW, vy = ((evt.clientY - r.top) / r.height) * VH;
      let best = null, bd = 16 * 16;
      for (const it of V) {
        const d = (it.v[0] - vx) ** 2 + (it.v[1] - vy) ** 2;
        if (d < bd) { bd = d; best = it; }
      }
      if (!best) { tip.hidden = true; marker.setAttribute("visibility", "hidden"); return; }
      const { s, v } = best;
      marker.setAttribute("cx", v[0]); marker.setAttribute("cy", v[1]); marker.setAttribute("visibility", "visible");
      // Sundial (true solar) time at that moment.
      const solar = ((opts.minutes - s.off + 4 * opts.lon + s.eot) % 1440 + 1440) % 1440;
      const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m % 60) % 60).padStart(2, "0")}`;
      tip.innerHTML = "";
      const title = document.createElement("strong");
      title.textContent = `${opts.fmtDate(s.date)} · ${hm(opts.minutes)}`;
      tip.append(title);
      for (const line of [
        `${t("altitudeValue", { v: nf(s.alt, 1) })}${s.alt < 0 ? ` ${t("belowHorizon")}` : ""}`,
        t("azimuthValue", { v: nf(s.az, 1), dir: compass(s.az) }),
        t("sundialTime", { t: hm(solar) }),
        t(s.eot >= 0 ? "sunAhead" : "sunBehind", { m: nf(Math.abs(s.eot), 1) }),
        ...(hz && s.alt < skyAt(s.az) ? [t("behindTerrain")] : []),
      ]) {
        const d = document.createElement("div");
        d.textContent = line;
        tip.append(d);
      }
      const cr = container.getBoundingClientRect();
      const px = evt.clientX - cr.left;
      tip.hidden = false;
      tip.style.left = `${px + 16 + tip.offsetWidth > cr.width ? px - tip.offsetWidth - 16 : px + 16}px`;
      tip.style.top = `${Math.max(0, evt.clientY - cr.top - tip.offsetHeight / 2)}px`;
    });
    svg.addEventListener("pointerleave", () => { tip.hidden = true; marker.setAttribute("visibility", "hidden"); });
  }


  root.SunPath = { render, compass, analemmaSamples, renderAnalemma };
})(globalThis);
