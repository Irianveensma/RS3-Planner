// Reads the drop tables of every boss page on the RuneScape Wiki into data/droprates.json:
// { boss: { "item name in lower case": { n: name, i: picture path, r: rarity as the wiki prints it, p: chance or null, h: hard mode rarity, hp: hard mode chance } } }
// Run by .github/workflows/drops.yml (on change and weekly).
import fs from "node:fs";

const API = "https://runescape.wiki/api.php";
const UA = { "user-agent": "rs3-planner (github.com/Irianveensma/RS3-Planner)" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function page(title) {
  const url = API + "?" + new URLSearchParams({ format: "json", formatversion: "2", action: "parse", prop: "text", redirects: "1", page: title });
  for (let a = 0; a < 3; a++) {
    try { const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error("HTTP " + r.status); const j = await r.json(); await sleep(500); return j.parse ? j.parse.text : ""; }
    catch (e) { console.log("retry", title, e.message); await sleep(3000); }
  }
  return "";
}
const text = s => s.replace(/<sup[\s\S]*?<\/sup>/g, "").replace(/<[^>]+>/g, " ").replace(/&#0?39;|&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&#160;|&nbsp;/g, " ").replace(/&#\d+;|\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
function chance(r) {
  if (/^always$/i.test(r)) return 1;
  const m = r.replace(/,/g, "").match(/^~?\s*([\d.]+)\s*\/\s*([\d.]+)/);
  if (!m) return null;
  const p = +m[1] / +m[2];
  return p > 0 && p <= 1 ? p : null;
}
const RARITY = /^(~?\s*[\d.,]+\s*\/\s*[\d.,]+.*|always|common|uncommon|rare|very rare|varies)$/i;
function read(html, out) {
  let hard = false;
  for (const part of html.split(/(?=<h[2-4][\s>])/)) {
    const head = part.match(/^<h[2-4][\s\S]*?<\/h[2-4]>/);
    if (head) hard = /hard ?mode|hard$|challenge mode/i.test(text(head[0]).replace(/edit.*$/i, "").trim());
    for (const row of part.match(/<tr[\s>][\s\S]*?<\/tr>/g) || []) {
      const cells = row.match(/<td[\s\S]*?<\/td>/g);
      if (!cells || cells.length < 3) continue;
      let at = -1, name = "";
      for (let i = 0; i < cells.length && at < 0; i++) {
        const t = text(cells[i]);
        if (t && /<a [^>]*title=/.test(cells[i])) { at = i; name = t.replace(/\s*\((m|noted)\)$/i, ""); }
      }
      if (at < 0) continue;
      let r = (row.match(/data-drop-fraction="([^"]+)"/) || [])[1] || "";
      if (!r) for (const c of cells.slice(at + 1)) { const t = text(c); if (RARITY.test(t)) { r = t; break; } }
      if (!r) continue;
      const k = name.toLowerCase(), o = out[k] || (out[k] = { n: name });
      // the item's inventory picture, as a path on the wiki
      const img = (row.match(/<img[^>]+src="(\/images\/[^"]+)"/) || [])[1];
      if (img && !o.i) o.i = img.replace(/&amp;/g, "&");
      if (hard) { if (!o.h) { o.h = r; o.hp = chance(r); } }
      else if (!o.r) { o.r = r; o.p = chance(r); }
    }
  }
}
const bosses = JSON.parse(fs.readFileSync("data/bosses.json", "utf8"));
const all = {};
for (const b of bosses) {
  const out = {};
  for (const t of [b.name, b.name + "/Rewards", b.name + "/Drops"]) read(await page(t), out);
  console.log(b.name, Object.keys(out).length);
  if (Object.keys(out).length) all[b.name] = out;
}
if (Object.keys(all).length < 10) throw new Error("too few drop tables found, keeping the old file");
fs.writeFileSync("data/droprates.json", JSON.stringify(all));
console.log("bosses with rates:", Object.keys(all).length);
