/* Joins every season into the one data set the page shows, once at build time, so visitors download one file and their
   browser skips the join (about 0.6 s on a mid-range phone). Runs the page's own js/seasons.js in Node on the season
   files the build just wrote, so the result is the same as joining in the browser.
   node build/combine.js <site root> <season ids, comma separated>  ->  js/data.js (window.FP_COMBINED) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const [root, ids] = [process.argv[2], (process.argv[3] || '').split(',').filter(Boolean)];
const sets = ['players', 'robots', 'teammates', 'rivals', 'tournament', 'events', 'playerEvents', 'excluded', 'eventQuals', 'eventPlayoffs', 'meta', 'history'];
const ctx = { console, Date, Math, JSON }; ctx.window = ctx; ctx.self = ctx; vm.createContext(ctx);
ctx.FP_SEASON_SEL = { id: 'all', ids, prev: null };
// When each season ended: names are read as of then
try { ctx.FP_SEASONS = { seasons: JSON.parse(fs.readFileSync(path.join(__dirname, 'season.json'), 'utf8').replace(/^\uFEFF/, '')).seasons }; } catch (e) { /* names are read as of now */ }
const run = (f) => { if (fs.existsSync(f)) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f }); };
for (const id of ids) for (const s of sets) run(path.join(root, 'seasons', id, s + '.js'));
for (const f of ['js/aliases.js', 'pipeline/ovr.js', 'js/seasons.js']) run(path.join(root, f));
if (!ctx.FP_DATA || ctx.FP_SEASON_EMPTY) { console.error('combine: no joined data'); process.exit(1); }
// Values JSON can't carry (NaN, Infinity, undefined) would come back as null or go missing, which the page treats
// differently (NaN != null), so they are refused here and the page joins in the browser as before
let bad = 0;
const walk = (o) => { if (typeof o === 'number' && !Number.isFinite(o)) bad++; else if (o === undefined) bad++; else if (o && typeof o === 'object') for (const k in o) walk(o[k]); };
for (const k in ctx.FP_DATA) walk(ctx.FP_DATA[k]);
if (bad) { console.error('combine: ' + bad + ' values JSON cannot carry'); process.exit(1); }
const out = { data: ctx.FP_DATA, aliases: ctx.FP_ALIASES || {}, career: ctx.FP_CAREER || {} };
// The data loads only on the site itself (or locally, or through Google Translate), so another site can't just point a
// script tag at it. Its address comes from build/hosting.json via js/config.js (window.FP_SITE).
const guard = "var h=location.hostname,s='firstpickranking.vercel.app';try{s=new URL(window.FP_SITE).hostname||s}catch(e){}" +
  "if(h&&h!==s&&h!=='localhost'&&h!=='127.0.0.1'&&!/\\.translate\\.goog$/.test(h))return;";
fs.writeFileSync(path.join(root, 'js', 'data.js'), '(function(){' + guard + 'window.FP_COMBINED = ' + JSON.stringify(out) + ';})();\n');
console.log('Joined seasons ' + ids.join(', ') + ' into js/data.js');
