// Shared by the generators: write pages only when they change, and keep sitemap.xml's <lastmod> honest
// (today for pages whose content changed, the previous date otherwise), so search engines reread what is new.

const smUrl = new URL("../sitemap.xml", import.meta.url);
export const TODAY = new Date().toISOString().slice(0, 10);

/** Writes the file only if its content differs; returns true when it changed (or is new). */
export async function writeIfChanged(url, text) {
  let old = null;
  try { old = await Deno.readTextFile(url); } catch { /* new file */ }
  if (old === text) return false;
  await Deno.writeTextFile(url, text);
  return true;
}

/**
 * Replaces the sitemap block between "<!-- name:" and "<!-- /name -->" (or appends it).
 * items: [{ loc, changed, extra }] — extra: inner XML such as xhtml:link alternates.
 */
export async function sitemapBlock(name, comment, items) {
  let sm = (await Deno.readTextFile(smUrl)).replace(/\r\n/g, "\n");
  const previous = {};
  for (const m of sm.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g)) previous[m[1]] = m[2];
  const urls = items.map(({ loc, changed, extra = "" }) => {
    const lastmod = changed || !previous[loc] ? TODAY : previous[loc];
    return extra
      ? `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n${extra}\n  </url>`
      : `  <url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`;
  });
  const block = `  <!-- ${name}: ${comment} -->\n${urls.join("\n")}\n  <!-- /${name} -->\n`;
  const marked = new RegExp(`  <!-- ${name}:[\\s\\S]*?<!-- \\/${name} -->\\n`);
  sm = marked.test(sm) ? sm.replace(marked, block) : sm.replace("</urlset>", block + "</urlset>");
  await Deno.writeTextFile(smUrl, sm);
}
