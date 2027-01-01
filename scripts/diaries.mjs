// Pulls the requirements of every achievement diary tier (Area Tasks) from the RuneScape Wiki into data/diaries.json:
// [{area, tier, page, reward, reqs: [{any:[[skill,lvl],...]} | {all:[[skill,lvl],...]} | {q:"Quest name"} | {note:"text"}], iron:[note...]}]
// Skills use the hiscore names; "Quest" means quest points, "Combat" the combat level, "Music" tracks unlocked.
// Run by .github/workflows/revbars.yml (weekly).
import fs from "node:fs";

const API = "https://runescape.wiki/api.php";
const UA = { "user-agent": "rs3-planner (github.com/Irianveensma/RS3-Planner)" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(params) {
  const url = API + "?" + new URLSearchParams({ format: "json", formatversion: "2", ...params });
  for (let a = 0; a < 4; a++) {
    try { const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error("HTTP " + r.status); const j = await r.json(); await sleep(500); return j; }
    catch (e) { console.log("retry", e.message); await sleep(3000); }
  }
  throw new Error("API failed: " + url);
}

const AREAS = ["Ardougne", "Daemonheim", "Desert", "Falador", "Fremennik", "Karamja", "Lumbridge", "Morytania", "Seers' Village", "Tirannwn", "Underworld", "Varrock", "Wilderness"];
const TIERS = ["Beginner", "Easy", "Medium", "Hard", "Elite"];

export function parseDiary(wt) {
  const clean = s => s
    .replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/\[\[File:[^\]]*\]\]/gi, "")
    .replace(/\{\{Skillreq\|([^|}]+)\|([^|}]+)[^}]*\}\}/gi, "$2 $1")
    .replace(/\{\{(?:plink|plinkp)\|\s*([^|}]+)[^}]*\}\}/gi, "$1")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1").replace(/\{\{[^}]*\}\}/g, "")
    .replace(/'''?/g, "").replace(/<br\s*\/?>/g, "; ").replace(/<[^>]+>/g, "")
    .replace(/&#0?39;/g, "'").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  const i = wt.search(/\|\s*requirements\s*=/);
  const out = { reqs: [], iron: [] };
  const rw = wt.match(/\|\s*reward\s*=\s*([^\n|]+)/), rd = wt.match(/\|\s*reward difficulty\s*=\s*(\d+)/);
  if (rw) out.reward = clean(rw[1]) + (rd ? " " + rd[1] : "");
  if (i < 0) return out;
  let body = wt.slice(i).replace(/^\|\s*requirements\s*=/, "");
  const end = body.search(/\n\|\s*\w[\w ]*=|\n\}\}\s*\n/);
  if (end > 0) body = body.slice(0, end);
  let iron = false;
  for (const raw of body.split("\n")) {
    if (/Ironmanreqs section\|start/i.test(raw)) { iron = true; continue; }
    if (/Ironmanreqs section\|end/i.test(raw)) { iron = false; continue; }
    const m = raw.match(/^\*(?!\*)\s*(.*)$/);
    if (!m) { if (iron && raw.trim() && !raw.startsWith("''")) { const c = clean(raw.replace(/^\*+/, "")); if (c) out.iron.push(c); } continue; }
    const line = m[1];
    if (iron) { const c = clean(line); if (c) out.iron.push(c); continue; }
    const sk = [...line.matchAll(/\{\{Skillreq\|([^|}]+)\|(\d+)/gi)].map(x => [x[1].trim(), +x[2]]);
    if (sk.length) {
      const rest = clean(line.replace(/\{\{Skillreq[^}]*\}\}/gi, "").replace(/\{\{Boostable\}\}/gi, "")).replace(/\b(or|and)\b/gi, "").replace(/[,;.]/g, "").trim();
      const any = /\bor\b/i.test(line.replace(/\{\{[^}]*\}\}/g, ""));
      const rec = /recommended|not required/i.test(line);
      out.reqs.push(any && sk.length > 1 ? { any: sk } : { all: sk, ...(rest.length > 3 ? { note: clean(line) } : {}), ...(rec ? { rec: true } : {}) });
      continue;
    }
    const q = line.match(/^\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]\s*(\([^)]*\))?\s*$/);
    if (q) {
      if (q[2] && /not required/i.test(q[2])) { out.reqs.push({ note: clean(line) }); continue; }
      out.reqs.push({ q: q[1].trim(), ...(q[2] ? { note: q[2] } : {}) }); continue;
    }
    const c = clean(line); if (!c) continue;
    const st = c.match(/^(?:Started|Partial completion of|Partially completed)\s+(.+?)(\s*\(.*)?$/i);
    if (st && !/\bor\b/.test(st[1])) { out.reqs.push({ q: st[1].trim(), note: "(started)" }); continue; }
    out.reqs.push({ note: c });
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith("diaries.mjs")) {
  const titles = AREAS.flatMap(a => TIERS.map(t => `${t} ${a} achievements`));
  const exists = new Set();
  for (let i = 0; i < titles.length; i += 50) {
    const r = await api({ action: "query", titles: titles.slice(i, i + 50).join("|") });
    for (const p of r.query.pages) if (!p.missing) exists.add(p.title);
  }
  const all = [];
  for (const area of AREAS) for (const tier of TIERS) {
    const page = `${tier} ${area} achievements`;
    if (!exists.has(page)) continue;
    const wt = (await api({ action: "parse", prop: "wikitext", page })).parse.wikitext;
    all.push({ area, tier, page, ...parseDiary(wt) });
  }
  if (all.length < 30) throw new Error("only " + all.length + " diary tiers found");
  fs.writeFileSync("data/diaries.json", JSON.stringify(all, null, 1));
  console.log(all.length, "diary tiers");
}
