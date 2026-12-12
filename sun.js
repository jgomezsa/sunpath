/*
 * Sun event calculations (NOAA solar position algorithm).
 * Accuracy: about ±1 minute for latitudes below ~72°.
 *
 * Works as a classic <script> (exposes globalThis.SunTimes) and can be
 * imported for its side effect in Deno/Node for testing.
 */
(function (root) {
  "use strict";

  const RAD = Math.PI / 180;
  const DEG = 180 / Math.PI;
  const MIN = 60000;
  const DAY = 86400000;

  // Altitude of the sun's centre at each event, in degrees.
  const ALT = {
    sunrise: -0.833, // upper limb on the horizon, with standard refraction
    civil: -6,       // dawn / dusk (civil twilight)
    nautical: -12,
    astronomical: -18,
  };

  /** Solar declination (deg) and equation of time (min) at a UTC instant. */
  function solarPosition(ms) {
    const jd = ms / DAY + 2440587.5;
    const T = (jd - 2451545) / 36525;

    const L0 = mod(280.46646 + T * (36000.76983 + T * 0.0003032), 360);
    const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);

    const Mr = M * RAD;
    const C =
      Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
      Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) +
      Math.sin(3 * Mr) * 0.000289;

    const omega = (125.04 - 1934.136 * T) * RAD;
    const lambda = (L0 + C - 0.00569 - 0.00478 * Math.sin(omega)) * RAD;

    const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
    const eps = (eps0 + 0.00256 * Math.cos(omega)) * RAD;

    const decl = Math.asin(Math.sin(eps) * Math.sin(lambda));

    const y = Math.tan(eps / 2) ** 2;
    const L0r = L0 * RAD;
    const eqTime =
      4 * DEG *
      (y * Math.sin(2 * L0r) -
        2 * e * Math.sin(Mr) +
        4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r) -
        0.5 * y * y * Math.sin(4 * L0r) -
        1.25 * e * e * Math.sin(2 * Mr));

    return { decl, eqTime };
  }

  /** UTC instant of solar noon for the UTC day starting at day0 (ms). */
  function solarNoon(day0, lon) {
    let t = day0 + (720 - 4 * lon) * MIN;
    for (let i = 0; i < 3; i++) {
      t = day0 + (720 - 4 * lon - solarPosition(t).eqTime) * MIN;
    }
    return t;
  }

  /**
   * Time when the sun crosses `alt` degrees, before (dir=-1) or after (dir=+1)
   * the given solar noon. Returns { ms } or { always: 'up' | 'down' }.
   */
  function crossing(noon, day0, lat, lon, alt, dir) {
    const phi = lat * RAD;
    const h0 = alt * RAD;
    let t = noon;
    for (let i = 0; i < 4; i++) {
      const { decl, eqTime } = solarPosition(t);
      const cosH = (Math.sin(h0) - Math.sin(phi) * Math.sin(decl)) / (Math.cos(phi) * Math.cos(decl));
      if (cosH > 1) return { always: "down" };
      if (cosH < -1) return { always: "up" };
      const H = Math.acos(cosH) * DEG; // degrees; 1° = 4 min
      const n = day0 + (720 - 4 * lon - eqTime) * MIN;
      t = n + dir * H * 4 * MIN;
    }
    return { ms: t };
  }

  /**
   * Sun position at a UTC instant: altitude above the horizon and azimuth
   * (degrees clockwise from north). Geometric, without refraction.
   */
  function sunPosition(ms, lat, lon) {
    const { decl, eqTime } = solarPosition(ms);
    const minutes = mod(ms / MIN, 1440);
    const ha = (mod(minutes + eqTime + 4 * lon, 1440) / 4 - 180) * RAD; // hour angle
    const phi = lat * RAD;
    const sinAlt = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(ha);
    const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt))) * DEG;
    const az = mod(
      Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) * DEG + 180,
      360,
    );
    return { alt, az, decl: decl * DEG };
  }

  /**
   * Clear-sky irradiance (W/m²) with the Ineichen–Perez model.
   *   ghi: global horizontal (what a flat surface receives)
   *   dni: direct normal (the beam, on a surface facing the sun)
   *   dhi: diffuse horizontal (light scattered by the sky)
   * elev: site elevation in metres. tl: Linke turbidity (2 very clean air … 5+ hazy).
   */
  function clearSky(ms, lat, lon, elev = 0, tl = 3) {
    const pos = sunPosition(ms, lat, lon);
    if (pos.alt <= 0) return { ghi: 0, dni: 0, dhi: 0, alt: pos.alt, az: pos.az };

    const cz = Math.sin(pos.alt * RAD);
    const zen = 90 - pos.alt;
    const amRel = 1 / (cz + 0.50572 * Math.pow(96.07995 - zen, -1.6364)); // Kasten & Young
    const pressure = Math.pow(1 - 2.25577e-5 * elev, 5.25588);              // relative to sea level
    const am = amRel * pressure;

    const doy = Math.floor(ms / DAY - Date.UTC(new Date(ms).getUTCFullYear(), 0, 0) / DAY);
    const i0 = 1367 * (1 + 0.033 * Math.cos((2 * Math.PI * doy) / 365)); // extraterrestrial

    const fh1 = Math.exp(-elev / 8000);
    const fh2 = Math.exp(-elev / 1250);
    const cg1 = 5.09e-5 * elev + 0.868;
    const cg2 = 3.92e-5 * elev + 0.0387;

    const ghi = Math.max(0, cg1 * i0 * cz * Math.exp(-cg2 * am * (fh1 + fh2 * (tl - 1))));
    const b = 0.664 + 0.163 / fh1;
    const dniA = b * i0 * Math.exp(-0.09 * am * (tl - 1));
    const dniB = (ghi * (1 - (0.1 - 0.2 * Math.exp(-tl)) / (0.1 + 0.882 / fh1))) / cz;
    const dni = Math.max(0, Math.min(dniA, dniB));
    const dhi = Math.max(0, ghi - dni * cz);
    if (!horizon) return { ghi, dni, dhi, alt: pos.alt, az: pos.az };
    // Terrain: the skyline hides part of the sky (less diffuse light) and, when the sun is behind it, the beam.
    const dhiT = dhi * horizon.svf;
    const hidden = pos.alt < horizonAt(pos.az) - refraction(horizonAt(pos.az));
    return { ghi: dhiT + (hidden ? 0 : dni * cz), dni: hidden ? 0 : dni, dhi: dhiT, alt: pos.alt, az: pos.az, hidden };
  }

  // ---------- Terrain horizon (optional; see horizon.js) ----------

  let horizon = null; // { h: Float32Array(360) degrees, svf, key } or null for a flat horizon

  function setHorizon(hz) { horizon = hz || null; }
  /** Part of every cache key that depends on the horizon. */
  function horizonKey() { return horizon ? horizon.key : ""; }

  /** Skyline height (degrees) towards azimuth `az`, interpolated between whole degrees. */
  function horizonAt(az) {
    const a = mod(az, 360), i = Math.floor(a), f = a - i;
    return horizon.h[i] * (1 - f) + horizon.h[(i + 1) % 360] * f;
  }

  /** Atmospheric refraction (degrees) for an apparent altitude, Bennett's formula. */
  function refraction(h) {
    h = Math.max(h, -4);
    return 1 / Math.tan((h + 7.31 / (h + 4.4)) * RAD) / 60;
  }

  /** Is the top of the sun's disc above the skyline? (Same rule as sunrise: −0.833° on a flat horizon.) */
  function sunAboveTerrain(ms, lat, lon) {
    const p = sunPosition(ms, lat, lon);
    const hz = horizonAt(p.az);
    return p.alt > hz - refraction(hz) - 0.2667;
  }

  /**
   * When the sun is above the terrain skyline on a local date.
   * Returns { periods: [{from, to}] (described events), minutes, first, last } or null without a horizon.
   * The sun can hide behind a peak and come back, so there may be several periods.
   */
  function terrainDay(date, lat, lon, tz) {
    if (!horizon) return null;
    const off = offsetMinutes(Date.UTC(date.y, date.m - 1, date.d, 12), tz);
    const t0 = Date.UTC(date.y, date.m - 1, date.d) - off * MIN;
    const t1 = Date.UTC(date.y, date.m - 1, date.d + 1) - offsetMinutes(Date.UTC(date.y, date.m - 1, date.d + 1, 12), tz) * MIN;
    const STEP = 3 * MIN;
    const edge = (a, b, upAtB) => { // bisection to ~10 s
      while (b - a > 10000) {
        const m = (a + b) / 2;
        if (sunAboveTerrain(m, lat, lon) === upAtB) b = m; else a = m;
      }
      return (a + b) / 2;
    };
    const periods = [];
    let start = sunAboveTerrain(t0, lat, lon) ? t0 : null;
    let prev = t0;
    for (let t = t0 + STEP; ; t += STEP) {
      const tt = Math.min(t, t1);
      const up = sunAboveTerrain(tt, lat, lon);
      if (up && start === null) start = edge(prev, tt, true);
      if (!up && start !== null) { periods.push([start, edge(prev, tt, false)]); start = null; }
      prev = tt;
      if (tt >= t1) break;
    }
    if (start !== null) periods.push([start, t1]);
    let minutes = 0;
    const out = periods.map(([a, b]) => {
      minutes += (b - a) / MIN;
      return { from: describe({ ms: a }, date, tz), to: describe({ ms: b }, date, tz), openStart: a === t0, openEnd: b === t1 };
    });
    return { periods: out, minutes: Math.round(minutes), first: out[0] || null, last: out[out.length - 1] || null };
  }

  // ---------- Time-zone helpers (Intl based) ----------

  const fmtCache = new Map();
  function formatter(tz) {
    let f = fmtCache.get(tz);
    if (!f) {
      f = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23",
      });
      fmtCache.set(tz, f);
    }
    return f;
  }

  /** Local wall-clock parts of a UTC instant in a time zone. */
  function localParts(ms, tz) {
    const p = {};
    for (const { type, value } of formatter(tz).formatToParts(new Date(ms))) p[type] = value;
    return { y: +p.year, m: +p.month, d: +p.day, hh: +p.hour % 24, mm: +p.minute };
  }

  /** UTC offset (minutes) of a time zone at an instant. */
  function offsetMinutes(ms, tz) {
    const t = Math.floor(ms / MIN) * MIN;
    const p = localParts(t, tz);
    return (Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm) - t) / MIN;
  }

  /** True when daylight saving time is in effect at that instant. */
  function isDst(ms, tz) {
    const y = new Date(ms).getUTCFullYear();
    const jan = offsetMinutes(Date.UTC(y, 0, 1), tz);
    const jul = offsetMinutes(Date.UTC(y, 6, 1), tz);
    if (jan === jul) return false;
    return offsetMinutes(ms, tz) > Math.min(jan, jul);
  }

  function today(tz) {
    const p = localParts(Date.now(), tz);
    return { y: p.y, m: p.m, d: p.d };
  }

  // ---------- Calendar helpers ----------

  function dayNumber(date) {
    return Date.UTC(date.y, date.m - 1, date.d) / DAY;
  }

  function addDays(date, n) {
    const dt = new Date(Date.UTC(date.y, date.m - 1, date.d + n));
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }

  function addMonths(date, n) {
    const first = new Date(Date.UTC(date.y, date.m - 1 + n, 1));
    const y = first.getUTCFullYear();
    const m = first.getUTCMonth() + 1;
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { y, m, d: Math.min(date.d, last) };
  }

  // ---------- Main API ----------

  /** Rounds to the minute and describes an event in local time. */
  function describe(result, date, tz) {
    if (result.always) return { always: result.always };
    const ms = Math.round(result.ms / MIN) * MIN;
    const p = localParts(ms, tz);
    return {
      ms,
      hh: p.hh,
      mm: p.mm,
      dayOffset: dayNumber(p) - dayNumber(date), // +1 = next day, -1 = previous day
      dst: isDst(ms, tz),
    };
  }

  /** Length in minutes between two described events, or polar state. */
  function span(a, b) {
    if (a.always || b.always) {
      const s = a.always || b.always;
      return { always: s, minutes: s === "up" ? 1440 : 0 };
    }
    return { minutes: Math.round((b.ms - a.ms) / MIN) };
  }

  /**
   * All events for a local calendar date at a location.
   * date: { y, m, d } in the location's time zone.
   */
  function dayInfo(date, lat, lon, tz) {
    // Find the solar noon that falls on this local date.
    let base = dayNumber(date) * DAY;
    let noon = solarNoon(base, lon);
    for (let i = 0; i < 2; i++) {
      const diff = dayNumber(localParts(noon, tz)) - dayNumber(date);
      if (diff === 0) break;
      base -= diff * DAY;
      noon = solarNoon(base, lon);
    }

    const ev = (alt, dir) => describe(crossing(noon, base, lat, lon, alt, dir), date, tz);
    const sunrise = ev(ALT.sunrise, -1);
    const sunset = ev(ALT.sunrise, +1);
    const dawn = ev(ALT.civil, -1);
    const dusk = ev(ALT.civil, +1);

    return {
      date,
      noon: describe({ ms: noon }, date, tz),
      sunrise, sunset, dawn, dusk,
      daylight: span(sunrise, sunset),
      twilight: span(dawn, dusk),
    };
  }

  function mod(a, n) {
    return ((a % n) + n) % n;
  }

  root.SunTimes = {
    dayInfo, solarPosition, sunPosition, clearSky, today, addDays, addMonths,
    localParts, offsetMinutes, isDst, ALT,
    setHorizon, horizonKey, horizonAt, terrainDay, sunAboveTerrain,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
