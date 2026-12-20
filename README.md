# RS3 quest planner

Personal RuneScape 3 quest planner for a Group Ironman team: open quests sorted by reward and length, XP lamp advice, training tips and a gear guide for every combat style.

- **Site:** https://irianveensma.github.io/RS3-Planner/
- **Sync:** a GitHub Action fetches progress and levels every 5 minutes, straight from RuneMetrics (Jagex). If a profile is private it falls back to [Runepixels](https://runepixels.com) and then the official hiscores (levels only).
- **Team:** edit `team.json` to add or remove teammates. The sync runs right after you save it.
- **Manual sync:** Actions tab, "Sync and deploy", Run workflow.
- **Item icons:** `scripts/icons.mjs` downloads icons for all tier 70+ armour pieces, shields, weapons and ammo into `icons/`, with an index in `data/icons.json` and Base64 data URIs in `data/icons_base64.json`. Run it again via Actions, "Item icons".

Quest data, requirements and training methods come from the [RuneScape Wiki](https://runescape.wiki). Fan project, not affiliated with Jagex.
