// Pulls every combat and skilling boss from the RuneScape Wiki's "Bosses" page into data/bosses.json:
// [{name, slug, level, tier, type, quests: [...], skills: [[skill, level]], req: [text...], rewards: [item...], release}]
// Boss pictures go to icons/bosses/<slug>.png, special drop icons to icons/drops/<slug>.png.
// Run by .github/workflows/revbars.yml (weekly, together with the revolution bars).
import fs from "node:fs";

const API = "https://runescape.wiki/api.php";
const UA = { "user-agent": "rs3-planner (github.com/Irianveensma/RS3-Planner)" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const slug = n => n.toLowerCase().replace(/\+/g, "plus").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
async function api(params) {
  const url = API + "?" + new URLSearchParams({ format: "json", formatversion: "2", ...params });
  for (let a = 0; a < 4; a++) {
    try { const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error("HTTP " + r.status); const j = await r.json(); await sleep(500); return j; }
    catch (e) { console.log("retry", e.message); await sleep(3000); }
  }
  throw new Error("API failed: " + url);
}
const clean = s => s
  .replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/\[\[File:[^\]]*\]\]/gi, "")
  .replace(/\{\{QuestIcon\|([^}|]+)[^}]*\}\}/gi, "$1")
  .replace(/\{\{(?:plink|plinkp|plinkt)\|\s*([^|}]+)[^}]*\}\}/gi, "$1")
  .replace(/\{\{(?:skillreq|scp|sc)\|([^|}]+)\|([^|}]+)[^}]*\}\}/gi, "$2 $1")
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1").replace(/\{\{na\}\}/gi, "").replace(/\{\{[^}]*\}\}/g, "")
  .replace(/'''?/g, "").replace(/<br\s*\/?>/g, "; ").replace(/<[^>]+>/g, "")
  .replace(/&#0?39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

const text = (await api({ action: "parse", prop: "wikitext", redirects: "1", page: "Bosses" })).parse.wikitext;
const SECS = [["Combat", text.slice(text.indexOf("==Combat bosses=="), text.indexOf("==Skilling bosses=="))], ["Skilling", text.slice(text.indexOf("==Skilling bosses=="), text.indexOf("==Minigame bosses=="))]];
const bosses = [];
for (const [kind, sec] of SECS) for (const r of sec.split(/\n\|-\s*\n/).slice(1)) {
  const cells = []; let cur = null;
  for (const l of r.split("\n")) { if (/^\|[^-}]/.test(l) || l === "|") { if (cur !== null) cells.push(cur); cur = l.replace(/^\|\s?/, ""); } else if (cur !== null) cur += "\n" + l; }
  if (cur !== null) cells.push(cur);
  if (cells.length < 8) continue;
  const name = clean(cells[1]);
  bosses.push({
    name, slug: slug(name),
    img: (cells[0].match(/\[\[File:([^|\]]+)/) || [])[1] || "",
    level: clean(cells[2]),
    tier: clean(cells[3].replace(/^.*\|/, "")),
    type: clean(cells[4]) + (kind === "Skilling" ? ", skilling boss" : ""),
    quests: [...cells[5].matchAll(/\{\{QuestIcon\|([^}|]+)/gi)].map(m => m[1].trim().replace(/ \(quest\)$/, "")),
    skills: [...cells[5].matchAll(/\{\{(?:skillreq|scp|sc)\|([^|}]+)\|(\d+)/gi)].map(m => [m[1].trim(), +m[2]]),
    req: cells[5].split("\n").filter(l => l.trim().startsWith("*")).map(l => clean(l.replace(/^\s*\*+/, ""))).filter(Boolean),
    rewards: [...cells[6].matchAll(/\{\{plink\|\s*([^|}]+)/gi)].map(m => m[1].trim()),
    release: clean(cells[7]),
  });
}
console.log("bosses:", bosses.length);

// Pictures: boss image (64px thumbnail) and drop icons
async function urls(files, width) {
  const out = {};
  for (let i = 0; i < files.length; i += 50) {
    const batch = files.slice(i, i + 50), titles = batch.map(f => "File:" + f);
    const d = await api({ action: "query", prop: "imageinfo", iiprop: "url", ...(width ? { iiurlwidth: String(width) } : {}), titles: titles.join("|") });
    const back = {}; titles.forEach((t, k) => back[t] = batch[k]);
    for (const x of d.query.normalized || []) back[x.to] = back[x.from];
    for (const p of d.query.pages) if (!p.missing && p.imageinfo) { const f = back[p.title]; if (f) out[f] = p.imageinfo[0].thumburl || p.imageinfo[0].url; }
  }
  return out;
}
async function download(map, dir, nameOf) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  let n = 0;
  for (const [file, url] of Object.entries(map)) {
    try { const r = await fetch(url, { headers: UA }); const buf = Buffer.from(await r.arrayBuffer()); if (r.ok && buf.subarray(1, 4).toString() === "PNG") { fs.writeFileSync(dir + "/" + nameOf(file) + ".png", buf); n++; } } catch {}
    await sleep(300);
  }
  return n;
}
const bossFiles = bosses.filter(b => b.img).map(b => b.img);
const bossUrls = await urls(bossFiles, 64);
const byImg = Object.fromEntries(bosses.map(b => [b.img, b.slug]));
const nb = await download(bossUrls, "icons/bosses", f => byImg[f]);
const drops = [...new Set(bosses.flatMap(b => b.rewards))];
const dropUrls = await urls(drops.map(d => d + ".png"));
const nd = await download(dropUrls, "icons/drops", f => slug(f.replace(/\.png$/, "")));
for (const b of bosses) { b.icon = fs.existsSync(`icons/bosses/${b.slug}.png`); delete b.img; }
fs.writeFileSync("data/bosses.json", JSON.stringify(bosses, null, 1));
console.log(`boss pictures: ${nb} of ${bossFiles.length}, drop icons: ${nd} of ${drops.length}`);

// One file with every boss picture and drop icon as data URLs, for the Claude version of the planner (artifact file limit)
const pack = { bosses: {}, drops: {} };
for (const dir of ["bosses", "drops"]) for (const f of fs.readdirSync("icons/" + dir)) if (f.endsWith(".png")) pack[dir][f.slice(0, -4)] = "data:image/png;base64," + fs.readFileSync(`icons/${dir}/${f}`).toString("base64");
fs.writeFileSync("data/boss_icons.json", JSON.stringify(pack));
