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
const names = new Set();
for (const m of block("const GEAR={").matchAll(/\["(Weapon|Armour|Ammo|Gloves|Boots|Amulet|Ring|Cape|Pocket|Shield)",\s*\d+,\s*"([^"]+)"/g)) for (const p of PIECES[m[2]] || [m[2]]) names.add(p);
const out = {};
for (const n of names) {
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
