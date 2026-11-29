# Rebuilds a season's players.json from a saved collector output (players list), then optionally applies official
# season finals from other saved outputs, and recomputes win % from games with a result.
#   restore-players.ps1 -Season 1 -From s1-full.json -Finals a.json,b.json
param([Parameter(Mandatory)][int]$Season, [Parameter(Mandatory)][string]$From, [string[]]$Finals = @(), [switch]$AlsoCurrent)
$ErrorActionPreference = 'Stop'
$b = Split-Path -Parent $PSScriptRoot
$enc = New-Object System.Text.UTF8Encoding($false)
$src = [System.IO.File]::ReadAllText($From) | ConvertFrom-Json
$rows = @($src.players)
$file = "$b\seasons\$Season\players.json"
$lines = $rows | ForEach-Object { $_ | ConvertTo-Json -Compress -Depth 4 }
[System.IO.File]::WriteAllText($file, "[`n" + ($lines -join ",`n") + "`n]", $enc)
"Season ${Season}: restored $($rows.Count) drivers from $From"
foreach ($f in $Finals) { & "$PSScriptRoot\finalize-season.ps1" -Season $Season -From $f }
# Win % from games with a result (draws count half)
$all = @(([System.IO.File]::ReadAllText($file) | ConvertFrom-Json) | ForEach-Object { $_ })
foreach ($row in $all) {
  foreach ($k in 'm1_', 'm2_', 'm3_') {
    $dec = [int]$row.($k + 'wins') + [int]$row.($k + 'losses') + [int]$row.($k + 'draws')
    if ($row.PSObject.Properties[$k + 'winPct']) { $row.($k + 'winPct') = if ($dec) { [math]::Round(100.0 * ($row.($k + 'wins') + 0.5 * $row.($k + 'draws')) / $dec, 1) } else { $null } }
  }
}
$out = $all | ForEach-Object { $_ | ConvertTo-Json -Compress -Depth 4 }
[System.IO.File]::WriteAllText($file, "[`n" + ($out -join ",`n") + "`n]", $enc)
if ($AlsoCurrent) { Copy-Item $file "$b\data\players.json" -Force }
"Season ${Season}: $($all.Count) drivers saved."
