// Fetches quest progress and levels for the owner and the team, and writes data/status.json and data/players.json.
// Runs in GitHub Actions every hour. Data, in order of preference:
// 1. RuneMetrics (Jagex, live): levels from the profile, quests from the quests endpoint. Needs a public profile.
// 2. Runepixels (copies RuneMetrics, but usually only refreshes a player once a day).
// 3. Official hiscores: levels only, when the RuneMetrics profile is private.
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

// Quest names the planner knows, to check that RuneMetrics names line up
const KNOWN = new Set(JSON.parse(fs.readFileSync("data/quests.json", "utf8")).map(q => q.n));

async function fromRuneMetrics(name) {
  const enc = encodeURIComponent(name);
  // Same endpoints the RuneScape Wiki's quest checker uses (secure.runescape.com, live data)
  const q = await getJson(`https://secure.runescape.com/m=adventurers-log/api/v1/playerQuests/${enc}`);
  const list = Object.values(q.quests || {});
  if (!list.length) throw new Error("RuneMetrics quests empty (private profile?)");
  await sleep(1000);
  const h = await getJson(`https://secure.runescape.com/m=hiscore/index_lite.json?player=${enc}`);
  if (h.error || !Array.isArray(h.skills)) throw new Error("hiscore json: " + (h.error || "no skills"));
  const sk = h.skills.filter(x => x.id >= 1 && x.id <= 29).sort((a, b) => a.id - b.id);
  if (sk.length !== 29) throw new Error("hiscore json: " + sk.length + " skills");
  const open = {}, titles = new Set();
  let qp = 0;
  for (const x of list) {
    const n = x.title.replace(/ \(miniquest\)$/, "");
    titles.add(n);
    if (x.status === "COMPLETED") qp += x.qp || 0;
    else open[n] = x.status === "STARTED" ? 1 : 2;
  }
  // If the planner's quests mostly don't show up, the names have changed: let the next source take over
  const missing = [...KNOWN].filter(n => !titles.has(n));
  if (missing.length > KNOWN.size * 0.1) throw new Error(`quest names don't match (${missing.slice(0, 5).join(", ")})`);
  if (missing.length) console.log(name, "planner quests not in RuneMetrics:", missing.join(", "));
  // Extras from the hiscores: RuneScore (achievement points) and clue scrolls per tier
  const act = Object.fromEntries((h.activities || []).map(a => [a.name, Math.max(0, a.score)]));
  const clues = ["easy", "medium", "hard", "elite", "master"].map(t => act[`Clue Scrolls (${t})`] || 0);
  return { synced: new Date().toISOString(), player: q.name || h.name || name, qp: q.qp ?? qp, levels: sk.map(x => Math.max(1, x.level)), xp: sk.map(x => Math.max(0, x.xp || 0)), open, runescore: act.RuneScore || 0, clues };
}

async function fromHiscores(name) {
  const r = await fetch(`https://secure.runescape.com/m=hiscore/index_lite.ws?player=${encodeURIComponent(name)}`, { headers: UA });
  if (!r.ok) throw new Error("hiscores " + r.status);
  const rows = (await r.text()).trim().split(/\s+/).map(x => x.split(","));
  const levels = rows.slice(1, 30).map(x => Math.max(1, +x[1]));
  const xp = rows.slice(1, 30).map(x => Math.max(0, +x[2] || 0));
  if (levels.length !== 29 || levels.some(isNaN)) throw new Error("bad hiscore data");
  return { synced: new Date().toISOString(), player: name, qp: null, levels, xp, open: null };
}

const same = (a, b) => a && b && JSON.stringify([a.qp, a.levels, a.open]) === JSON.stringify([b.qp, b.levels, b.open]);
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const OLD_ME = read("data/status.json", null), OLD_P = read("data/players.json", {});

// RuneMetrics first, then Runepixels. Returns [data, source].
async function fromBest(name) {
  try { return [await fromRuneMetrics(name), "runemetrics"]; }
  catch (e) { console.log(name, "RuneMetrics failed:", e.message);
    return [await fromRunepixels(name), "runepixels (RuneMetrics: " + e.message + ")"]; }
}

