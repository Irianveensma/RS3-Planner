// Pulls quest XP rewards and post-quest rewards from the RuneScape Wiki into data/wiki_rewards.json.
// Run by .github/workflows/wiki.yml. Output: {quest: {x: main XP, y: post-quest XP, p: post-quest notes}}
// XP entries: [skill or "a/b/c" choices or "*" for any skill, amount (0 = unknown), 1 if lamp/choice, min level].
import fs from "node:fs";
const UA = { "user-agent": "rs3-planner (github.com/Irianveensma/RS3-Planner)" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const names = JSON.parse(fs.readFileSync("data/quests.json", "utf8")).map(q => q.n);
const SK = ["Attack","Defence","Strength","Constitution","Ranged","Prayer","Magic","Cooking","Woodcutting","Fletching","Fishing","Firemaking","Crafting","Smithing","Mining","Herblore","Agility","Thieving","Slayer","Farming","Runecrafting","Hunter","Construction","Summoning","Dungeoneering","Divination","Invention","Archaeology","Necromancy"];
const COMBAT = ["Attack","Strength","Defence","Constitution","Ranged","Magic","Prayer","Necromancy"];
const fix = s => { s = s.trim(); s = s[0].toUpperCase() + s.slice(1).toLowerCase(); return s === "Hitpoints" ? "Constitution" : s === "Range" ? "Ranged" : s; };
const LAMP = /lamp|tome|book of knowledge|\bstar\b|survivor|prismatic|genie|choice|any skill|in either|one of|of your choos|skill of/i;

const clean = s => s
  .replace(/\{\{(?:scl|sc|skill clickpic|sic|plink|plinkp|NPC)\|([^}|]+)[^}]*\}\}/gi, "$1")
  .replace(/\{\{(?:skill xp|sxp)\|([^|}]+)\|([^|}]+)[^}]*\}\}/gi, (m, a, b) => `${(+b.replace(/,/g, "")).toLocaleString("en-GB")} ${a.trim()} XP`)
  .replace(/\{\{(?:skillreq)\|([^|}]+)\|([^|}]+)[^}]*\}\}/gi, "level $2 $1")
  .replace(/\{\{(?:coins)\|([^|}]+)[^}]*\}\}/gi, "$1 coins")
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1").replace(/\{\{[^}]*\}\}/g, "")
  .replace(/'''?/g, "").replace(/<[^>]+>/g, "").replace(/^\s*\|?\s*[*;:]+\s*/, "").replace(/\s+/g, " ").trim();

function block(t) { const i = t.search(/\{\{Quest rewards/i); if (i < 0) return ""; let d = 0, j = i;
  for (; j < t.length; j++) { if (t.startsWith("{{", j)) { d++; j++; } else if (t.startsWith("}}", j)) { d--; j++; if (!d) break; } } return t.slice(i, j); }
function params(b) { const out = {}; let d = 0, l = 0, cur = null, buf = "";
  for (let i = 0; i < b.length; i++) { const c = b.slice(i, i + 2);
    if (c === "{{") { d++; if (d > 1) buf += c; i++; continue; }
    if (c === "}}") { d--; if (d >= 1) buf += c; i++; continue; }
    if (c === "[[") { l++; buf += c; i++; continue; } if (c === "]]") { l--; buf += c; i++; continue; }
    if (d === 1 && l === 0 && b[i] === "|") { if (cur) out[cur] = buf; const m = b.slice(i + 1).match(/^\s*([a-z ]+?)\s*=/i);
      if (m) { cur = m[1].toLowerCase(); i += m[0].length; buf = ""; } else { cur = null; buf = ""; } continue; }
    buf += b[i]; }
  if (cur) out[cur] = buf; return out; }
function lineXP(l) { const out = [];
  const xs = [...l.matchAll(/\{\{\s*(?:skill xp|sxp)\s*\|\s*([^|}]+?)\s*\|\s*([\d,.]+)/gi)].map(m => [fix(m[1]), +m[2].replace(/,/g, "")]);
  const named = [...new Set([...l.matchAll(/\{\{\s*(?:scl|sc|skill clickpic|skillclickpic|scm)\s*\|\s*([^|}]+)/gi)].map(m => fix(m[1])).filter(s => SK.includes(s)))];
  const lamp = LAMP.test(l.replace(/\{\{[^}]*\}\}/g, ""));
  const lv = (l.match(/level (\d+) or (?:higher|above)|level (\d+)\+|\((\d+)\+\)/i) || []).slice(1).find(Boolean);
  if (xs.length) { const seen = new Set();
    for (const [s, n] of xs) {
      if (SK.includes(s) && !lamp) { out.push([s, n, 0, 0]); continue; }
      let ch = named.length ? named : SK.includes(s) ? [s] : s === "Combat" ? COMBAT : ["*"];
      const k = ch.join("/"); if (seen.has(k) && ch.length > 1) continue; seen.add(k);
      out.push([k, n, 1, lv ? +lv : 0]); } }
  else if (/\[\[[^\]]*(lamp|tome)[^\]]*\]\]|\b(xp|experience) lamp\b/i.test(l)) out.push([named.length ? named.join("/") : "*", 0, 1, lv ? +lv : 0]);
  return out; }
const parseXP = txt => txt.split("\n").flatMap(lineXP);
const bullets = s => s.split(/\n(?=\s*\|?\s*\*)|\n\n/).map(clean).filter(x => x.length > 8 && x !== "}");

const RAW = {};
for (let i = 0; i < names.length; i += 40) {
  const batch = names.slice(i, i + 40);
  for (let a = 0; a < 4; a++) {
    try {
      const u = "https://runescape.wiki/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&redirects=1&titles=" + encodeURIComponent(batch.join("|"));
      const j = await (await fetch(u, { headers: UA })).json();
      const rd = {}; for (const x of [...(j.query.normalized || []), ...(j.query.redirects || [])]) rd[x.to] = rd[x.from] || x.from;
      for (const p of j.query.pages) if (p.revisions) RAW[batch.includes(p.title) ? p.title : (rd[p.title] || p.title)] = p.revisions[0].slots.main.content;
      break;
    } catch (e) { console.log("retry", i, e.message); await sleep(3000); }
  }
  await sleep(1000);
}
const D = {};
for (const n of names) { const t = RAW[n]; if (!t) { console.log("missing", n); continue; }
  const p = params(block(t)); const r = p.rewards || p.reward || ""; const pq = p["post quest"] || "";
  const extra = r.split("\n").filter(l => /after the quest|after completing|to claim|talk(ing)? to .{0,60}(after|again)|speak(ing)? (to|with) .{0,60}(after|again)|return to/i.test(l)).map(clean);
  const post = [...new Set([...bullets(pq), ...extra].map(x => x.slice(0, 260)))].slice(0, 6);
  const o = {}; const x = parseXP(r), y = parseXP(pq);
  if (x.length) o.x = x; if (y.length) o.y = y; if (post.length) o.p = post;
  if (Object.keys(o).length) D[n] = o; }
fs.writeFileSync("data/wiki_rewards.json", JSON.stringify(D));
console.log("quests with data:", Object.keys(D).length, "of", names.length);
