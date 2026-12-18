// Fetches quest progress and levels for the owner and the team, and writes data/status.json and data/players.json.
// Runs in GitHub Actions every 6 hours. Data: Runepixels (reads the official hiscores and RuneMetrics),
// with the official hiscores as a fallback when a RuneMetrics profile is private.
import fs from "node:fs";
const LOG = { checked: new Date().toISOString(), results: {} };

const UA = { "user-agent": "rs3-planner (github.com/Irianveensma/RS3-Planner)" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const team = JSON.parse(fs.readFileSync("team.json", "utf8"));
const slug = n => n.trim().toLowerCase().replace(/\s+/g, "_");

async function getJson(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(url + " -> " + r.status);
  return r.json();
}

async function fromRunepixels(name) {
  const enc = encodeURIComponent(name.toLowerCase());
  // Opening the player's page asks Runepixels to refresh the player.
  try { await fetch(`https://runepixels.com/players/${enc}/quests`, { headers: UA }); } catch {}
  await sleep(15000);
  const p = await getJson(`https://api.runepixels.com/api/v1/players/${enc}`);
  if (!p || !p.id || !Array.isArray(p.skills)) throw new Error("player not found on Runepixels");
  const quests = await getJson(`https://api.runepixels.com/api/v1/players/${p.id}/quests`);
  const open = {};
  for (const q of quests) if (q.status === 1 || q.status === 2) open[q.name.replace(/ \(miniquest\)$/, "")] = q.status;
  return { synced: p.lastTrack || new Date().toISOString(), player: p.name || name, qp: p.questPoints, levels: p.skills.slice(0, 29).map(s => s.level), open };
}

async function fromHiscores(name) {
  const r = await fetch(`https://secure.runescape.com/m=hiscore/index_lite.ws?player=${encodeURIComponent(name)}`, { headers: UA });
  if (!r.ok) throw new Error("hiscores " + r.status);
  const rows = (await r.text()).trim().split(/\s+/).map(x => x.split(","));
  const levels = rows.slice(1, 30).map(x => Math.max(1, +x[1]));
  if (levels.length !== 29 || levels.some(isNaN)) throw new Error("bad hiscore data");
  return { synced: new Date().toISOString(), player: name, qp: null, levels, open: null };
}

const same = (a, b) => a && b && JSON.stringify([a.qp, a.levels, a.open]) === JSON.stringify([b.qp, b.levels, b.open]);
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };

// Owner: Runepixels only, keep the old file if it fails.
try {
  const me = await fromRunepixels(team.owner);
  const old = read("data/status.json", null);
  if (!same(me, old)) { fs.writeFileSync("data/status.json", JSON.stringify(me)); console.log("owner updated"); }
  else console.log("owner unchanged");
  LOG.results[team.owner] = "runepixels";
} catch (e) { console.log("owner skipped:", e.message); LOG.results[team.owner] = "failed: " + e.message; }

// Team: Runepixels, then hiscores. Keep old data for a player if both fail.
const oldP = read("data/players.json", {});
const out = {};
for (const name of team.team) {
  const id = slug(name);
  let v = null;
  try { v = await fromRunepixels(name); LOG.results[name] = "runepixels"; }
  catch (e) {
    console.log(name, "Runepixels failed:", e.message);
    try { v = await fromHiscores(name); LOG.results[name] = "hiscores (Runepixels: " + e.message + ")"; }
    catch (e2) { console.log(name, "hiscores failed:", e2.message); LOG.results[name] = "failed: " + e.message + " / " + e2.message; }
  }
  out[id] = v ? (same(v, oldP[id]) ? oldP[id] : v) : (oldP[id] || { player: name, pending: true });
}
fs.writeFileSync("data/players.json", JSON.stringify(out));
console.log("team done:", Object.keys(out).join(", "));
fs.writeFileSync("data/log.json", JSON.stringify(LOG, null, 1));
