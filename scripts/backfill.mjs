// One-off: fill data/history.json backwards with what Runepixels still has (XP gained between a time and now),
// so the graphs don't start empty. XP at time t = XP now - XP gained since t. Only adds points older than the first saved one.
import fs from "node:fs";
const UA = { "user-agent": "rs3-planner (github.com/Irianveensma/RS3-Planner)", "content-type": "application/json" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const H = JSON.parse(fs.readFileSync("data/history.json", "utf8"));
const team = JSON.parse(fs.readFileSync("team.json", "utf8"));
const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const names = [["me", team.owner], ...team.team.map(n => [slug(n), n])];
const now = new Date();
for (const [k, name] of names) {
  const L = H[k]; if (!L || !L.length) { console.log(k, "no own history yet"); continue; }
  const p = await fetch("https://api.runepixels.com/api/v1/players/" + encodeURIComponent(name.toLowerCase()), { headers: UA }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!p || !p.id) { console.log(k, "not on Runepixels"); continue; }
  const cur = L[L.length - 1][1], first = L[0][0];
  const pts = [];
  for (let h = 96; h >= 1; h--) {
    const t = new Date(now - h * 3600e3); if (t / 1000 >= first) continue;
    const g = await fetch(`https://api.runepixels.com/api/v1/players/${p.id}/xp`, { method: "POST", headers: UA, body: JSON.stringify({ from: t.toISOString(), to: now.toISOString() }) }).then(r => r.ok ? r.json() : null).catch(() => null);
    await sleep(300);
    if (!g || !Array.isArray(g.skills) || g.skills.length < 29) continue;
    const xp = cur.map((x, i) => Math.max(0, x - (g.skills[i].xp || 0)));
    const last = pts[pts.length - 1];
    if (!last || last[1].some((x, i) => x !== xp[i])) pts.push([Math.floor(t / 1000), xp]);
  }
  // the oldest point equals the start of Runepixels' tracking; keep it as the baseline
  H[k] = [...pts, ...L];
  console.log(k, "added", pts.length, "points from Runepixels");
}
fs.writeFileSync("data/history.json", JSON.stringify(H));
