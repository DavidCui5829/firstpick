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
# Link preview image (made from build/og.html) and the tab icon
if (Test-Path "$b\og.png") { Copy-Item "$b\og.png" "$root\og.png" -Force }
[System.IO.File]::WriteAllText("$root\favicon.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#ef4444"/></linearGradient></defs><rect x="2" y="2" width="28" height="28" rx="8" fill="url(#g)"/><path d="M10 23V9h11M10 16h8" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>', $enc)

$sets = 'players','robots','teammates','rivals','tournament','events','playerEvents','excluded','eventQuals','eventPlayoffs','meta','history'
foreach ($s in $sets) { if (-not (Test-Path "$b\data\$s.json")) { [System.IO.File]::WriteAllText("$b\data\$s.json", $(if ($s -in 'meta','history') { '{}' } else { '[]' }), $enc) } }
# The site's public address, from build/hosting.json (GitHub Pages) - used for the link preview and the suggestions link
$hostCfg = Get-Content -Raw "$b\hosting.json" | ConvertFrom-Json
$siteUrl = if ($hostCfg.provider -eq 'github' -and $hostCfg.owner) { if ($hostCfg.repo -ieq "$($hostCfg.owner).github.io") { "https://$($hostCfg.repo.ToLower())/" } else { "https://$($hostCfg.owner.ToLower()).github.io/$($hostCfg.repo)/" } } else { 'https://firstpicks.netlify.app/' }
[System.IO.File]::WriteAllText("$root\js\config.js", [System.IO.File]::ReadAllText("$b\config.js") + "`nwindow.FP_SITE = '$siteUrl';`n", $enc)
$v = Get-Date -Format 'yyyyMMddHHmm'   # cache-buster: visitors get fresh files after each rebuild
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
$alias = [ordered]@{}; $career = [ordered]@{}
foreach ($sz in $cfg.seasons) { $f = "$b\seasons\$($sz.id)\players.json"; if (-not (Test-Path $f)) { continue }
  $games = [ordered]@{}
  foreach ($row in @(([System.IO.File]::ReadAllText($f) | ConvertFrom-Json))) {
    foreach ($w in @($row.was)) { if ($w -and $w -ne $row.player) { $alias[[string]$w] = [string]$row.player } }
    $games[[string]$row.player] = [int]$row.m1_games + [int]$row.m2_games + [int]$row.m3_games
  }
  $career[[string]$sz.id] = $games }
[System.IO.File]::WriteAllText("$root\js\aliases.js", "window.FP_ALIAS_BASE = " + $(if ($alias.Count) { $alias | ConvertTo-Json -Compress } else { '{}' }) + ";`n" +
  "window.FP_CAREER_BASE = " + $(if ($career.Count) { $career | ConvertTo-Json -Compress -Depth 3 } else { '{}' }) + ";`n", $enc)
# Prediction check results (written by build/cloud/predict.mjs on GitHub)
$pj = if (Test-Path "$b\data\predictions.json") { [System.IO.File]::ReadAllText("$b\data\predictions.json").Trim() } else { 'null' }
[System.IO.File]::WriteAllText("$root\js\predictions.js", "window.FP_PRED = $pj;`n", $enc)
$seasonInfo = [ordered]@{ current = [string]$cfg.current; withData = $withData; seasons = @($cfg.seasons | ForEach-Object { [ordered]@{ id = [string]$_.id; name = $_.name; status = $_.status; ranks = $_.ranks; start = $_.start; ends = $_.ends; ended = $_.ended } }) } | ConvertTo-Json -Compress -Depth 4
$setList = ($sets | ForEach-Object { "'$_'" }) -join ','
$tags += @"
  <script>
  (function () {
    var C = window.FP_SEASONS = $seasonInfo;
    // Seasons are no longer shown apart: every season with data is loaded and js/seasons.js combines them into one ranking
    window.FP_SEASON_SEL = { id: 'all', ids: C.withData, prev: null };
    C.withData.forEach(function (id) { [$setList].forEach(function (s) { document.write('<script src="seasons/' + id + '/' + s + '.js?v=$v"><\/script>'); }); });
  })();
  </script>
  <script src="js/aliases.js?v=$v"></script>
  <script src="pipeline/ovr.js?v=$v"></script>
  <script src="js/seasons.js?v=$v"></script>
  <script src="js/predictions.js?v=$v"></script>
"@

$html = @"
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>First Pick &middot; FRSim scouting</title>
  <meta name="description" content="OVR ratings, tournament brackets and match predictions for the top FRSim Rebuilt drivers.">
  <meta name="theme-color" content="#0b0d11">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="First Pick">
  <meta property="og:title" content="First Pick &middot; FRSim scouting">
  <meta property="og:description" content="OVR ratings, tournament brackets and match predictions for the top FRSim Rebuilt drivers.">
  <meta property="og:url" content="$siteUrl">
  <meta property="og:image" content="$($siteUrl)og.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="$($siteUrl)og.png">
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Mona+Sans:wdth,wght@75..125,200..900&display=swap">
  <link rel="stylesheet" href="css/style.css?v=$v">
</head>
<body>
$markup
$($tags -join "`n")
  <script src="js/config.js?v=$v"></script>
  <script src="js/runtime.js?v=$v"></script>
  <script src="js/app.js?v=$v"></script>
  <script>FP_START();</script>
</body>
</html>
"@
[System.IO.File]::WriteAllText("$root\index.html", $html, $enc)
"Built index.html, css/style.css, js/runtime.js, js/app.js and $($sets.Count) data files."
