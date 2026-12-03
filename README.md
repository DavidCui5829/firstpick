# First Pick

A scouting site for FRSim Rebuilt: skill ratings for the top drivers in 1v1, 2v2 and 3v3, tournament results from the last 3 official events, and a match predictor. Data is a snapshot from Nov 28, 2026.

## What's in this folder

| Path | What it is |
|---|---|
| `index.html` | The website. This is the page people open. |
| `css/style.css` | All the styling, light and dark. |
| `js/runtime.js`, `js/app.js` | The code that draws the page. |
| `data/*.js` | The stats, one file per dataset. |
| `build/` | The source the site is built from, plus helper scripts. You don't need to upload this. |

## Look at it on your computer

Double-click `index.html`, or run a local preview:

```powershell
powershell -ExecutionPolicy Bypass -File ".\build\serve.ps1"
```

Then open http://localhost:8080 in your browser. Press Ctrl+C in that window to stop it.

## Put it online (free)

The site is plain files with no server, so any static host works. The easiest is **Netlify Drop**:

1. Go to https://app.netlify.com/drop and sign in (a free account works).
2. Drag this whole folder onto the page.
3. Netlify gives you a link like `first-pick-123.netlify.app`. You can rename it in **Site settings**.

Other free options: **GitHub Pages** (put the files in a GitHub repository, then turn on Pages in its settings) or **Cloudflare Pages**.

### Your own domain (optional)

Buy a name like `firstpick.gg` from a registrar (around $10–15 a year). In your host's domain settings, add it and follow their steps to point the domain at the site. HTTPS is set up for you.

## Turning on suggestions

The Suggestions tab sends each suggestion to a free Formspree inbox, which emails it to you.

1. Make a free account at https://formspree.io and create a new form.
2. Copy the form's address. It looks like `https://formspree.io/f/abcdwxyz`.
3. Open `build/config.js` and paste it between the quotes:
   ```js
   suggestionsEndpoint: 'https://formspree.io/f/abcdwxyz'
   ```
4. Rebuild (see below) and upload the folder to Netlify again.

Until an address is set, the tab says suggestions aren't switched on yet. Formspree's free plan covers 50 suggestions a month, and every submission shows in your Formspree dashboard as well as your email.

## Updating the stats

Updates run automatically from this PC, through your signed-in FRSim tab in Chrome:

| When | What | Takes |
|---|---|---|
| Every hour (5 past) | **Light:** ratings, records, board places, ranks and all tournament data | about a minute |
| Daily at 4:00 AM | **Full:** every top-100 profile re-read; skill, head-to-head, robots, partners and smurf checks recalculated | 5-15 minutes |

The site's header shows when it last updated and counts down to the next one.

**To update by hand,** open this folder in Claude and say **"update the website"** (or "do a full update"). Claude follows `.claude/skills/update-first-pick/SKILL.md`.