// Owner: never the hiscores fallback (no quests); keep the old file if it fails.
try {
  const [me, src] = await fromBest(team.owner);
  const old = read("data/status.json", null);
  // Always write, so "last sync" shows the last check, not the last change
  fs.writeFileSync("data/status.json", JSON.stringify(me)); console.log(same(me, old) ? "owner unchanged" : "owner updated");
  LOG.results[team.owner] = src;
} catch (e) { console.log("owner skipped:", e.message); LOG.results[team.owner] = "failed: " + e.message; }

// Team: Runepixels, then hiscores. Keep old data for a player if both fail.
const oldP = read("data/players.json", {});
const out = {};
for (const name of team.team) {
  const id = slug(name);
  let v = null;
  try { const r = await fromBest(name); v = r[0]; LOG.results[name] = r[1]; }
  catch (e) {
    console.log(name, "Runepixels failed:", e.message);
    try { v = await fromHiscores(name); LOG.results[name] = "hiscores (Runepixels: " + e.message + ")"; }
    catch (e2) { console.log(name, "hiscores failed:", e2.message); LOG.results[name] = "failed: " + e.message + " / " + e2.message; }
  }
  out[id] = v || oldP[id] || { player: name, pending: true };
}
fs.writeFileSync("data/players.json", JSON.stringify(out));
console.log("team done:", Object.keys(out).join(", "));
fs.writeFileSync("data/log.json", JSON.stringify(LOG, null, 1));

// XP history for the graphs: data/history.json { key: [[unix seconds, [29 skill xp]], ...] }
// A point is added only when XP changed (so the last point is also "last active").
// Kept: every point of the last 8 days, then one point per day for 400 days.
{
  const H = read("data/history.json", {});
  const now = Math.floor(Date.now() / 1000);
  const cur = [["me", read("data/status.json", null)], ...Object.entries(read("data/players.json", {}))];
  for (const [k, v] of cur) {
    if (!v || !Array.isArray(v.xp) || v.xp.length !== 29) continue;
    const list = H[k] || (H[k] = []);
    const last = list[list.length - 1];
    if (!last || last[1].some((x, i) => x !== v.xp[i])) list.push([now, v.xp]);
    const keep = [], seenDay = new Set();
    for (let i = list.length - 1; i >= 0; i--) {
      const [t] = list[i];
      if (now - t <= 8 * 86400) { keep.push(list[i]); continue; }
      if (now - t > 400 * 86400) break;
      const day = Math.floor(t / 86400);
      if (!seenDay.has(day)) { seenDay.add(day); keep.push(list[i]); }
    }
    H[k] = keep.reverse();
  }
  fs.writeFileSync("data/history.json", JSON.stringify(H));
  console.log("history:", Object.entries(H).map(([k, l]) => k + " " + l.length).join(", "));
}

// Activity log: the Adventurer's Log keeps only the last 20 events per player, so every sync adds them to
// data/events.json { key: [[unix seconds, "text"], ...] } and the log grows over time (newest first, max 500 per player).
{
  const E = read("data/events.json", {});
  const names = [["me", team.owner], ...team.team.map(n => [slug(n), n])];
  const dec = t => t.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
  for (const [k, name] of names) {
    try {
      const r = await fetch(`https://secure.runescape.com/m=adventurers-log/rssfeed?searchName=${encodeURIComponent(name)}`, { headers: UA });
      if (!r.ok) throw new Error("rss " + r.status);
      const xml = await r.text();
      const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
        const t = (m[1].match(/<title>([\s\S]*?)<\/title>/) || [])[1], d = (m[1].match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1];
        return t && d ? [Math.floor(Date.parse(d) / 1000), dec(t)] : null;
      }).filter(x => x && x[0]);
      const list = E[k] || [], seen = new Set(list.map(x => x[0] + "|" + x[1]));
      for (const it of items) if (!seen.has(it[0] + "|" + it[1])) list.push(it);
      E[k] = list.sort((a, b) => b[0] - a[0]).slice(0, 500);
      await sleep(1000);
    } catch (e) { console.log(name, "activity log failed:", e.message); }
  }
  fs.writeFileSync("data/events.json", JSON.stringify(E));
  console.log("events:", Object.entries(E).map(([k, l]) => k + " " + l.length).join(", "));
}

