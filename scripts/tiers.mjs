// Reads the combat stats box of every item in the planner's gear list from the RuneScape Wiki into data/tiers.json,
// so the tiers in index.html can be checked against what the items really do.
// Run by .github/workflows/tiers.yml (on change, or by hand).
import fs from "node:fs";

const API = "https://runescape.wiki/api.php";
const UA = { "user-agent": "rs3-planner (github.com/Irianveensma/RS3-Planner)" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(q) {
  for (let a = 0; a < 3; a++) {
    try { const r = await fetch(API + "?" + new URLSearchParams({ format: "json", formatversion: "2", ...q }), { headers: UA }); if (!r.ok) throw new Error("HTTP " + r.status); const j = await r.json(); await sleep(400); return j; }
    catch (e) { console.log("retry", e.message); await sleep(3000); }
  }
  return {};
}
const text = s => s.replace(/<(style|script|sup)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/&#0?39;|&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&#160;|&nbsp;/g, " ").replace(/&#\d+;/g, "").replace(/\s+/g, " ").trim();
async function stats(title) {
  const j = await api({ action: "parse", prop: "text", redirects: "1", page: title });
  if (!j.parse) return null;
  const t = text(j.parse.text), i = t.indexOf("Combat stats");
  const from = t.indexOf("Requirements", i < 0 ? 0 : i);
  const at = t.indexOf("Combat stats Requirements");
  return { page: j.parse.title, box: at >= 0 ? t.slice(at, at + 420) : from >= 0 ? t.slice(from, from + 420) : "", lead: t.slice(0, 160) };
}
const html = fs.readFileSync("index.html", "utf8");
const block = (a) => { const i = html.indexOf(a); return html.slice(i, html.indexOf("};", i) + 2); };
const PIECES = JSON.parse(block("const PIECES={").replace(/^const PIECES=/, "").replace(/;$/, ""));
const TALIAS={"Necronium crossbows":"Necronium crossbow","Ahrim's staff, wand and book":"Ahrim's wand","Virtus wand and book":"Virtus wand","Barrows melee weapons":"Dharok's greataxe","Blisterwood melee weapons":"Blisterwood polearm","Superior dragon weapons":"Superior dragon longsword","Korasi's sword and Jessika's sword":"Korasi's sword","Ancient Warriors' equipment":"Statius's warhammer","Vesta's and Statius's weapons":"Vesta's longsword","Superior Vesta's longsword and spear":"Superior Vesta's longsword","Elite Tetsu Swords":"Elite tetsu katana","Elder rune weapons":"Elder rune longsword","Elder rune bows and crossbows":"Elder shortbow","Elder rune arrows and bolts":"Elder rune arrow","Necronium weapons":"Necronium longsword","Crystal melee weapons":"Crystal halberd","Attuned crystal melee weapons":"Attuned crystal halberd","Bane weapons":"Bane longsword","Bane crossbows":"Bane crossbow","Magic bows":"Magic longbow","Chaotic melee weapons":"Chaotic rapier","Chaotic guard and lantern":"Chaotic death guard","Death guard and Skull lantern (tier 70)":"Death guard (tier 70)","Death guard and Skull lantern (tier 80)":"Death guard (tier 80)","Khopesh of Tumeken and Khopesh of Elidinis":"Khopesh of Tumeken","Blade of Nymora and Blade of Avaryss":"Blade of Nymora","Dark ice shard and Dark ice sliver":"Dark Shard of Leng","Primal weapons":"Primal longsword","Crystal staff, wand and orb":"Crystal staff","Attuned crystal staff, wand and orb":"Attuned crystal staff","Blisterwood staff, wand and orb":"Blisterwood staff","Staves of limitless":"Staff of limitless fire","Meagre eternal magic staff, wand and orb":"Meagre eternal magic staff","Saturated eternal magic staff, wand and orb":"Saturated eternal magic staff","Elite seasinger kiba and makigai":"Elite seasinger's kiba","Splintering, Bik, Ful, Jas arrows":"Splintering arrow","Yew bows":"Yew longbow","Godswords":"Saradomin godsword"};
const names = new Set(Object.values(TALIAS));
// after a change to this script only the pages still without a stats box are read; the weekly run reads everything again
let old = {};
if (process.env.GITHUB_EVENT_NAME === "push") try { old = JSON.parse(fs.readFileSync("data/tiers.json", "utf8")); } catch {}
for (const m of block("const GEAR={").matchAll(/\["(Weapon|Armour|Ammo|Gloves|Boots|Amulet|Ring|Cape|Pocket|Shield)",\s*\d+,\s*"([^"]+)"/g)) for (const p of PIECES[m[2]] || [m[2]]) names.add(p);
const out = {};
for (const n of names) {
  if (old[n] && old[n].box) { out[n] = old[n]; continue; }
  let s = await stats(n);
  if (!s || !s.box) {
    const q = await api({ action: "query", list: "search", srsearch: n.replace(/ (weapons|armour)$/i, ""), srlimit: "6" });
    const hits = ((q.query || {}).search || []).map(h => h.title);
    out[n] = { missing: true, hits, ...(s || {}) };
    for (const h of hits.slice(0, 3)) { const x = await stats(h); if (x && x.box) (out[n].near = out[n].near || []).push(x); }
  } else out[n] = s;
  console.log(n, out[n].box ? "ok" : "no box");
}
fs.writeFileSync("data/tiers.json", JSON.stringify(out, null, 1));
console.log("items:", names.size);
