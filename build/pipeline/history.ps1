# Saves one snapshot per day of each driver's raw scores into build/data/history.json, so the site can
# show OVR trends and weekly risers/fallers. Each update overwrites today's entry; 90 days are kept.
# Snapshot per driver: [rankedOverall, mode skills x3, mode ratings x3, model version, tournament OVR, mode games x3,
# tournament weight (ovrWeight), tournament time (ovrAt)]. build/seasons.js turns these into 10-item rows for the all-seasons view.
param([string]$Date = (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd'))
$ErrorActionPreference = 'Stop'
$b = Split-Path -Parent $PSScriptRoot
$enc = New-Object System.Text.UTF8Encoding($false)
$path = "$b\data\history.json"

$hist = [ordered]@{}
if (Test-Path $path) {
  $old = Get-Content -Raw $path | ConvertFrom-Json
  foreach ($p in $old.PSObject.Properties) { $hist[$p.Name] = $p.Value }
}
$snap = [ordered]@{}
$tournament = @{}
foreach ($t in (Get-Content -Raw "$b\data\tournament.json" | ConvertFrom-Json)) { $tournament[$t.player] = $t }
foreach ($p in (Get-Content -Raw "$b\data\players.json" | ConvertFrom-Json)) {
  $r = if ($null -ne $p.rankedOverall) { $p.rankedOverall } else { $p.overall }
  $t = $tournament[$p.player]
  $snap[$p.player] = @($r, $p.m1_skill, $p.m2_skill, $p.m3_skill, $p.m1_rating, $p.m2_rating, $p.m3_rating, $p.wv, $t.ovr, $p.m1_games, $p.m2_games, $p.m3_games, $t.ovrWeight, $t.ovrAt)
}
$hist[$Date] = $snap
$keep = [ordered]@{}
foreach ($d in ($hist.Keys | Sort-Object | Select-Object -Last 90)) { $keep[$d] = $hist[$d] }
[System.IO.File]::WriteAllText($path, ($keep | ConvertTo-Json -Depth 4 -Compress), $enc)
"History: $($keep.Count) day(s) saved, latest $Date."
# The site's trend line reads only days saved with the current model, so earlier days of this season saved with an older
# model are re-scored with the current one (rescore.js --history; nothing to do when every day is current, a few minutes
# once after a model change). A failure costs only the trend line, not the update.
try {
  & node "$PSScriptRoot\rescore.js" --history
  if ($LASTEXITCODE -ne 0) { Write-Warning "History backfill exited with $LASTEXITCODE; the OVR trend line may start fresh." }
} catch { Write-Warning "History backfill failed: $_" }