// Crystal Math Labs (RS3 tracker): ask it to update each player, so a second free tracker keeps an XP history too.
// Answers: 1 ok, 2 not on hiscores, 3 negative XP gain, 4 error, 5 updated in the last 30 seconds, 6 invalid name.
{
  const res = [];
  for (const name of [team.owner, ...team.team]) {
    try { const r = await fetch(`https://crystalmathlabs.com/tracker-rs3/api.php?type=update&player=${encodeURIComponent(name)}`, { headers: UA }); res.push(name + " " + (await r.text()).trim()); }
    catch (e) { res.push(name + " failed"); }
    await sleep(2000);
  }
  console.log("crystalmathlabs:", res.join(", "));
}

// Discord: post what changed since the previous sync to the team channel (only when the DISCORD_WEBHOOK secret is set)
const HOOK = process.env.DISCORD_WEBHOOK;
if (HOOK) {
  const SKILLS = ["Attack","Defence","Strength","Constitution","Ranged","Prayer","Magic","Cooking","Woodcutting","Fletching","Fishing","Firemaking","Crafting","Smithing","Mining","Herblore","Agility","Thieving","Slayer","Farming","Runecrafting","Hunter","Construction","Summoning","Dungeoneering","Divination","Invention","Archaeology","Necromancy"];
  const NEW_ME = read("data/status.json", null), NEW_P = read("data/players.json", {});
  const pairs = [["me", OLD_ME, NEW_ME], ...Object.keys(NEW_P).map(k => [k, OLD_P[k], NEW_P[k]])];
  const lines = [];
  for (const [, o, n] of pairs) {
    if (!o || !n || !o.levels || !n.levels || n.pending) continue;
    const bits = [];
    if (o.open && n.open) {
      const done = Object.keys(o.open).filter(q => !(q in n.open));
      if (done.length) bits.push("finished " + done.map(q => `**${q}**`).join(", "));
    }
    const ups = SKILLS.map((s, i) => [s, o.levels[i], n.levels[i]]).filter(([, a, b]) => b > a);
    if (ups.length) bits.push(ups.map(([s, a, b]) => `${s} ${b}` + (b >= 99 && a < 99 ? " (99!)" : b >= 120 && a < 120 ? " (120!)" : "")).join(", "));
    if (bits.length) lines.push(`**${n.player}**: ${bits.join("; ")}`);
  }
  // Bosses the whole team can now fight that it couldn't before
  try {
    const bosses = read("data/bosses.json", []);
    const can = (st, b) => st && st.levels && st.open && b.quests.every(q => !(q in st.open)) && b.skills.every(([sk, v]) => { const i = SKILLS.indexOf(sk); return i < 0 || st.levels[i] >= v; });
    const all = (set, b) => set.every(st => can(st, b));
    const oldSet = pairs.map(p => p[1]).filter(Boolean), newSet = pairs.map(p => p[2]).filter(x => x && !x.pending);
    const opened = bosses.filter(b => b.tier !== "Free tier" && !all(oldSet, b) && all(newSet, b));
    if (opened.length) lines.push(`Now open for the whole team: ${opened.map(b => `**${b.name}**`).join(", ")}`);
  } catch (e) { console.log("boss check failed:", e.message); }
  if (lines.length) {
    const content = lines.join("\n").slice(0, 1900) + "\n<https://irianveensma.github.io/RS3-Planner/>";
    try { const r = await fetch(HOOK, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "RS3 planner", content, allowed_mentions: { parse: [] } }) }); console.log("discord:", r.status); }
    catch (e) { console.log("discord failed:", e.message); }
  } else console.log("discord: nothing new");
}
