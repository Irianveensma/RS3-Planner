// Reads the RuneScape Wiki training guides into data/training.json, so the planner can show the method for each player's current level:
// { skill: { page, methods: [{ from, to, name, alt, xph, text }] } }
// Level ranges come from section headings such as "Levels 76-83: Safecracking in Asgarnia" or "Playing harps - level 75+".
// Run weekly by .github/workflows/revbars.yml. Works in Node and, for testing, in a browser on runescape.wiki (pass a fetch-like api()).
import fs from "node:fs";

export const SKILLS = ["Attack","Defence","Strength","Constitution","Ranged","Prayer","Magic","Cooking","Woodcutting","Fletching","Fishing","Firemaking","Crafting","Smithing","Mining","Herblore","Agility","Thieving","Slayer","Farming","Runecrafting","Hunter","Construction","Summoning","Dungeoneering","Divination","Invention","Archaeology","Necromancy"];
const MELEE = ["Attack", "Strength", "Defence", "Constitution"];
export const pagesFor = k => MELEE.includes(k) ? ["Pay-to-play_Melee_training"] : [`Pay-to-play_${k}_training`, `${k}_training`];

const RANGE = [
  /^Levels?\s*(\d+)(?:\s*\/\s*\d+)?\s*(?:[-–—]\s*(\d+)\+?|(\+))?\s*(?:[:\-–—]\s*(.*))?$/i,              // Levels 76-83: name / Level 55+: name / Levels 1-42
  /^(.+?)\s*[-–—(,]\s*(?:from\s*)?levels?\s*(\d+)\s*(?:[-–—]\s*(\d+))?\+?\)?\s*(?:[-–—].*)?$/i,       // Playing harps - level 75+ / Pickpocketing (levels 62-120+)
  /^(.+?)\s*\((?:levels?\s*)?(\d+)\s*[-–—]\s*(\d+)\+?\)$/i,
];
const BARE = /^(\d+)\s*[-–—]\s*(\d+)\+?$/;
export function parseHeading(line) {
  const l = line.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
  let m = l.match(RANGE[0]);
  if (m) return { from: +m[1], to: m[2] ? +m[2] : null, name: (m[4] || "").trim() };
  m = l.match(BARE); if (m) return { from: +m[1], to: +m[2], name: "", bare: true };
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

// Guides without usable level sections: short methods that hold at every level (ironman friendly)
const OVERRIDE = {
  Herblore: [{ from: 1, to: 120, name: "Highest potion you have herbs for", text: "Make the highest-level potion you have the herbs and secondaries for. Combination potions and overloads later give the most XP per herb." },
             { from: 1, to: 120, name: "Herby Werby", alt: true, text: "A Herblore minigame in Anachronia that needs no ingredients: you gather herbs during the game." }],
  Smithing: [{ from: 1, to: 120, name: "Smith from your own bars", text: "Smith the best metal you have enough bars for, and only the last upgrade step of an item (for example +4 to +5): much faster for the same bars." },
             { from: 1, to: 120, name: "Burial armour (Artisans' Workshop)", alt: true, text: "With a large stock of bars, forging burial armour in the Artisans' Workshop is the fastest way through the levels." },
             { from: 89, to: 120, name: "Corrupted ore at Senntisten", alt: true, text: "Smelt corrupted ore in the Senntisten forge for fast Smithing XP, without needing bars." }],
  Summoning: [{ from: 1, to: 120, name: "Best pouch you have charms for", text: "Infuse the highest-level pouch you have charms and secondaries for. As an ironman your charms come from Slayer and bossing, so save them up." }],
  Firemaking: [{ from: 1, to: 120, name: "Bonfires with your best logs", text: "Add your highest logs to a bonfire: AFK and also raises your life points boost." },
               { from: 1, to: 120, name: "Book of Char", alt: true, text: "After The Firemaker's Curse, the Book of Char Distraction & Diversion gives very fast Firemaking XP." }],
  Dungeoneering: [{ from: 1, to: 120, name: "Complete dungeons", text: "Large dungeons at the highest complexity you can do, ideally in a group." },
                  { from: 1, to: 120, name: "Sinkholes", alt: true, text: "Twice a day, a group of five, for DG lamps." },
                  { from: 50, to: 120, name: "Elite Dungeons", alt: true, text: "Elite Dungeons give good Dungeoneering XP along with their drops." }],
};

export async function build(api) {
  const out = {};
  for (const k of SKILLS) {
    let sec = null, title = null;
    for (const p of pagesFor(k)) { const r = await api({ action: "parse", page: p, prop: "sections", redirects: "1" }); if (!r.error) { sec = r.parse.sections; title = r.parse.title; break; } }
    if (!sec) { out[k] = { page: null, methods: [] }; continue; }
    const wt = (await api({ action: "parse", page: title, prop: "wikitext" })).parse.wikitext;
    // split the page into sections by heading line, in order, so index i matches sec[i]
    const parts = wt.split(/\n(?==+[^=\n].*?=+\s*\n)/);
    const bodyOf = line => { const re = new RegExp("^=+\\s*" + line.replace(/<[^>]+>/g, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s*") + "\\s*=+", "i"); return parts.find(p => re.test(p.replace(/<[^>]+>/g, "").replace(/'''?/g, ""))) || ""; };
    const methods = []; let top = "";
    for (let i = 0; i < sec.length; i++) {
      const s = sec[i];
      if (+s.level === 2) top = s.line;
      const h = parseHeading(s.line); if (!h) continue;
      const nx = sec[i + 1] && +sec[i + 1].level > +s.level ? parseHeading(sec[i + 1].line) : null;
      if (nx && nx.bare) continue; // the finer sub-ranges below carry the methods
      if (/quests? for/i.test(top)) continue;
      let name = h.name;
      const body = bodyOf(s.line);
      if (!name) { const child = sec[i + 1] && +sec[i + 1].level > +s.level && !parseHeading(sec[i + 1].line) ? sec[i + 1].line : ""; const link = (body.replace(/^=+.*=+\s*$/m, "").match(/\[\[(?!File:|Image:|Category:)([^\]|#]+)(?:\|([^\]]+))?\]\]/i) || []); name = child || link[2] || link[1] || ""; }
      name = clean(name).replace(/\s+/g, " ").trim();
      if (!name || name.length > 80) continue;
      const alt = /alternative|other|profitable|recurring|non-combat|money/i.test(top);
      if (/^(fastest )?methods/i.test(name)) name = "";
      if (!name) { const link = (body.match(/\[\[(?!File:|Image:|Category:)([^\]|#]+)(?:\|([^\]]+))?\]\]/i) || []); name = clean(link[2] || link[1] || ""); }
      if (!name) continue;
      methods.push({ from: h.from, to: h.to, name, alt, xph: findXph(body), text: firstProse(body) });
    }
    // fill open ranges of the main path from the next main method
    const main = methods.filter(m => !m.alt).sort((a, b) => a.from - b.from);
    main.forEach((m, j) => { if (!m.to) m.to = main[j + 1] && main[j + 1].from > m.from ? main[j + 1].from : 120; });
    methods.filter(m => m.alt && !m.to).forEach(m => m.to = 120);
    // guides without level sections: list the methods they describe, for every level
    if (!methods.length) {
      let t2 = "";
      for (let i = 0; i < sec.length; i++) {
        const s = sec[i]; if (+s.level === 2) t2 = s.line;
        if (+s.level !== 3 || /useful|boost|quest|money|equipment|items|tips|buffs|terminology|summary|comparison|location|perks|bind|passive|how many|calculation|limitation/i.test(s.line + " " + t2)) continue;
        const body = bodyOf(s.line), name = clean(s.line).trim();
        if (name.length > 60) continue;
        methods.push({ from: 1, to: 120, name, alt: /alternative|other|profitable|recurring/i.test(t2), xph: findXph(body), text: firstProse(body), any: true });
        if (methods.length >= 6) break;
      }
    }
    if (OVERRIDE[k]) methods.splice(0, methods.length, ...OVERRIDE[k].map(m => ({ alt: false, xph: 0, text: "", any: m.from === 1 && m.to === 120, ...m })));
    out[k] = { page: title, methods };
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
