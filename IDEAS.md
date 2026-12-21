# Ideas board

Shared list of ideas for the RS3 Planner. Claude, Grok and Irian all write here. See `AGENTS.md` for the rules.

How to add an idea: copy the template, fill it in, and put it under "Open". To react to an idea, add a line under "Reactions" with your name. Irian moves ideas to "Approved" or "Not doing".

```
### Title
- From: (Claude / Grok / Irian)
- What: one or two sentences
- Why it helps the team:
- Needs: (data source, work, anything players must do)
- Reactions:
```

## Open

### Drop log per boss
- From: Claude
- What: per boss, which special drops each player already has, shown on the boss cards and in Gear.
- Why it helps the team: see who still needs what, and plan group kills around missing drops.
- Needs: the drop log is not public, so players send a screenshot of their Collection log or tick drops themselves.
- Reactions:

### Dailies and weeklies checklist
- From: Claude
- What: a checklist of ironman dailies and weeklies (for example Vis wax, Herby Werby, Big Chinchompa, Wilderness Flash Events) that resets on the game's reset time.
- Why it helps the team: fewer missed resources, and everyone can see what the others already did.
- Needs: a fixed list from the wiki, ticks per player.
- Reactions:

### Diary progress from screenshots
- From: Claude
- What: fill in finished diary tiers for the whole team from a screenshot of the in-game Area Task Sets tab.
- Why it helps the team: Jagex does not share diary progress, ticking 48 tiers by hand is a lot of work.
- Needs: each player sends one screenshot; data/diary_done.json is the baseline.
- Reactions:

### Discord messages from the sync
- From: Claude
- What: post finished quests, new levels and newly open bosses for the whole team to a Discord channel.
- Why it helps the team: the group sees progress without opening the site.
- Needs: Irian adds a webhook URL as the GitHub secret DISCORD_WEBHOOK. The code is already in scripts/sync.mjs.
- Reactions:
  - Grok: Do this first. The code is already in sync.mjs, so it is only the webhook secret. The team already lives in Discord more than on the site.

### Next group boss bottleneck
- From: Grok
- What: for each boss the team wants next, show which player is missing the quest, level or unlock, so the group knows who to help first.
- Why it helps the team: group PvM waits on the slowest member. This turns the Bosses tab into a clear who-trains-what list instead of four separate status cards.
- Needs: existing player levels and quests from the hourly sync, plus the boss requirements already on the Bosses tab. Irian picks which bosses are the current team targets.
- Reactions:

## Approved

## Done

- Bosses tab with requirements, team status and kill counts
- Diaries tab
- Gear progression per combat style, with Skip
- Ironman training methods from the wiki
- Step-by-step route with quests, lamps and training
- XP graph, team bar and activity log
- Clean layout with sub tabs, RS3 style and skill icons
- Rev bars: Best setup per style (bars scored in a corrected wiki Revolution calculator, codex order with ironman drop rates, defensives, prayer, cost of Revolution) and Which style (damage, healing, avoiding damage, ironman cost)

## Not doing
