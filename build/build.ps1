# Builds the First Pick website from page.html (markup + styles + script) and the data JSON files.
# Run from anywhere:  powershell -ExecutionPolicy Bypass -File ".\build\build.ps1"
$root = Split-Path -Parent $PSScriptRoot
$b = $PSScriptRoot
$enc = New-Object System.Text.UTF8Encoding($false)

$page = [System.IO.File]::ReadAllText("$b\page.html")
$s1 = $page.IndexOf('<style>'); $s2 = $page.IndexOf('</style>')
$css = $page.Substring($s1 + 7, $s2 - $s1 - 7)
$j1 = $page.IndexOf('<script>'); $j2 = $page.LastIndexOf('</script>')
$markup = $page.Substring($s2 + 8, $j1 - $s2 - 8).Trim()
$app = $page.Substring($j1 + 8, $j2 - $j1 - 8)

New-Item -ItemType Directory -Force "$root\css", "$root\js", "$root\data" | Out-Null
[System.IO.File]::WriteAllText("$root\css\style.css", [System.IO.File]::ReadAllText("$b\tokens.css") + "`n" + $css + "`n" + $(if (Test-Path "$b\arena.css") { [System.IO.File]::ReadAllText("$b\arena.css") } else { '' }), $enc)
[System.IO.File]::WriteAllText("$root\js\runtime.js", [System.IO.File]::ReadAllText("$b\shim.js"), $enc)
[System.IO.File]::WriteAllText("$root\js\config.js", [System.IO.File]::ReadAllText("$b\config.js"), $enc)
New-Item -ItemType Directory -Force "$root\pipeline" | Out-Null
foreach ($f in 'ovr.js','replay-stats.js','ranked-stats.js','event-ovr.js','score.js','collect.js') { Copy-Item "$b\pipeline\$f" "$root\pipeline\$f" -Force }
[System.IO.File]::WriteAllText("$root\js\app.js", $app.Trim() + "`n", $enc)
# Link preview image (made from build/og.html), the phone icon (build/icon.html; it goes in css/ because the site
# publishes only index.html, favicon.svg, og.png and its folders) and the tab icon: the FP mark (white, red arrow, black).
if (Test-Path "$b\og.png") { Copy-Item "$b\og.png" "$root\og.png" -Force }
New-Item -ItemType Directory -Force "$root\css" | Out-Null
# The card also goes out under a name with its hash in it (css/card-<hash>.png), and that is the one the page points
# to: Discord kept showing an old card for og.png even with ?v= on it (Dec 3), and a name that never existed can't be
# cached anywhere.
Get-ChildItem "$root\css" -Filter 'card-*.png' -ErrorAction SilentlyContinue | Remove-Item -Force
$cardName = ''
if (Test-Path "$b\og.png") {
  $sha1 = [System.Security.Cryptography.SHA1]::Create()
  try { $cardName = 'card-' + (-join ($sha1.ComputeHash([System.IO.File]::ReadAllBytes("$b\og.png")) | Select-Object -First 5 | ForEach-Object { $_.ToString('x2') })) + '.png' } finally { $sha1.Dispose() }
  Copy-Item "$b\og.png" "$root\css\$cardName" -Force
}
if (Test-Path "$b\icon-512.png") { Copy-Item "$b\icon-512.png" "$root\css\icon-512.png" -Force }
[System.IO.File]::WriteAllText("$root\favicon.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0f0f0f"/><path d="M9 15H31V22.5H17.5V49H9Z" fill="#fff"/><path d="M17.5 28.5H24V24.5L31.5 32L24 39.5V35.5H17.5Z" fill="#f91418"/><path fill="#fff" fill-rule="evenodd" d="M34.5 15H46A10 10 0 0 1 46 35H43V49H34.5ZM43 22.5V27.5H45.5A2.5 2.5 0 0 0 45.5 22.5Z"/></svg>', $enc)

$sets = 'players','robots','teammates','rivals','tournament','events','playerEvents','excluded','eventQuals','eventPlayoffs','meta','history'
foreach ($s in $sets) { if (-not (Test-Path "$b\data\$s.json")) { [System.IO.File]::WriteAllText("$b\data\$s.json", $(if ($s -in 'meta','history') { '{}' } else { '[]' }), $enc) } }
# The site's public address, from build/hosting.json (url: Vercel since Dec 10; else GitHub Pages) - used for the link preview and the suggestions link
$hostCfg = Get-Content -Raw "$b\hosting.json" | ConvertFrom-Json
$siteUrl = if ("$($hostCfg.url)" -match '^https://') { "$($hostCfg.url)" } elseif ($hostCfg.provider -eq 'github' -and $hostCfg.owner) { if ($hostCfg.repo -ieq "$($hostCfg.owner).github.io") { "https://$($hostCfg.repo.ToLower())/" } else { "https://$($hostCfg.owner.ToLower()).github.io/$($hostCfg.repo)/" } } else { 'https://firstpicks.netlify.app/' }
# Visit counting (GoatCounter, no cookies): the site code from build/hosting.json; empty turns it off
$gc = if ("$($hostCfg.goatcounter)" -match '^[a-z0-9-]{2,50}$') { "$($hostCfg.goatcounter)" } else { '' }
[System.IO.File]::WriteAllText("$root\js\config.js", [System.IO.File]::ReadAllText("$b\config.js") + "`nwindow.FP_SITE = '$siteUrl';`nwindow.FP_GOATCOUNTER = '$gc';`n", $enc)
$v = Get-Date -Format 'yyyyMMddHHmm'   # cache-buster for the per-season files (the fallback loader)
# Each file's version is a hash of its content, so a visitor downloads a file again only when it changed. A data update
# (every 30 minutes on the live site) used to give every file a new address, even the page script and the styles.
function Ver([string]$rel) {
  $sha = [System.Security.Cryptography.SHA1]::Create()
  try { -join ($sha.ComputeHash([System.IO.File]::ReadAllBytes("$root\$rel")) | Select-Object -First 5 | ForEach-Object { $_.ToString('x2') }) } finally { $sha.Dispose() }
}
$tags = @()
foreach ($s in $sets) {
  $json = [System.IO.File]::ReadAllText("$b\data\$s.json").Trim()
  [System.IO.File]::WriteAllText("$root\data\$s.js", "(window.FP_DATA = window.FP_DATA || {}).$s = $json;`n", $enc)
}

# Seasons: every season with saved data gets its own files at seasons/<n>/<set>.js. Seasons are no longer shown apart:
# the page loads every season and js/seasons.js combines them into one ranking.
$cfg = Get-Content -Raw "$b\season.json" | ConvertFrom-Json
$withData = @()
foreach ($sz in $cfg.seasons) {
  $src = "$b\seasons\$($sz.id)"; if (-not (Test-Path "$src\players.json")) { continue }
  $withData += [string]$sz.id
  New-Item -ItemType Directory -Force "$root\seasons\$($sz.id)" | Out-Null
  foreach ($s in $sets) {
    $f = "$src\$s.json"; $json = if (Test-Path $f) { [System.IO.File]::ReadAllText($f).Trim() } elseif ($s -in 'meta','history') { '{}' } else { '[]' }
    [System.IO.File]::WriteAllText("$root\seasons\$($sz.id)\$s.js", "((window.FP_S = window.FP_S || {})['$($sz.id)'] = window.FP_S['$($sz.id)'] || {}).$s = $json;`n", $enc)
  }
}
[System.IO.File]::WriteAllText("$root\js\seasons.js", [System.IO.File]::ReadAllText("$b\seasons.js"), $enc)
# Renamed drivers (old name -> current name) from every season's "was" lists, and each driver's ranked games per season
# (1v1 + 2v2 + 3v3; only drivers with 100+ in total are ranked), loaded on every page so single-season views also show
# current names and know who is ranked
# Newer evidence wins: older seasons first, and the live season's rows oldest profile first (profileAt; a board row was
# read this run), each dropping its own name as an alias, so a driver who renamed and renamed back (Jester -> NotJEster
# -> Jester) maps one way only
$alias = [ordered]@{}; $career = [ordered]@{}
foreach ($sz in $cfg.seasons) { $f = "$b\seasons\$($sz.id)\players.json"; if (-not (Test-Path $f)) { continue }
  $games = [ordered]@{}; $live = [string]$sz.id -eq [string]$cfg.current
  $rows = @(([System.IO.File]::ReadAllText($f) | ConvertFrom-Json))
  if ($live) { $rows = @($rows | Sort-Object { if ($null -ne $_.profileAt) { [double]$_.profileAt } elseif ($_.carried -or $_.found -or $_.discovered) { 0 } else { [double]::MaxValue } }) }
  foreach ($row in $rows) {
    if ($live -and $alias.Contains([string]$row.player)) { $alias.Remove([string]$row.player) }
    foreach ($w in @($row.was)) { if ($w -and $w -ne $row.player) { $alias[[string]$w] = [string]$row.player } }
    $games[[string]$row.player] = [int]$row.m1_games + [int]$row.m2_games + [int]$row.m3_games
  }
  $career[[string]$sz.id] = $games }
[System.IO.File]::WriteAllText("$root\js\aliases.js", "window.FP_ALIAS_BASE = " + $(if ($alias.Count) { $alias | ConvertTo-Json -Compress } else { '{}' }) + ";`n" +
  "window.FP_CAREER_BASE = " + $(if ($career.Count) { $career | ConvertTo-Json -Compress -Depth 3 } else { '{}' }) + ";`n", $enc)
# Prediction check results (written by build/cloud/predict.mjs on GitHub)
$pj = if (Test-Path "$b\data\predictions.json") { [System.IO.File]::ReadAllText("$b\data\predictions.json").Trim() } else { 'null' }
[System.IO.File]::WriteAllText("$root\js\predictions.js", "window.FP_PRED = $pj;`n", $enc)
# Fun stats from the saved match feed (pipeline/feed-stats.js): unique ranked matches, each once, and per-driver streaks,
# single-game records and the like. Needs node; without it (or without a feed) the site leaves those parts out.
$fj = "$root\js\feed-stats.js"; $none = "window.FP_MATCHES = null;`nwindow.FP_FUN = null;`n"
$node = (Get-Command node -ErrorAction SilentlyContinue).Source; if (-not $node -and (Test-Path "$env:ProgramFiles\nodejs\node.exe")) { $node = "$env:ProgramFiles\nodejs\node.exe" }
[System.IO.File]::WriteAllText($fj, $none, $enc)
if ($node -and (Test-Path "$b\feed")) { & $node "$b\pipeline\feed-stats.js" $fj | Out-Null; if ($LASTEXITCODE) { [System.IO.File]::WriteAllText($fj, $none, $enc) } }
$seasonInfo = [ordered]@{ current = [string]$cfg.current; withData = $withData; seasons = @($cfg.seasons | ForEach-Object { [ordered]@{ id = [string]$_.id; name = $_.name; status = $_.status; ranks = $_.ranks; start = $_.start; ends = $_.ends; ended = $_.ended } }) } | ConvertTo-Json -Compress -Depth 4
$setList = ($sets | ForEach-Object { "'$_'" }) -join ','
# The seasons are joined once here (build/combine.js runs js/seasons.js in Node), so visitors load one data file and their
# browser skips the join. Without Node, or if the join fails, the page loads every season's files and joins them itself.
$combined = $false
if (Get-Command node -ErrorAction SilentlyContinue) {
  & node "$b\combine.js" "$root" ($withData -join ',')
  $combined = $LASTEXITCODE -eq 0
}
# The First Pick API (build/api.js): JSON files in api/v1 with the numbers the site shows, written from the joined data
if ($combined) { & node "$b\api.js" "$root"; if ($LASTEXITCODE) { 'The API was not written.' } }
if (-not $combined -and (Test-Path "$root\js\data.js")) { Remove-Item "$root\js\data.js" }
$seasonLoad = if ($combined) { "  <script src=`"js/data.js?v=$(Ver 'js\data.js')`"></script>" } else { @"
  <script>
  (function () {
    var C = window.FP_SEASONS;
    C.withData.forEach(function (id) { [$setList].forEach(function (s) { document.write('<script src="seasons/' + id + '/' + s + '.js?v=$v"><\/script>'); }); });
  })();
  </script>
"@ }
$tags += @"
  <script>
  (function () {
    var C = window.FP_SEASONS = $seasonInfo;
    // Seasons are no longer shown apart: every season with data is loaded and js/seasons.js combines them into one ranking
    window.FP_SEASON_SEL = { id: 'all', ids: C.withData, prev: null };
  })();
  </script>
  <script src="js/config.js?v=$(Ver 'js\config.js')"></script>
$seasonLoad
  <script src="js/aliases.js?v=$(Ver 'js\aliases.js')"></script>
  <script src="pipeline/ovr.js?v=$(Ver 'pipeline\ovr.js')"></script>
  <script src="js/seasons.js?v=$(Ver 'js\seasons.js')"></script>
  <script src="js/predictions.js?v=$(Ver 'js\predictions.js')"></script>
  <script src="js/feed-stats.js?v=$(Ver 'js\feed-stats.js')"></script>
"@

$html = @"
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>First Pick &middot; FRSim scouting</title>
  <meta name="description" content="OVR ratings, rankings, tournaments and match predictions for every ranked FRSim Rebuilt driver.">
  <meta name="theme-color" content="#0b0d11">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="First Pick">
  <meta property="og:title" content="First Pick &middot; FRSim scouting">
  <meta property="og:description" content="OVR ratings, rankings, tournaments and match predictions for every ranked FRSim Rebuilt driver.">
  <meta property="og:url" content="$siteUrl">
  <meta property="og:image" content="$($siteUrl)css/$cardName">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="$($siteUrl)css/$cardName">
  <link rel="icon" href="favicon.svg?v=$(Ver 'favicon.svg')" type="image/svg+xml">
  <link rel="icon" href="css/icon-512.png?v=$(Ver 'css\icon-512.png')" type="image/png" sizes="512x512">
  <link rel="apple-touch-icon" href="css/icon-512.png?v=$(Ver 'css\icon-512.png')">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Mona+Sans:wdth,wght@75..125,200..900&display=swap">
  <link rel="stylesheet" href="css/style.css?v=$(Ver 'css\style.css')">
</head>
<body>
$markup
$($tags -join "`n")
  <script src="js/runtime.js?v=$(Ver 'js\runtime.js')"></script>
  <script src="js/app.js?v=$(Ver 'js\app.js')"></script>
  <script>FP_START();</script>
</body>
</html>
"@
[System.IO.File]::WriteAllText("$root\index.html", $html, $enc)
"Built index.html, css/style.css, js/runtime.js, js/app.js and $($sets.Count) data files."
