// Tells IndexNow search engines (Bing, Yandex, Seznam, Naver…; Bing's index also feeds DuckDuckGo, Yahoo, Ecosia)
// about new or changed pages. Google does not use IndexNow.
//   deno run --allow-read --allow-net=api.indexnow.org tools/indexnow.mjs          (pages whose lastmod is today)
//   deno run --allow-read --allow-net=api.indexnow.org tools/indexnow.mjs --all    (every address in the sitemap)
// Run it after the release is live on GitHub Pages (the engines fetch the pages soon after).
// The key file lives at the domain root, in the jgomezsa/jgomezsa.github.io repository.

const KEY = "efb5fa4fbe70fd736a4fdc872485d3bf";
const HOST = "jgomezsa.github.io";
const sm = await Deno.readTextFile(new URL("../sitemap.xml", import.meta.url));
const today = new Date().toISOString().slice(0, 10);
const all = Deno.args.includes("--all");

const urls = [...sm.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g)]
  .filter((m) => all || m[2] === today).map((m) => m[1]);
if (!urls.length) { console.log("Nothing changed today: nothing to send (use --all to send everything)."); Deno.exit(0); }

for (let i = 0; i < urls.length; i += 10000) { // 10,000 addresses per request at most
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: urls.slice(i, i + 10000) }),
  });
  console.log(`IndexNow: ${urls.slice(i, i + 10000).length} addresses → HTTP ${res.status} ${res.statusText} ${await res.text()}`.trim());
}
