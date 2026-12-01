# Saves the ranked scoreboards copied from FRSim (FP_SCOREBOARDS + "Copy First Pick scoreboards") to GitHub, in
# build/archive/scoreboards/<UTC day>.json (one game per line). Merges with what's already there, then clears the clipboard.
#   powershell -ExecutionPolicy Bypass -File .\build\cloud\save-scoreboards.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$cfg = Get-Content -Raw "$root\build\hosting.json" | ConvertFrom-Json
$token = $env:GITHUB_PAGES_TOKEN; if (-not $token) { $token = [Environment]::GetEnvironmentVariable('GITHUB_PAGES_TOKEN', 'User') }
if (-not $token) { throw "GITHUB_PAGES_TOKEN isn't set." }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$api = "https://api.github.com/repos/$($cfg.owner)/$($cfg.repo)"
$H = @{ Authorization = "Bearer $token"; Accept = 'application/vnd.github+json'; 'X-GitHub-Api-Version' = '2022-11-28'; 'User-Agent' = 'first-pick-scoreboards' }
function Invoke-GitHub($method, $path, $body) {
  $p = @{ Method = $method; Uri = $api + $path; Headers = $H }
  if ($null -ne $body) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Depth 6 -Compress)); $p.ContentType = 'application/json; charset=utf-8' }
  Invoke-RestMethod @p
}

$text = [System.Windows.Forms.Clipboard]::GetText()
if (-not $text -or $text.TrimStart()[0] -ne '[') { throw 'The clipboard has no scoreboards. Click "Copy First Pick scoreboards" in the FRSim tab first.' }
$new = @(($text | ConvertFrom-Json) | ForEach-Object { $_ })   # unroll: Windows PowerShell returns a JSON list as one item
"Copied scoreboards: $($new.Count)"
$lines = @{}   # day -> id -> json line
foreach ($g in $new) {
  $day = [DateTimeOffset]::FromUnixTimeMilliseconds([long]$g.at).UtcDateTime.ToString('yyyy-MM-dd')
  if (-not $lines[$day]) { $lines[$day] = [ordered]@{} }
  $lines[$day][$g.id] = @($g.at, ($g | ConvertTo-Json -Depth 6 -Compress))
}
$head = Invoke-GitHub Get "/git/refs/heads/$($cfg.branch)" $null
$parent = Invoke-GitHub Get "/git/commits/$($head.object.sha)" $null
$tree = @(); $added = 0
$dir = "$root\build\archive\scoreboards"; New-Item -ItemType Directory -Force $dir | Out-Null
foreach ($day in $lines.Keys) {
  $path = "build/archive/scoreboards/$day.json"; $have = [ordered]@{}
  try { $cur = Invoke-GitHub Get "/contents/$($path)?ref=$($cfg.branch)" $null
    $old = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String(($cur.content -replace '\s', '')))
    foreach ($g in @(($old | ConvertFrom-Json) | ForEach-Object { $_ })) { $have[$g.id] = @($g.at, ($g | ConvertTo-Json -Depth 6 -Compress)) } } catch { }
  foreach ($id in $lines[$day].Keys) { if (-not $have.Contains($id)) { $have[$id] = $lines[$day][$id]; $added++ } }
  $rows = @($have.Values | Sort-Object { [long]$_[0] } | ForEach-Object { $_[1] })
  $json = "[`n" + ($rows -join ",`n") + "`n]`n"
  [IO.File]::WriteAllText("$dir\$day.json", $json, (New-Object Text.UTF8Encoding($false)))
  $blob = Invoke-GitHub Post '/git/blobs' @{ content = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)); encoding = 'base64' }
  $tree += @{ path = $path; mode = '100644'; type = 'blob'; sha = $blob.sha }
}
if ($added) {
  # Only this script writes scoreboard files, so if the cloud saves in the meantime ("not a fast forward") the same
  # files are simply committed again on top of the newest commit
  for ($try = 1; ; $try++) {
    if ($try -gt 1) { $head = Invoke-GitHub Get "/git/refs/heads/$($cfg.branch)" $null; $parent = Invoke-GitHub Get "/git/commits/$($head.object.sha)" $null }
    $t = Invoke-GitHub Post '/git/trees' @{ base_tree = $parent.tree.sha; tree = $tree }
    $c = Invoke-GitHub Post '/git/commits' @{ message = "Scoreboards: $added new games [skip ci]"; tree = $t.sha; parents = @($head.object.sha) }
    try { Invoke-GitHub Patch "/git/refs/heads/$($cfg.branch)" @{ sha = $c.sha } | Out-Null; break }
    catch { if ($try -ge 4 -or "$_" -notmatch 'fast forward') { throw }; Start-Sleep -Seconds 3 }
  }
  "Saved $added new scoreboards to GitHub (commit $($c.sha.Substring(0, 7)))."
} else { 'No new scoreboards (all were already saved).' }
[System.Windows.Forms.Clipboard]::Clear()
