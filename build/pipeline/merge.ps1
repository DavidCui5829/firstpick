# Merges collector output (from the clipboard or a file) into build/data.
#   light: updates ratings, records and board places from the leaderboards, plus all tournament data.
#   full:  replaces every dataset with freshly scored data.
param([string]$From = 'clipboard')
$ErrorActionPreference = 'Stop'
$b = Split-Path -Parent $PSScriptRoot
$enc = New-Object System.Text.UTF8Encoding($false)

$text = if ($From -eq 'clipboard') { Get-Clipboard -Raw } else { [System.IO.File]::ReadAllText($From) }
if (-not $text -or $text.Trim()[0] -ne '{') { throw 'No collector output found. Copy it to the clipboard first.' }
if ($From -eq 'clipboard') { Set-Clipboard -Value ' ' }
$o = $text | ConvertFrom-Json
[System.IO.File]::WriteAllText("$PSScriptRoot\last-$($o.mode).json", $text, $enc)

function Save-Rows($rows, $name) {
  $lines = @($rows) | ForEach-Object { $_ | ConvertTo-Json -Compress -Depth 4 }
  [System.IO.File]::WriteAllText("$b\data\$name.json", "[`n" + ($lines -join ",`n") + "`n]", $enc)
}

if ($o.mode -eq 'full') {
  foreach ($k in 'players','robots','teammates','rivals','excluded') { Save-Rows $o.$k $k }
  # Earlier seasons' records per driver (FRSim records are lifetime): hourly updates subtract these from the leaderboard records.
  if ($o.seasons) {
    $base = [ordered]@{}; foreach ($s in $o.seasons) { if ($s.base -and @($s.base.PSObject.Properties).Count) { $base[$s.player] = $s.base } }
    [System.IO.File]::WriteAllText("$b\data\baseline.json", ($base | ConvertTo-Json -Depth 5 -Compress), $enc)
    # Ended seasons: fill in FRSim's official final results for drivers whose profiles were just read. This is the only
    # thing ever written to an ended season (more drivers' finals become readable as they place in the new season).
    $sc0 = Get-Content -Raw "$b\season.json" | ConvertFrom-Json
    foreach ($es in ($sc0.seasons | Where-Object { $_.status -eq 'ended' })) { if (Test-Path "$b\seasons\$($es.id)\players.json") { & "$PSScriptRoot\finalize-season.ps1" -Season $es.id -From "$PSScriptRoot\last-full.json" } }
  }
} else {
  $players = Get-Content -Raw "$b\data\players.json" | ConvertFrom-Json
  $byName = @{}; foreach ($p in $players) { $byName[$p.player] = $p }
  $map = @{ '1v1' = 'm1_'; '2v2' = 'm2_'; '3v3' = 'm3_' }
  $baseline = if (Test-Path "$b\data\baseline.json") { Get-Content -Raw "$b\data\baseline.json" | ConvertFrom-Json } else { $null }
  $updated = 0
  foreach ($m in $map.Keys) {
    $k = $map[$m]
    foreach ($p in $players) { $p.($k + 'board') = $null }
    foreach ($r in $o.boards.$m) {
      $p = $byName[$r.player]; if (-not $p) { continue }
      $p.($k + 'board') = $r.place
      if ($r.rating) { $p.($k + 'rating') = $r.rating; if ($p.($k + 'peak') -lt $r.rating) { $p.($k + 'peak') = $r.rating } }
      if ($r.games) {
        $bb = if ($baseline -and $baseline.($r.player)) { $baseline.($r.player).$m } else { $null }
        $w = $r.wins; $l = $r.losses; $d = $r.draws; $g = $r.games
        # FRSim's leaderboard already shows this season's record; only take off earlier seasons when the board's
        # numbers are clearly all-time totals (at least as many games as the earlier seasons had).
        if ($bb -and $g -ge $bb.g -and $bb.g -gt 0) { $w =[math]::Max(0, $w - $bb.w); $l = [math]::Max(0, $l - $bb.l); $d = [math]::Max(0, $d - $bb.d); $g = [math]::Max(0, $g - $bb.g) }
        $p.($k + 'wins') = $w; $p.($k + 'losses') = $l; $p.($k + 'draws') = $d; $p.($k + 'games') = $g
        $dec = $w + $l + $d; $p.($k + 'winPct') = if ($dec) { [math]::Round(100.0 * ($w + 0.5 * $d) / $dec, 1) } else { $null } }
      $updated++
    }
  }
  Save-Rows $players 'players'
  "Light update: refreshed $updated leaderboard rows."
}
foreach ($k in 'tournament','events','playerEvents','eventQuals','eventPlayoffs') { Save-Rows $o.$k $k }
# This season's scored tournament games, kept for rating every season's tournaments together (event-ovr.js rate); not published
if ($o.eventGames) { [System.IO.File]::WriteAllText("$b\data\eventGames.json", ($o.eventGames | ConvertTo-Json -Depth 8 -Compress), $enc) }

$metaPath = "$b\data\meta.json"
$meta = if (Test-Path $metaPath) { Get-Content -Raw $metaPath | ConvertFrom-Json } else { [pscustomobject]@{} }
$now = $o.generatedAt
$set = { param($n, $v) if ($meta.PSObject.Properties[$n]) { $meta.$n = $v } else { $meta | Add-Member -NotePropertyName $n -NotePropertyValue $v } }
& $set 'lightAt' $now
if ($o.mode -eq 'full') { & $set 'fullAt' $now }
# How often this data refreshes (the preview refresh sets FP_EVERY_MINUTES); shown on the site
& $set 'lightEveryMinutes' $(if ($env:FP_EVERY_MINUTES) { [int]$env:FP_EVERY_MINUTES } else { 30 })
& $set 'fullDailyAtHour' 4
& $set 'lastEvents' $o.lastEvents
& $set 'upcoming' $o.upcoming
# Upsets of the week (home page), from full collections and re-scores; a light update keeps the last list
if ($null -ne $o.upsets) { & $set 'upsets' @($o.upsets) }
# A live tournament's division standings (collect.js; null when none is running, which clears it)
if ($o.PSObject.Properties['live']) { & $set 'live' $o.live }
[System.IO.File]::WriteAllText($metaPath, ($meta | ConvertTo-Json -Depth 8), $enc)
"Merged $($o.mode) data generated at $now."
& "$PSScriptRoot\history.ps1" -Date ([datetime]$now).ToUniversalTime().ToString('yyyy-MM-dd')

# Save everything into the current season's folder too (build/seasons/<n>). A season that has ended is never touched again.
$sc = Get-Content -Raw "$b\season.json" | ConvertFrom-Json
$season = $sc.current
if (($sc.seasons | Where-Object { $_.id -eq $season }).status -eq 'ended') { throw "Season $season has ended and is frozen; not saving into it." }
$dir = "$b\seasons\$season"; New-Item -ItemType Directory -Force $dir | Out-Null
Copy-Item "$b\data\*.json" $dir -Force
"Saved to season $season."
