# RS3 Planner: guide for AI agents

This file is for every AI agent that works on this repo (Claude, Grok via Hermes, or any other). Read it fully before you change anything. `CLAUDE.md` points here too.

## What this is

A RuneScape 3 planner for a Group Ironman team: IJzerIriyin (owner), K UMA, TheBertimus and Windwastaken.

- Website: https://irianveensma.github.io/RS3-Planner/ (GitHub Pages, built from `main`)
- There is also a copy as a Claude artifact. **GitHub is the source.** The Claude copy follows GitHub; never change only the Claude copy.

## Hard rules

1. **Ironman only.** Nothing that depends on the Grand Exchange: no buying, selling, prices or "buy from GE" methods. Group trading inside the team is fine.
2. **No em dashes** anywhere: not in copy, not in code comments, not in commit messages.
3. **Design:** never use these patterns: harsh gradients, Lucide icons, pure white backgrounds, rainbow colours, drop shadows everywhere, 3 feature cards in a row, emoji, frosted or liquid glass, Inter, Geist or Space Grotesk, coloured left border lines on cards, fake testimonials, bento grids, terminal-window visuals, "It's not X, it's Y" copy, checkmark bullet lists, 3 pricing tiers, sparkle icons, animated arrows, hover animations on everything, neon colours, plain pastel colours, purple-and-black schemes, radial glows or orbs, dot-pattern backgrounds. Do show skeleton loaders while data loads.
4. **Style:** RS3 look, after the modern in-game interface: dark blue panels (`--bg #0c141b`, `--card #14212c`, `--edge #34505f`), gold titles (`--gold #f2c35a`), orange accent (`--acc #f0a63c`). Fonts: Alegreya (titles) and Alegreya Sans (text). Skill icons come from `data/skill_icons.json` (RuneScape Wiki).
5. **Layout:** every tab has the same order: title, one short line, sub tabs (`.snav`, parts marked `data-sv`), then the content. Long explanations go in the small notes at the bottom. One player switcher: the team cards at the top.
6. **Always push to GitHub** after a change, and keep the site working: test locally before pushing.
7. Data from the wiki or Jagex is never made up. If something is not public (diary progress, kill counts), say so in the UI and let players fill it in.

## How it is built

- `index.html`: the whole app (HTML, CSS and JS in one file, no build step).
- Tabs: Quests (Do next, All quests, Route, Training), Diaries, Bosses (with a gear setup per boss), Gear (Your path, All gear, Compare, Unlocks), Rev bars (Bars, Manual bar, Ability unlocks), Team (Players, XP gained, Activity).
- `team.json`: owner and teammates.
- `scripts/*.mjs` run in GitHub Actions (Node 20) and write `data/*.json`:
  - `sync.mjs` (every 5 minutes, `.github/workflows/sync.yml`): levels, XP and quests per player, XP history (`history.json`), Adventurer's Log (`events.json`), Crystal Math Labs updates, optional Discord webhook (secret `DISCORD_WEBHOOK`).
  - `bosses.mjs`, `diaries.mjs`, `training.mjs`, `revbars.mjs`, `skillicons.mjs` (weekly, `revbars.yml`): wiki data.
  - `wiki.mjs`, `icons.mjs`: quest and gear data and icons.
- In the browser the page refreshes player data live through the RuneScape Wiki relay (`runescape.wiki/cors/...`).
- The Claude copy cannot fetch other sites; it reads the data files next to the page and stores team data, kill counts and ticks in its own storage.

## Working together

- Ideas and plans for new features go in `IDEAS.md`, not straight into code. Add your name (Claude, Grok, Irian) and a short reason. Read and react to what the others wrote.
- Irian decides what gets built. Mark an idea "Approved" only when he says so.
- One agent at a time changes `index.html`: pull first, keep commits small, write in the commit message what you changed.

## Only current game information
RuneScape 3 is being rebalanced, so items and skills change often. Before adding or changing a fact, check the live wiki page and its update history. Do not use old guides, videos or numbers (2016, 2020 and the like) unless the live page shows the thing has not changed. Rank gear by what it does now, not by the level needed to use it. Gear tiers are read from the wiki every night (scripts/tiers.mjs); do not overrule them by hand without a note saying why.

## Icons before text
Irian wants every feature to be icon based: show items, bosses, skills and styles as pictures, keep text short, and put longer explanations behind a button. This applies to every new feature too.
