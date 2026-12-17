/*
 * Terrain horizon: how high the skyline (mountains, hills) rises in every direction.
 * Elevation comes from the free "Terrain Tiles" on AWS Open Data (Terrarium PNG encoding,
 * elevation = R·256 + G + B/256 − 32768 m). The PNGs are decoded here, not through a canvas:
 * some browsers add noise to canvas pixel reads (anti-fingerprinting), which would ruin the heights.
 *
 * compute(lat, lon) → { h: Float32Array(360) (degrees above the flat horizon, per whole azimuth),
 *                       max, maxAz, svf (visible fraction of the sky dome), key }
 * Rays go out to 40 km: zoom 11 (≈ 40–75 m cells) within 8 km, zoom 9 beyond. Earth curvature and
 * standard refraction (k = 0.13) are included; the observer stands 2 m above the ground.
 * Works in browsers and in Deno (fetch + DecompressionStream).
 */
(function (root) {
  "use strict";

  const TILE_URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  const NEAR = { z: 11, radius: 8000 };
  const FAR = { z: 9, radius: 40000 };
  const EYE = 2;                 // observer height above the ground (m)
  const EARTH = 6371000;
  const K_REFR = 0.13;           // terrestrial refraction coefficient
  const START = 90;              // first sample (m): closer cells mostly describe the ground you stand on
  // The elevation data partly includes buildings and treetops. Near the point they would look like a skyline,
  // so within NEAR_CLUTTER m only rises of more than CLUTTER m count (real slopes easily exceed that).
  const NEAR_CLUTTER = 1000, CLUTTER = 30;
  const RAD = Math.PI / 180;

  // ---------- PNG decoding (8-bit RGB / RGBA, non-interlaced) ----------

  async function inflate(bytes) {
    const ds = new DecompressionStream("deflate");
    const out = new Response(new Blob([bytes]).stream().pipeThrough(ds));
    return new Uint8Array(await out.arrayBuffer());
  }

  async function decodePng(buf) {
    const b = new Uint8Array(buf);
    const dv = new DataView(buf);
    if (dv.getUint32(0) !== 0x89504e47) throw new Error("not a PNG");
    let pos = 8, w = 0, h = 0, type = 0;
    const idat = [];
    while (pos < b.length) {
      const len = dv.getUint32(pos);
      const name = String.fromCharCode(b[pos + 4], b[pos + 5], b[pos + 6], b[pos + 7]);
      const data = b.subarray(pos + 8, pos + 8 + len);
      if (name === "IHDR") {
        w = dv.getUint32(pos + 8); h = dv.getUint32(pos + 12);
        type = b[pos + 17];
        if (b[pos + 16] !== 8 || (type !== 2 && type !== 6) || b[pos + 20] !== 0) throw new Error("unsupported PNG");
      } else if (name === "IDAT") idat.push(data);
      else if (name === "IEND") break;
      pos += 12 + len;
    }
    const total = idat.reduce((s, d) => s + d.length, 0);
    const z = new Uint8Array(total);
    let o = 0;
    for (const d of idat) { z.set(d, o); o += d.length; }
    const raw = await inflate(z);
    const bpp = type === 6 ? 4 : 3, stride = w * bpp;
    const px = new Uint8Array(h * stride);
    for (let y = 0; y < h; y++) {
      const f = raw[y * (stride + 1)];
      const src = y * (stride + 1) + 1, dst = y * stride, up = dst - stride;
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? px[dst + i - bpp] : 0;
        const c = y && i >= bpp ? px[up + i - bpp] : 0;
        const u = y ? px[up + i] : 0;
        let v = raw[src + i];
        if (f === 1) v += a;
        else if (f === 2) v += u;
        else if (f === 3) v += (a + u) >> 1;
        else if (f === 4) {
          const p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c);
          v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c;
        }
        px[dst + i] = v & 255;
      }
    }
    const elev = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      elev[i] = px[i * bpp] * 256 + px[i * bpp + 1] + px[i * bpp + 2] / 256 - 32768;
    }
    return elev;
  }

  // ---------- Tiles ----------

  // Single bad cells in the data (Odesa's flat port has one at 607 m) would make a fake mountain. A cell
  // higher than all 8 neighbours' median by more than this is replaced by that median. Real summits never
  // jump that much in one cell (Matterhorn-like faces: ~100 m per 57 m cell at zoom 11).
  const SPIKE = { 11: 150, 9: 500 };
  // Near the sea the data also has small blobs of false heights next to negative values (Odesa: a 3×3 patch
  // of 300–900 m beside −277 m): where a 5×5 window holds sea (below −20 m), a cell more than 100 m above
  // the window's median is also replaced. Inland mountains never meet that condition.
  function despike(e, z) {
    const lim = SPIKE[z] ?? 300;
    const out = new Float32Array(e);
    const nb = new Float32Array(8), w = new Float32Array(25);
    for (let y = 2; y < 254; y++) {
      for (let x = 2; x < 254; x++) {
        const i = y * 256 + x, v = e[i];
        let k = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) nb[k++] = e[i + dy * 256 + dx];
        nb.sort();
        const med = (nb[3] + nb[4]) / 2;
        if (v - med > lim) out[i] = med;
        if (v < 100) continue;
        k = 0;
        let sea = false;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const u = e[i + dy * 256 + dx]; w[k++] = u; if (u < -20) sea = true; }
        if (!sea) continue;
        w.sort();
        if (v - w[12] > 100) out[i] = Math.min(out[i], w[12]);
      }
    }
    return out;
  }

  const tiles = new Map(); // "z/x/y" → Promise<Float32Array>
  function tile(z, x, y) {
    const n = 1 << z;
    x = ((x % n) + n) % n;
    const key = `${z}/${x}/${y}`;
    if (!tiles.has(key)) {
      if (tiles.size > 60) tiles.clear();
      tiles.set(key, fetch(TILE_URL(z, x, y)).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      }).then(decodePng).then((e) => despike(e, z)).catch((e) => { tiles.delete(key); throw e; }));
    }
    return tiles.get(key);
  }

  // Web Mercator: global pixel coordinates at zoom z.
  const worldPx = (z, lat, lon) => {
    const n = 256 * (1 << z);
    const s = Math.sin(lat * RAD);
    return [((lon + 180) / 360) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
  };

  /** Loads the tiles covering `radius` m around the point; returns a bilinear elevation sampler. */
  async function sampler(z, lat, lon, radius) {
    const dLat = radius / 111320, dLon = radius / (111320 * Math.max(0.05, Math.cos(lat * RAD)));
    const [x0, y0] = worldPx(z, Math.min(85, lat + dLat), lon - dLon);
    const [x1, y1] = worldPx(z, Math.max(-85, lat - dLat), lon + dLon);
    const tx0 = Math.floor(x0 / 256), tx1 = Math.floor(x1 / 256), ty0 = Math.floor(y0 / 256), ty1 = Math.floor(y1 / 256);
    const jobs = [];
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) jobs.push(tile(z, tx, ty).then((d) => [tx, ty, d]));
    const grid = new Map((await Promise.all(jobs)).map(([tx, ty, d]) => [`${tx}/${ty}`, d]));
    const at = (gx, gy) => {
      const tx = Math.floor(gx / 256), ty = Math.floor(gy / 256);
      const d = grid.get(`${tx}/${ty}`);
      return d ? d[(gy - ty * 256) * 256 + (gx - tx * 256)] : NaN;
    };
    return (la, lo) => {
      const [px, py] = worldPx(z, la, lo);
      const fx = px - 0.5, fy = py - 0.5;
      const ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy;
      return (at(ix, iy) * (1 - u) + at(ix + 1, iy) * u) * (1 - v) + (at(ix, iy + 1) * (1 - u) + at(ix + 1, iy + 1) * u) * v;
    };
  }

  // ---------- Horizon ----------

  /** opts.start: first distance in metres (city pages use 2000 to leave out hills inside the city). */
  async function compute(lat, lon, opts = {}) {
    const start = opts.start ?? START;
    const [near, far] = await Promise.all([sampler(NEAR.z, lat, lon, NEAR.radius), sampler(FAR.z, lat, lon, FAR.radius)]);
    const ground = near(lat, lon);
    if (!isFinite(ground)) throw new Error("no elevation data");
    const z0 = Math.max(ground, 0) + EYE; // water surfaces are encoded below 0
    const mLat = 1 / 111320, mLon = 1 / (111320 * Math.max(0.05, Math.cos(lat * RAD)));
    const h = new Float32Array(360);
    let max = -90, maxAz = 0, sky = 0;
    for (let az = 0; az < 360; az++) {
      const sa = Math.sin(az * RAD), ca = Math.cos(az * RAD);
      let best = -90;
      for (let d = start; d <= FAR.radius; d += d < NEAR.radius ? 20 : Math.max(60, d * 0.006)) {
        const f = d < NEAR.radius ? near : far;
        const e = f(lat + d * ca * mLat, lon + d * sa * mLon);
        if (!isFinite(e) || (d < NEAR_CLUTTER && e - z0 < CLUTTER)) continue;
        const drop = (d * d * (1 - K_REFR)) / (2 * EARTH);
        const ang = Math.atan2(Math.max(e, 0) - drop - z0, d) / RAD;
        if (ang > best) best = ang;
      }
      h[az] = best;
      if (best > max) { max = best; maxAz = az; }
      const s = Math.sin(Math.max(0, best) * RAD);
      sky += 1 - s * s; // isotropic sky: share of the dome above this skyline
    }
    const key = `${lat.toFixed(5)},${lon.toFixed(5)}`;
    return { h, max, maxAz, svf: sky / 360, ground, key };
  }

  root.Horizon = { compute, decodePng, despike };
})(globalThis);
