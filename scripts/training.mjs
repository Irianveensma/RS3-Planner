// Reads the RuneScape Wiki ironman training guides (Ironman Mode/Guide/<skill>) into data/training.json, so the planner can show the method for each player's current level:
// { skill: { page, methods: [{ from, to, name, alt, xph, text }] } }
// Level ranges come from section headings such as "Levels 76-83: Safecracking in Asgarnia" or "Playing harps - level 75+".
// Run weekly by .github/workflows/revbars.yml. Works in Node and, for testing, in a browser on runescape.wiki (pass a fetch-like api()).
import fs from "node:fs";

export const SKILLS = ["Attack","Defence","Strength","Constitution","Ranged","Prayer","Magic","Cooking","Woodcutting","Fletching","Fishing","Firemaking","Crafting","Smithing","Mining","Herblore","Agility","Thieving","Slayer","Farming","Runecrafting","Hunter","Construction","Summoning","Dungeoneering","Divination","Invention","Archaeology","Necromancy"];
const MELEE = ["Attack", "Strength", "Defence", "Constitution"];
export const ironPage = k => `Ironman_Mode/Guide/${MELEE.includes(k) ? "Melee" : k}`;
export const pagesFor = k => MELEE.includes(k) ? ["Pay-to-play_Melee_training"] : [`Pay-to-play_${k}_training`, `${k}_training`];
const GE = /grand exchange|\bGE\b|buy limit|bought from|buy(?:ing)? (?:them|it|the|from|on)|purchas(?:e|ing) (?:them|from|on)|profit|traded/i;

