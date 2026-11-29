# Re-weights the draft-role share of tournament credit in a saved season, without re-collecting anything.
# Only the role-dependent part changes: playoff game wins and placement bonus (qual credit and losses don't depend on role).
# That part is rebuilt from the saved playoff series (strengths, game scores) and event weights, then scaled from the old
# role multipliers to the new ones. Super-finals rows are left as they are (roles there aren't draft roles).
#   powershell -File build\pipeline\rescore-roles.ps1 -Season 1
param([Parameter(Mandatory)][int]$Season)
$ErrorActionPreference = 'Stop'
$b = Split-Path -Parent $PSScriptRoot
$dir = "$b\seasons\$Season"
$enc = New-Object System.Text.UTF8Encoding($false)
$old = @{ captain = 1.0; first = 0.8; second = 0.55; backup = 0.4 }
$new = @{ captain = 1.0; first = 0.78; second = 0.44; backup = 0.35 }   # captain 45%, 1st pick 35%, 2nd pick 20%
$load = { param($n) @(([System.IO.File]::ReadAllText("$dir\$n.json") | ConvertFrom-Json) | ForEach-Object { $_ }) }
$save = { param($n, $rowsOut) $lines = $rowsOut | ForEach-Object { $_ | ConvertTo-Json -Compress -Depth 5 }; [System.IO.File]::WriteAllText("$dir\$n.json", "[`n" + ($lines -join ",`n") + "`n]", $enc) }
$events = & $load 'events'; $po = & $load 'eventPlayoffs'; $pev = & $load 'playerEvents'; $tour = & $load 'tournament'
$wOf = @{}; foreach ($ev in $events) { $wOf[$ev.eventId] = [double]$ev.weight }
$Ex = { param($a, $c) 1.0 / (1.0 + [math]::Pow(10, ($c - $a) / 400.0)) }
# Playoff win credit per (event, player), before the role multiplier
$gain = @{}
foreach ($ser in $po) {
  $w = $wOf[$ser.eventId]; if (-not $w) { continue }
  $na = @((($ser.sideA -split ':', 2)[1]) -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
  $nb = @((($ser.sideB -split ':', 2)[1]) -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
  foreach ($gm in ($ser.score -split '/')) {
    $xy = $gm.Trim() -split '-'; if ($xy.Count -ne 2) { continue }
    $x = [double]$xy[0]; $y = [double]$xy[1]; if ($x -eq $y) { continue }
    $aWon = $x -gt $y
    $ws = if ($aWon) { $ser.strengthA } else { $ser.strengthB }; $ls = if ($aWon) { $ser.strengthB } else { $ser.strengthA }
    $g = 20 * (1 - (& $Ex $ws $ls)) * $w
    foreach ($nm in $(if ($aWon) { $na } else { $nb })) { $key = $ser.eventId + '|' + $nm; $gain[$key] = [double]$gain[$key] + $g }
  }
}
$bonusOf = @{ 1 = 40; 2 = 25; 3 = 15; 4 = 10 }
$delta = @{}; $changed = 0
foreach ($row in $pev) {
  if (-not $old.ContainsKey([string]$row.role)) { continue }
  $w = $wOf[$row.eventId]; if (-not $w) { continue }
  $base = [double]$gain[$row.eventId + '|' + $row.player] + $(if ($row.place -and $bonusOf.ContainsKey([int]$row.place)) { $bonusOf[[int]$row.place] * $w } else { 0 })
  $d = $base * ($new[$row.role] - $old[$row.role])
  if ([math]::Abs($d) -lt 0.05) { continue }
  $row.points = [math]::Round([double]$row.points + $d, 1)
  $delta[$row.player] = [double]$delta[$row.player] + $d; $changed++
}
foreach ($trow in $tour) {
  if (-not $delta.ContainsKey($trow.player)) { continue }
  $trow.points = [int][math]::Round([double]$trow.points + $delta[$trow.player])
  if ($trow.events) { $trow.pointsPerEvent = [int][math]::Round($trow.points / $trow.events) }
}
& $save 'playerEvents' $pev; & $save 'tournament' $tour
"Season ${Season}: re-weighted $changed event results for $($delta.Count) drivers (captain 45%, 1st pick 35%, 2nd pick 20%)."
$delta.GetEnumerator() | Sort-Object { $_.Value } | Select-Object -First 5 | ForEach-Object { '  ' + $_.Key + ' ' + [math]::Round($_.Value, 1) }
