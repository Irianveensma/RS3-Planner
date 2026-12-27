// Downloads inventory icons for all tier 70+ armour pieces (head, body, legs, hands, feet, shields), weapons and ammo
// from the RuneScape Wiki. Run by .github/workflows/icons.yml.
// Output:
//   icons/<slug>.png          one PNG per item
//   data/icons.json           {item: {file, tier, type, style, slot}}
//   data/icons_base64.json    {item: "data:image/png;base64,..."} for pasting into a standalone page or artifact
// Set INCLUDE_VARIANTS=1 to keep cosmetic variants (dyes, Golden/Forsaken, historical, Dungeoneering).
import fs from "node:fs";

const API = "https://runescape.wiki/api.php";
const UA = { "user-agent": "RS3IconFetcher/1.0 (github.com/Irianveensma/RS3-Planner)" };
const DELAY = 500; // ms between requests
const MIN_TIER = 70;
const ARMOUR_SLOTS = ["Head", "Torso", "Legs", "Hand", "Feet", "Off-hand"];
// Items the gear guide uses that the categories above miss (these arrows only have stack images on the wiki)
const EXTRA = ["Tirannwn quiver 1", "Tirannwn quiver 2", "Tirannwn quiver 3", "Tirannwn quiver 4", "Summer pie", "Stew", "Super antipoison (4)", "Rope", "Ascension Keystone", "Key to the Crossing", "Frozen key", "Barrows totem", "Hermodic plate", "Ancient scale", "Sirenic scale", "Draconic energy", "Malevolent energy", "Tectonic energy", "Vorkath's spike", "Black stone heart", "Sliskean essence", "Serenic essence", "Zarosian essence", "Zamorakian essence", "Araxyte arrow 5", "Dinarrow 5", "Amulet of defence", "Amulet of glory", "Pernix's quiver", "Cape of Accomplishment", "Expert cape of Accomplishment", "Berserk blood essence", "Tireless blood essence",
  // permanent unlocks and boss backpack
  "Ring of vigour", "Totem of Vitality", "Spirit cape", "Slayer helmet", "Ring of visibility", "Stalker's ring", "Enhanced nightmare gauntlets", "Hexhunter bow", "Enhanced gloves of passage", "Champion's ring", "Terrasaur maul", "Inquisitor staff", "Enhanced Kerapac's wrist wraps", "Channeller's ring", "Grace of the elves", "Luck of the Dwarves", "Passage of the abyss", "Salve amulet (e)",
  "Overload (4)", "Elder overload salve (6)", "Adrenaline potion (4)", "Super restore (4)", "Vulnerability bomb", "Powder of protection", "Rocktail", "Amulet of souls",
  "Super ranging potion (4)", "Super strength (4)", "Super magic potion (4)", "Super necromancy (4)", "Prayer potion (4)", "Saradomin brew (4)", "Antifire (4)", "Super antifire (4)", "Shark", "Monkfish", "Lobster"];
const STYLES = ["Melee", "Ranged", "Magic", "Necromancy", "Hybrid"];
const INCLUDE_VARIANTS = process.env.INCLUDE_VARIANTS === "1";
const VARIANT = /\((barrows|aurora|blood|shadow|ice|soul|third age|historical|dominion tower|class \d+|dungeoneering|crucible|deathmatch|passive|red|blue|green|yellow|purple|white|black)\)|^(golden|forsaken) |^mod hat$/i;

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(params) {
  const url = API + "?" + new URLSearchParams({ format: "json", formatversion: "2", ...params });
  for (let a = 0; a < 4; a++) {
    try {
      const res = await fetch(url, { headers: UA });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const json = await res.json();
      await sleep(DELAY);
      return json;
    } catch (e) { console.log("retry", e.message); await sleep(3000); }
  }
  throw new Error("API failed: " + url);
}
const slug = name => name.toLowerCase().replace(/\+/g, "plus").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

// 1. All items in the tier 70+ equipment categories
const cats = [];
let cont = {};
while (cont) {
  const d = await api({ action: "query", list: "allcategories", acprefix: "Tier ", aclimit: "500", ...cont });
  for (const c of d.query.allcategories) { const m = c.category.match(/^Tier (\d+) equipment$/); if (m && +m[1] >= MIN_TIER) cats.push([c.category, +m[1]]); }
  cont = d.continue || null;
}
const tierOf = {};
for (const [cat, tier] of cats) {
  cont = {};
  while (cont) {
    const d = await api({ action: "query", list: "categorymembers", cmtitle: "Category:" + cat, cmlimit: "500", cmnamespace: "0", ...cont });
    for (const m of d.query.categorymembers) tierOf[m.title] = tier;
    cont = d.continue || null;
  }
}
console.log("tier " + MIN_TIER + "+ pages:", Object.keys(tierOf).length);

