// Pulls recommended Revolution bars from the RuneScape Wiki into data/revbars.json, plus the ability icons (60px)
// into icons/abilities/ (index in data/abilities.json). Run by .github/workflows/revbars.yml.
// Output: [{sit, style, weapon, label, intro, abilities: ["name" or "" for an empty slot], revolution: N, notes: [...]}]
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
const wikitext = async page => (await api({ action: "parse", prop: "wikitext", redirects: "1", page })).parse.wikitext;

// Wiki markup to plain text
const clean = s => s
  .replace(/\[\[File:[^\]]*\]\]/gi, "")
  .replace(/\{\{(?:plink|ilink|pilink)\|([^|}]+)[^}]*\}\}/gi, "$1")
  .replace(/\{\{skillreq\|([^|}]+)\|([^|}]+)[^}]*\}\}/gi, "$2 $1")
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1")
  .replace(/\{\{[^}]*\}\}/g, "").replace(/'''?/g, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

const STYLES = ["Necromancy", "Ranged", "Magic", "Melee"];
const styleOf = s => STYLES.find(x => new RegExp(x, "i").test(s || "")) || (/attack|strength/i.test(s || "") ? "Melee" : "");

// Walk a piece of wikitext and collect every {{Action bar}} with the tab, heading, bold label, intro text and notes around it
function parse(text, sit, fixedStyle) {
  const out = []; let heading = "", tab = "", label = "", intro = [], tabIntro = [], last = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    let m;
    if ((m = line.match(/^=+\s*(.+?)\s*=+$/))) { heading = clean(m[1]); tab = ""; label = ""; intro = []; tabIntro = []; last = null; continue; }
    if (/^<\/?tabber>|^\{\{#tag:tabber|^\|-\|$/.test(line)) { label = ""; intro = []; tabIntro = []; last = null; continue; }
    if ((m = line.match(/^([A-Za-z][^=|{}\[\]<>]{1,40})=$/))) { tab = m[1].trim(); label = ""; intro = []; tabIntro = []; last = null; continue; }
    if ((m = line.match(/^\{\{Action bar\|(.*)\}\}$/))) {
      const parts = m[1].split("|"); let rev = 0; const abil = [];
      for (const p of parts) { const r = p.match(/^revolution\s*=\s*(\d+)/); if (r) rev = +r[1]; else if (!p.includes("=")) abil.push(p.trim()); }
      while (abil.length && !abil[abil.length - 1]) abil.pop();
      const style = fixedStyle || styleOf(tab) || styleOf(heading) || styleOf(label);
      last = { sit, style, weapon: tab && !STYLES.includes(tab) ? tab : "", label: label || "Revolution bar", intro: [...tabIntro, ...intro].join(" "), abilities: abil, revolution: rev, notes: [] };
      out.push(last); continue;
    }
    if (line.startsWith("*")) { const n = clean(line.replace(/^\*+/, "")); if (last && n) last.notes.push(n); continue; }
    // A bold line (often after a style icon) names the bar that follows; text before the first one belongs to the whole tab
    const noFile = line.replace(/\[\[File:[^\]]*\]\]\s*/gi, "");
    if (/^'''.+'''/.test(noFile)) { if (!label) tabIntro = intro.slice(); label = clean(noFile).replace(/:$/, ""); last = null; intro = []; continue; }
    const t = clean(line);
    if (t && !last) intro.push(t);
  }
  return out;
}
const section = (text, start, end) => { const i = text.indexOf(start); if (i < 0) return ""; const j = end ? text.indexOf(end, i + start.length) : -1; return text.slice(i + start.length, j < 0 ? undefined : j); };

const main = await wikitext("Revolution/Bars");
const single = await wikitext("Revolution/Bars/Single-target");
const abyss = await wikitext("Abyss/Combat training");
let bars = [
  ...parse(single, "Bossing"),
  ...parse(section(main, "===Multiple targets===", "==Bars for levelling=="), "AoE"),
  ...parse(section(abyss, "==Abilities==", "\n==E"), "AFK"),
];
// Levelling: one tabber per style under its own === heading
const lev = section(main, "==Bars for levelling==");
for (const part of lev.split(/\n(?====[^=])/)) { const h = (part.match(/^===\s*(.+?)\s*===/) || [])[1]; if (h) bars.push(...parse(part, "Levelling", styleOf(h))); }
bars = bars.filter(b => b.style && b.abilities.some(Boolean));
// The same bar listed twice (end of one level range, start of the next): keep the first
{ const seen = new Set(); bars = bars.filter(b => { const k = b.sit + b.style + b.abilities.join("|") + b.revolution; if (seen.has(k)) return false; seen.add(k); return true; }); }
// Levelling labels say "At level 70 Necromancy, your single target bar should look like this": keep the useful part
for (const b of bars) if (b.sit === "Levelling") b.label = b.label.replace(/, your (.*?)bar should look like this/i, (m, k) => k ? ` (${k.trim()})` : "").replace(/^At level/, "Level");
console.log("bars:", bars.length, Object.entries(bars.reduce((a, b) => (a[b.sit + "/" + b.style] = (a[b.sit + "/" + b.style] || 0) + 1, a), {})).map(x => x.join(" ")).join(", "));

// Ability icons: File:<ability>.png, as a 60px thumbnail so all icons are the same size
// Extra icons for the keybind block on the page: mobility, defensives, taunt and prayers
const EXTRA = ["Bladed Dive", "Surge", "Escape", "Provoke", "Freedom", "Resonance", "Devotion", "Soul Split",
  "Sorrow", "Ruination", "Anguish", "Desolation", "Torment", "Affliction", "Turmoil", "Malevolence",
  "Deflect Melee", "Deflect Magic", "Deflect Ranged", "Deflect Necromancy"];
const names = [...new Set([...bars.flatMap(b => b.abilities), ...EXTRA].filter(Boolean))];
const files = {};
for (let i = 0; i < names.length; i += 50) {
  const batch = names.slice(i, i + 50), titles = batch.map(n => "File:" + n + ".png");
  const d = await api({ action: "query", prop: "imageinfo", iiprop: "url", iiurlwidth: "60", titles: titles.join("|") });
  const back = {}; titles.forEach((t, k) => back[t] = batch[k]);
  for (const x of d.query.normalized || []) back[x.to] = back[x.from];
  for (const p of d.query.pages) if (!p.missing && p.imageinfo) { const n = back[p.title]; if (n) files[n] = p.imageinfo[0].thumburl || p.imageinfo[0].url; }
}
fs.rmSync("icons/abilities", { recursive: true, force: true });
fs.mkdirSync("icons/abilities", { recursive: true });
const index = {}, missing = [];
for (const n of names) {
  const url = files[n];
  if (!url) { missing.push(n); continue; }
  try {
    const r = await fetch(url, { headers: UA }); const buf = Buffer.from(await r.arrayBuffer());
    if (!r.ok || buf.subarray(1, 4).toString() !== "PNG") throw new Error("not a png");
    const f = "icons/abilities/" + slug(n) + ".png"; fs.writeFileSync(f, buf); index[n] = f;
  } catch (e) { missing.push(n); }
  await sleep(400);
}
fs.writeFileSync("data/revbars.json", JSON.stringify(bars, null, 1));
fs.writeFileSync("data/abilities.json", JSON.stringify(index, null, 1));
console.log(`icons: ${Object.keys(index).length} of ${names.length}` + (missing.length ? "; no icon for: " + missing.join(", ") : ""));