const RANGE = [
  /^Levels?\s*(\d+)(?:\s*\/\s*\d+)?\s*(?:[-–—]\s*(\d+)(?:\s*\/\s*\d+\+?)?\+?|(\+))?\s*(?:[:\-–—]\s*(.*))?$/i,              // Levels 76-83: name / Level 55+: name / Levels 1-42
  /^(.+?)\s*[-–—(,]\s*(?:from\s*)?levels?\s*(\d+)\s*(?:[-–—]\s*(\d+))?\+?\)?\s*(?:[-–—].*)?$/i,       // Playing harps - level 75+ / Pickpocketing (levels 62-120+)
  /^(.+?)\s*\((?:levels?\s*)?(\d+)\s*[-–—]\s*(\d+)\+?\)$/i,
];
const BARE = /^(\d+)\s*[-–—]\s*(\d+)\+?$/;
const BARENAME = /^(\d+)(?:\s*[-–—]\s*(\d+))?\+?\s*:?\s+([A-Za-z].*)$/;
export function parseHeading(line) {
  const l = line.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
  let m = l.match(RANGE[0]);
  if (m) return { from: +m[1], to: m[2] ? +m[2] : null, name: (m[4] || "").trim() };
  m = l.match(BARE); if (m) return { from: +m[1], to: +m[2], name: "", bare: true };
  m = l.match(BARENAME); if (m) return { from: +m[1], to: m[2] ? +m[2] : null, name: m[3].trim() };
  m = l.match(RANGE[1]) || l.match(RANGE[2]);
  if (m && !/^levels?$/i.test(m[1].trim())) return { from: +m[2], to: m[3] ? +m[3] : null, name: m[1].trim() };
  return null;
}
export function clean(s) {
  let t = s;
  for (let i = 0; i < 5; i++) t = t.replace(/\{\{[^{}]*\}\}/g, m => {
    const sc = m.match(/^\{\{(?:sc|scp|skill clickpic|skillreq)\|([^|}]+)(?:\|(\d+))?/i); if (sc) return sc[2] ? `${sc[2]} ${sc[1]}` : sc[1];
    const pl = m.match(/^\{\{(?:plink|plinkp|plinkt)\|\s*([^|}]+)/i); if (pl) return pl[1];
    const c = m.match(/^\{\{(?:coins|formatnum|NoCoins)\|([^|}]+)/i); if (c) return c[1];
    return "";
  });
  return t.replace(/\{\|[\s\S]*?\|\}/g, "").replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/\[\[(?:File|Image|Category):[^\]]*\]\]/gi, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1").replace(/\[https?:[^\s\]]+\s([^\]]+)\]/g, "$1").replace(/'''?/g, "")
    .replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "").replace(/__\w+__/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#0?39;/g, "'");
}
export function firstProse(wt) {
  const body = clean(wt.replace(/^=+[^=\n]+=+\s*$/gm, "\n"));
  const paras = body.split(/\n\s*\n|\n(?=[*#:;])/).map(p => p.replace(/^[*#:;]+\s*/, "").replace(/\s+/g, " ").trim()).filter(p => p.length > 40 && !/^(see also|main article|for more|further information)/i.test(p));
  if (!paras.length) return "";
  const sent = paras[0].match(/[^.!?]+[.!?]+(\s|$)/g) || [paras[0]];
  let out = ""; for (const s of sent) { if ((out + s).length > 260 && out) break; out += s; }
  return out.trim();
}
export function findXph(wt) {
  const t = clean(wt).replace(/,/g, "");
  const xs = [...t.matchAll(/(\d+(?:\.\d+)?)\s*(k|m|thousand|million)?\s*(?:to\s*\d+(?:\.\d+)?\s*(?:k|m)?\s*)?(?:experience|xp)\s*(?:per hour|an hour|\/\s*h(?:ou)?r|p\/h|\/h\b|hourly)/gi)]
    .map(m => { let v = +m[1]; const u = (m[2] || "").toLowerCase(); if (u === "k" || u === "thousand") v *= 1e3; if (u === "m" || u === "million") v *= 1e6; return v; })
    .filter(v => v >= 1000 && v <= 5e7);
  return xs.length ? Math.round(Math.max(...xs)) : 0;
}

// Ironman guides without usable level sections: short methods that hold at every level
const OVERRIDE = {
  Herblore: [{ from: 1, to: 120, name: "Highest potion you have herbs for", text: "Make the highest-level potion you have your own herbs and secondaries for. Grow herbs in every patch you have, and use combination potions and overloads later for the most XP per herb." },
             { from: 1, to: 120, name: "Herby Werby", alt: true, text: "A Herblore minigame on Anachronia that needs no ingredients: you gather everything during the game." },
             { from: 1, to: 120, name: "Primal pulp", alt: true, text: "Turn the primal fruit from the Anachronia Dinosaur Farm and Big Game Hunter into primal extracts and pulp." }],
  Dungeoneering: [{ from: 1, to: 120, name: "Complete dungeons", text: "Large dungeons at the highest complexity you can do, ideally in a group." },
                  { from: 1, to: 120, name: "Sinkholes", alt: true, text: "Twice a day, a group of five, for Dungeoneering lamps." },
                  { from: 50, to: 120, name: "Elite Dungeons", alt: true, text: "Elite Dungeons give good Dungeoneering XP along with their drops." }],
};

async function parsePage(api, page, k) {
  const r = await api({ action: "parse", page, prop: "sections", redirects: "1" });
  if (r.error) return null;
  const sec = r.parse.sections, title = r.parse.title;
  const wt = (await api({ action: "parse", page: title, prop: "wikitext" })).parse.wikitext;
  const parts = wt.split(/\n(?==+[^=\n].*?=+\s*\n)/);
  const bodyOf = line => { const re = new RegExp("^=+\\s*" + line.replace(/<[^>]+>/g, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*") + "\\s*=+", "i"); return parts.find(p => re.test(p.replace(/<[^>]+>/g, "").replace(/'''?/g, ""))) || ""; };
  const methods = []; let top = "";
  for (let i = 0; i < sec.length; i++) {
    const s = sec[i];
    if (+s.level <= 2) top = s.line;
    const h = parseHeading(s.line); if (!h) continue;
    const nx = sec[i + 1] && +sec[i + 1].level > +s.level ? parseHeading(sec[i + 1].line) : null;
    if (nx && nx.bare) continue; // the finer sub-ranges below carry the methods
    if (/quests? for|experience rewards|milestone|perk|obtaining|equipment|materials/i.test(top)) continue;
    let name = h.name;
    const body = bodyOf(s.line);
    if (!name) { const child = sec[i + 1] && +sec[i + 1].level > +s.level && !parseHeading(sec[i + 1].line) ? sec[i + 1].line : ""; const link = (body.replace(/^=+.*=+\s*$/m, "").match(/\[\[(?!File:|Image:|Category:)([^\]|#]+)(?:\|([^\]]+))?\]\]/i) || []); name = child || link[2] || link[1] || ""; }
    name = clean(name).replace(/\s+/g, " ").trim();
    if (/^(fastest )?methods/i.test(name)) name = "";
    if (!name) { const link = (body.match(/\[\[(?!File:|Image:|Category:)([^\]|#]+)(?:\|([^\]]+))?\]\]/i) || []); name = clean(link[2] || link[1] || ""); }
    if (!name || name.length > 80 || /^(alternatives?|weapons?|armou?r|tools?|shields?)$/i.test(name)) continue;
    const alt = /alternative|alternate|other|profitable|recurring|non-combat|money|click-intensive|repeatable/i.test(top);
    const text = firstProse(body);
    if (GE.test(name) || GE.test(text) || /profitable|money/i.test(top)) continue; // nothing that needs the Grand Exchange
    methods.push({ from: h.from, to: h.to, name, alt, xph: findXph(body), text });
  }
  const main = methods.filter(m => !m.alt).sort((a, b) => a.from - b.from);
  main.forEach((m, j) => { if (!m.to) m.to = main[j + 1] && main[j + 1].from > m.from ? main[j + 1].from : 120; });
  // close gaps in the main route: keep the previous method until the next one starts
  main.forEach((m, j) => { const n = main.slice(j + 1).find(x => x.from > m.from); if (n && m.to < n.from && !main.some(x => x !== m && x.from <= m.to && x.to > m.to)) m.to = n.from; });
  methods.filter(m => m.alt && !m.to).forEach(m => m.to = 120);
  // guides without level sections: list the methods they describe, for every level
  const any = [];
  let t2 = "";
  for (let i = 0; i < sec.length; i++) {
    const s = sec[i]; if (+s.level <= 2) t2 = s.line;
    if (+s.level !== 3 || /useful|boost|quest|money|profit|equipment|items|tips|buffs|terminology|summary|comparison|location|perks|bind|passive|how many|calculation|limitation|obtaining|unlock|notes|armour|weapon|setup|where to|other sources|^alternative methods$/i.test(s.line + " " + t2) || /^alternative methods$/i.test(s.line)) continue;
    const body = bodyOf(s.line), name = clean(s.line).trim(), text = firstProse(body);
    if (name.length > 60 || GE.test(text) || GE.test(name)) continue;
    any.push({ from: 1, to: 120, name, alt: /alternative|alternate|other|recurring|repeatable/i.test(t2), xph: findXph(body), text, any: true });
    if (any.length >= 6) break;
  }
  return { title, methods, any };
}

export async function build(api) {
  const out = {};
  for (const k of SKILLS) {
    // 1. the wiki's ironman guide; 2. the normal guide without anything that needs the Grand Exchange; 3. method list without levels
    const iron = await parsePage(api, ironPage(k), k);
    let pick = null;
    if (iron && iron.methods.filter(m => !m.alt).length >= 2) pick = { page: iron.title, iron: true, methods: iron.methods };
    if (!pick) for (const p of pagesFor(k)) { const g = await parsePage(api, p, k); if (g && g.methods.filter(m => !m.alt).length >= 2) { pick = { page: g.title, iron: false, methods: g.methods }; break; } }
    if (!pick && iron && iron.any.length) pick = { page: iron.title, iron: true, methods: iron.any };
    if (OVERRIDE[k]) pick = { page: (iron && iron.title) || (pick && pick.page) || null, iron: true, methods: OVERRIDE[k].map(m => ({ alt: false, xph: 0, text: "", any: m.from === 1 && m.to === 120, ...m })) };
    out[k] = pick || { page: iron ? iron.title : null, iron: !!iron, methods: [] };
  }
  return out;
}

if (typeof process !== "undefined" && process.argv[1] && process.argv[1].endsWith("training.mjs")) {
  const UA = { "user-agent": "rs3-planner (github.com/Irianveensma/RS3-Planner)" };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const api = async p => { for (let a = 0; a < 4; a++) { try { const r = await fetch("https://runescape.wiki/api.php?" + new URLSearchParams({ format: "json", formatversion: "2", ...p }), { headers: UA }); const j = await r.json(); await sleep(400); return j; } catch (e) { await sleep(3000); } } throw new Error("api failed"); };
  const out = await build(api);
  const n = Object.values(out).filter(v => v.methods.length).length;
  if (n < 15) throw new Error("only " + n + " skills with methods");
  fs.writeFileSync("data/training.json", JSON.stringify(out, null, 1));
  console.log(n, "skills with methods");
}