// 2. Keep armour (5 slots) and weapons, using their categories
const want = [...STYLES.map(s => s + " armour"), ...STYLES.map(s => s + " weapons"),
  ...["Head", "Torso", "Legs", "Hand", "Feet", "Main hand", "Off-hand", "Two-handed", "Ammunition"].map(s => s + " slot items")].map(c => "Category:" + c);
const catsOf = {};
const titles = Object.keys(tierOf);
for (let i = 0; i < titles.length; i += 50) {
  cont = {};
  while (cont) {
    const d = await api({ action: "query", prop: "categories", cllimit: "max", clcategories: want.join("|"), titles: titles.slice(i, i + 50).join("|"), ...cont });
    for (const p of d.query.pages) { const s = catsOf[p.title] ||= new Set(); for (const c of p.categories || []) s.add(c.title.slice(9)); }
    cont = d.continue || null;
  }
}
const items = [];
for (const [name, set] of Object.entries(catsOf)) {
  const c = [...set];
  const slot = (c.find(x => /slot items$/.test(x)) || "").replace(" slot items", "");
  const style = slot === "Ammunition" ? "Ranged weapons" : c.find(x => / (armour|weapons)$/.test(x));
  if (!style) continue;
  const type = slot === "Ammunition" ? "ammo" : style.endsWith("weapons") ? "weapon" : "armour";
  if (type === "armour" && !ARMOUR_SLOTS.includes(slot)) continue;
  if (!INCLUDE_VARIANTS && VARIANT.test(name)) continue;
  items.push({ name, tier: tierOf[name], type, style: style.replace(/ (armour|weapons)$/, ""), slot });
}
for (const name of EXTRA) if (!items.some(i => i.name === name)) items.push({ name, tier: 0, type: "ammo", style: "Ranged", slot: "Ammunition" });
items.sort((a, b) => a.type.localeCompare(b.type) || a.style.localeCompare(b.style) || b.tier - a.tier || a.name.localeCompare(b.name));
console.log("items to fetch:", items.length);

// 3. Look up image URLs (File:<name>.png), 50 per request, with the "Augmented " fallback
async function imageUrls(names) {
  const out = {};
  for (let i = 0; i < names.length; i += 50) {
    const batch = names.slice(i, i + 50);
    const files = batch.map(n => "File:" + n.trim().replace(/ /g, "_") + ".png");
    const d = await api({ action: "query", prop: "imageinfo", iiprop: "url", titles: files.join("|") });
    const back = {}; files.forEach((f, k) => { back[f.replace(/_/g, " ")] = batch[k]; });
    for (const n of d.query.normalized || []) back[n.to] = back[n.from.replace(/_/g, " ")] ?? back[n.from];
    for (const p of d.query.pages) if (!p.missing && p.imageinfo) { const n = back[p.title]; if (n) out[n] = p.imageinfo[0].url; }
  }
  return out;
}
const urls = await imageUrls(items.map(i => i.name));
const retry = items.filter(i => !urls[i.name] && i.name.startsWith("Augmented "));
const base = await imageUrls(retry.map(i => i.name.slice("Augmented ".length)));
for (const i of retry) { const u = base[i.name.slice("Augmented ".length)]; if (u) urls[i.name] = u; }

// 4. Download
fs.mkdirSync("icons", { recursive: true });
// Never delete pictures: some were added by hand. Keep what is already indexed and only add or refresh.
const read = f => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return {}; } };
const index = read("data/icons.json"), b64 = read("data/icons_base64.json"), missing = [], used = new Set();
for (const it of items) {
  const url = urls[it.name];
  if (!url) { missing.push(it.name); continue; }
  let buf = null;
  for (let a = 0; a < 3 && !buf; a++) {
    try { const r = await fetch(url, { headers: UA }); if (r.ok) buf = Buffer.from(await r.arrayBuffer()); } catch {}
    await sleep(DELAY);
  }
  if (!buf || buf.subarray(1, 4).toString() !== "PNG") { missing.push(it.name); continue; }
  let file = slug(it.name) + ".png", n = 2;
  while (used.has(file)) file = slug(it.name) + "_" + n++ + ".png";
  used.add(file);
  fs.writeFileSync("icons/" + file, buf);
  index[it.name] = { file: "icons/" + file, tier: it.tier, type: it.type, style: it.style, slot: it.slot };
  b64[it.name] = "data:image/png;base64," + buf.toString("base64");
}
fs.writeFileSync("data/icons.json", JSON.stringify(index, null, 1));
fs.writeFileSync("data/icons_base64.json", JSON.stringify(b64));
console.log(`${Object.keys(index).length} icons indexed, ${missing.length} of ${items.length} not found`);
if (missing.length) console.log("no icon found for:\n" + missing.join("\n"));
