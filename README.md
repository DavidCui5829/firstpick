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

- `build/cloud/collect.mjs` loads the OVR, replay, event, ranked scoring and collector scripts from `build/pipeline/`. The site publishes the same scripts under `/pipeline/` for browser updates.
- `build/update.ps1` merges the result (`pipeline/merge.ps1`), rebuilds (`build.ps1`) and uploads (`deploy.ps1`).
- `build/page.html` is the page source; edit it, then run `build.ps1`.

The cloud collector uses FRSim's public leaderboards, profiles and event data.

### Driver OVR

Overall is **70% ranked and 30% tournaments** when a driver has both scores. Ranked OVR blends placed modes using weights of 40% for 1v1, 30% for 2v2 and 30% for 3v3. Each mode uses the available sources. A score based on ranked evidence alone uses Ranked OVR.

The full scoring, defense and feeding weights are **45/35/20** in 1v1 and **50/30/20** in team modes. In ranked play, missing action weights go to the FRSim rating baseline. Tournament OVR shares the weight across measured actions. Ranked 1v1 uses side scores. Ranked team modes and tournaments use individual fuel from verified replays. For OVR, a score needs a verified robot and a baseline for that robot in that mode. Defense uses official FRSim blocks from ranked match history and tournament standings. Feeding still needs a verified definition. Verified autonomous and teleop breakdowns appear on the event page as alliance totals.

Each robot baseline accounts for driver strength using results from drivers who switch robots. It requires at least four observations across at least two drivers, including a driver who used another robot. Sparse baselines pull toward the mode average. Each match contributes **points minus robot baseline plus mode average** to the scoring component. Tournament qualification points remain visible in the event standings. The official qualification averages lack game-level robot IDs, so the tournament scoring component uses verified replays.

The model compares actions within the same mode, pulls small samples toward the field average, and adjusts for results against the expected strength of each lineup. FRSim rated strength supplies a ranked starting point when actions are missing. All Seasons blends the mode OVR displayed in each season, weighted by games played and recency.

Newer games count more for both measured actions and results. Ranked game weight halves every **7 days** and tournament game weight halves every **30 days**. Tournament qualification averages use the event date because there is one public average per driver.

Run the model checks with `node --test build/pipeline/ovr.test.js`.

## Preview site

Work on a redesign or new scoring in a branch called `preview`, check it at **https://firstpicks.github.io/preview/**, and make it the live site when it's ready. Visitors to the main address keep seeing `main` the whole time.

| Piece | What it does |
|---|---|
| Live updates (`update.yml`) | Every publish also builds the `preview` branch from its own source and data and puts it at `/preview/`, with a yellow "Preview" banner. If the preview fails to build, the live site still publishes. |
| **Refresh preview** (`preview.yml`) | Every 3 hours, or from the Actions tab, collects fresh data with the preview's own collector and scoring, saves it to the `preview` branch only, then republishes. It skips the game archive and profile sweep, which the live updates already keep. |
| **Promote preview to live** (`promote.yml`) | From the Actions tab, type `PROMOTE`. Copies the preview's code onto `main` in one commit, keeps main's saved data, game archive and workflows, and starts a full update so the live site is rescored with the new scoring. The live site switches over when that update finishes. |

- **The preview is unlisted, not private.** Search engines are told to skip it (`robots.txt` and a `noindex` tag), but anyone who has the link can open it. GitHub Pages has no passwords.
- **Before promoting,** bring the preview up to date with main: `powershell -ExecutionPolicy Bypass -File ".\build\preview-sync.ps1"` merges main into preview, keeps the preview's own data where both changed, rebuilds and pushes. Promoting copies the preview over main's code, so the workflow refuses if main has code changes the preview doesn't (the data updates don't count).
- **Workflow changes** go on `main` directly. Promoting never copies `.github/` from the preview, and only `main`'s copy of the update workflow can publish.
- **To undo a promotion,** revert the "Promote preview ... to the live site" commit on `main` and run **Update First Pick** with mode `full`.

## Fair-use note

First Pick is fan-made and not affiliated with FRSim. Keep the footer note that says so.
