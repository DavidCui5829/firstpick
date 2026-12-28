# Applies FRSim's official final results for a finished season (from profile history) to that season's saved data:
# final rating, peak rating, wins/losses/draws/games and final board place per mode. Only drivers whose profiles were read
# in the given collector output are updated; everyone else keeps their last collected numbers.
#   powershell -File build\pipeline\finalize-season.ps1 -Season 1 -From <collector output .json>
param([Parameter(Mandatory)][int]$Season, [Parameter(Mandatory)][string]$From)
$ErrorActionPreference = 'Stop'
$b = Split-Path -Parent $PSScriptRoot
$enc = New-Object System.Text.UTF8Encoding($false)
$o = [System.IO.File]::ReadAllText($From) | ConvertFrom-Json
$file = "$b\seasons\$Season\players.json"
$players = Get-Content -Raw $file | ConvertFrom-Json
$by = @{}; foreach ($p in $players) { $by[$p.player] = $p }
$map = @{ '1v1' = 'm1_'; '2v2' = 'm2_'; '3v3' = 'm3_' }
$set = { param($p, $n, $v) if ($p.PSObject.Properties[$n]) { $p.$n = $v } else { $p | Add-Member -NotePropertyName $n -NotePropertyValue $v } }
$done = 0
# The season's rows have the names of its end, and a name can belong to someone else now (EinSteiner3, Dec 28): each driver
# is matched by the name they had then (history.names, first), and by a later name only when no one else had that row
$hist = @(foreach ($s in $o.seasons) { $h = @($s.history) | Where-Object { $_.season -eq $Season } | Select-Object -First 1; if ($h) { [pscustomobject]@{ h = $h; names = @(if ($h.names) { $h.names } else { $s.player }) } } })
$taken = @{}; foreach ($x in $hist) { if ($by[$x.names[0]]) { $taken[$x.names[0]] = $true } }
foreach ($x in $hist) {
  $h = $x.h; $p = $by[$x.names[0]]
  if (-not $p) { foreach ($n in $x.names) { if ($by[$n] -and -not $taken[$n]) { $p = $by[$n]; $taken[$n] = $true; break } } }
  if (-not $p) { continue }
  foreach ($m in $map.Keys) {
    $v = $h.modes.$m; if (-not $v) { continue }; $k = $map[$m]
    & $set $p ($k + 'rating') $v.finalRating; & $set $p ($k + 'peak') $v.peakRating
    & $set $p ($k + 'wins') $v.wins; & $set $p ($k + 'losses') $v.losses; & $set $p ($k + 'draws') $v.draws; & $set $p ($k + 'games') $v.games
    & $set $p ($k + 'winPct') $(if ($v.wins + $v.losses + $v.draws) { [math]::Round(100.0 * ($v.wins + 0.5 * $v.draws) / ($v.wins + $v.losses + $v.draws), 1) } else { $null })
    & $set $p ($k + 'board') $v.place; & $set $p ($k + 'finalRank') $v.final
  }
  $done++
}
$lines = @($players) | ForEach-Object { $_ | ConvertTo-Json -Compress -Depth 4 }
[System.IO.File]::WriteAllText($file, "[`n" + ($lines -join ",`n") + "`n]", $enc)
"Season ${Season}: applied FRSim's official final results to $done drivers."