**What has to be running:** this PC, Chrome with the Claude extension and a signed-in rebuilt.frsim.com tab, and the Claude app (scheduled tasks only run while it's open; a missed run happens the next time it opens). The schedules are listed under **Scheduled** in the Claude app sidebar, where you can pause or change them.

### Automatic upload to Netlify (one-time setup)

Without this, updates rebuild the site on your PC but you have to drag the folder onto Netlify yourself.

1. In Netlify, open **User settings > Applications > Personal access tokens** and create a token.
2. In PowerShell, run this with your token (don't share it with anyone, including in a chat):
   ```powershell
   [Environment]::SetEnvironmentVariable('NETLIFY_AUTH_TOKEN', 'paste-your-token-here', 'User')
   ```
3. Restart the Claude app so it picks up the new setting.

### How the pieces fit

- `build/cloud/collect.mjs` runs the collector in Node, with no browser: the top-100 boards and the event list come from FRSim's official API (key in `FRSIM_API_KEY`), and profiles, People records, event details, block counts and replays from FRSim's public game data, paced to about 8 requests a second. It loads the scoring scripts from `build/pipeline/`; the site publishes the same scripts under `/pipeline/`.
- `build/update.ps1` merges the result (`pipeline/merge.ps1`), rebuilds (`build.ps1`) and uploads (`deploy.ps1`).
- `build/page.html` is the page source; edit it, then run `build.ps1`.

The cloud collector uses FRSim's public leaderboards, profiles and event data.

### Driver OVR

Overall is **70% ranked and 30% tournaments** when a driver has both. Ranked OVR blends the modes a driver has placed in, 40% 1v1, 30% 2v2 and 30% 3v3. A mode with nothing measured (no scored games, no results) gets no score; a rating alone isn't an OVR. Only drivers with **100+ ranked games** in total (all modes and seasons) are ranked; others keep a score but get no rank.

Each mode's OVR is **active (scoring) and inactive (defense plus feeding) at 50/50 in 1v1 and 60/40 in 2v2 and 3v3**, plus an adjustment for results. Within inactive, defense counts more than feeding (35:20 in 1v1, 30:20 in team modes; about 32% and 18% of the total in 1v1, 24% and 16% in team modes). Each driver is rated on their **last 50 games in 1v1 and last 70 in 2v2 and 3v3**; older games still help rate the other drivers in them.

- **Scoring and defense** come from one fit over every scored game this season (FRSim's official match feed, the game archive and profiles): a side's total is each driver's scoring, plus the robot each one used, minus the other side's defense. In 2v2 and 3v3 each driver's own points from the match feed split their alliance's score, so a carried teammate isn't credited with a partner's points. Scoring is what a driver adds with an average robot against average defense. Defense is points prevented (how far below their usual the opponents score). Blocks don't count.
- **Feeding** is fuel passed per game ("fed" in FRSim's official match feed, recorded from Dec 1, 2026), with each robot's effect taken out like scoring. Until a driver has passing data, their FRSim rating stands in for it, and for anything else not measured.
- **Results** move the score by how much a driver won beyond what both sides' scoring, defense and robots predicted, teammates and opponents outside the top 100 included.
- Scores are placed among the rated drivers (75 = average, 10 points = one spread), and small samples are pulled toward average. Part scores can run past the 40-99 scale (shown as 99+); the final OVR can't.

**Tournaments** use the same model on every scored qualification and playoff game, measured against drivers with a ranked rating so a big field doesn't inflate the top. Newer games count more: weight halves every **7 days** in ranked and every **30 days** in tournaments.

**Seasons:** every season uses this formula. Season 1 was re-scored from its archived games (Nov 17-27) with `node build/pipeline/rescore.js --season 1 --events`. The site opens on the current season. All seasons uses each driver's last 50 / 70 games per mode across seasons (newest season first, older games counting less), so a mode not played this season keeps its last score.

**Checks:** `node --test build/pipeline/ovr.test.js`, plus a backtest on games played after the data was collected (Dec 1, 214 ranked games where every driver had a score: the higher OVR won 69.2%, or 67.3% with seasons combined as the site shows them, vs 68.2% for the previous model and 61.7% for FRSim rating).

## Preview site

Work on a redesign or new scoring in a branch called `preview`, check it at **https://firstpicks.github.io/preview/**, and make it the live site when it's ready. Visitors to the main address keep seeing `main` the whole time.

| Piece | What it does |
|---|---|
| Live updates (`update.yml`) | Every publish also builds the `preview` branch from its own source and data and puts it at `/preview/`, with a yellow "Preview" banner. If the preview fails to build, the live site still publishes. |
| **Refresh preview** (`preview.yml`) | Every 3 hours (each live update starts it once the last one is 3 hours old, since GitHub's own schedule skips most runs), or from the Actions tab, collects fresh data with the preview's own collector and scoring, saves it to the `preview` branch only, then republishes. It skips the game archive, which the live updates already keep. |
| **Promote preview to live** (`promote.yml`) | From the Actions tab, type `PROMOTE`. Copies the preview's code onto `main` in one commit, keeps main's saved data, game archive and workflows, and starts a full update so the live site is rescored with the new scoring. The live site switches over when that update finishes. |

- **The preview is unlisted, not private.** Search engines are told to skip it (`robots.txt` and a `noindex` tag), but anyone who has the link can open it. GitHub Pages has no passwords.
- **Before promoting,** bring the preview up to date with main: `powershell -ExecutionPolicy Bypass -File ".\build\preview-sync.ps1"` merges main into preview, keeps the preview's own data where both changed, rebuilds and pushes. Promoting copies the preview over main's code, so the workflow refuses if main has code changes the preview doesn't (the data updates don't count).
- **Workflow changes** go on `main` directly. Promoting never copies `.github/` from the preview, and only `main`'s copy of the update workflow can publish.
- **To undo a promotion,** revert the "Promote preview ... to the live site" commit on `main` and run **Update First Pick** with mode `full`.

## Fair-use note

First Pick is fan-made and not affiliated with FRSim. Keep the footer note that says so.
