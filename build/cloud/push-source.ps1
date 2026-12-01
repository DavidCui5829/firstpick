# Uploads First Pick's source to the GitHub repository so the scheduled GitHub workflow can run the updates.
#   -All   : source + saved data (first setup, or to restore data from this PC). Replaces the repository's files.
#   default: source/code only, on top of what's in the repository, so the data GitHub keeps updating is left alone.
# Pushing source changes makes GitHub rebuild and republish the site (no collecting).
param([switch]$All, [switch]$WithSite, [string]$Message)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$b = "$root\build"
$cfg = Get-Content -Raw "$b\hosting.json" | ConvertFrom-Json
$token = $env:GITHUB_PAGES_TOKEN; if (-not $token) { $token = [Environment]::GetEnvironmentVariable('GITHUB_PAGES_TOKEN', 'User') }
if (-not $token) { throw "GITHUB_PAGES_TOKEN isn't set." }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$api = "https://api.github.com/repos/$($cfg.owner)/$($cfg.repo)"
$H = @{ Authorization = "Bearer $token"; Accept = 'application/vnd.github+json'; 'X-GitHub-Api-Version' = '2022-11-28'; 'User-Agent' = 'first-pick-source' }
function Invoke-GitHub($method, $path, $body) {
  $p = @{ Method = $method; Uri = $api + $path; Headers = $H }
  if ($null -ne $body) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Depth 6 -Compress)); $p.ContentType = 'application/json; charset=utf-8' }
  Invoke-RestMethod @p
}
# Data folders GitHub keeps updated (only uploaded with -All)
$state = @('build\data\', 'build\seasons\', 'build\pipeline\last-full.json', 'build\pipeline\cloud-out.json', 'build\archive\')
$files = @()
foreach ($f in 'README.md', '.gitignore') { if (Test-Path "$root\$f") { $files += Get-Item "$root\$f" } }
$files += Get-ChildItem "$root\.github" -Recurse -File
$files += Get-ChildItem $b -Recurse -File | Where-Object {
  $rel = $_.FullName.Substring($root.Length + 1)
  $rel -notmatch '^build\\backup-' -and $rel -notmatch '\\node_modules\\' -and -not $rel.StartsWith('build\archive\') -and ($All -or -not ($state | Where-Object { $rel.StartsWith($_) }))
}
if ($WithSite) {
  # The built site too (only needed while GitHub Pages still publishes straight from the repository files)
  foreach ($f in 'index.html', 'favicon.svg', 'og.png') { if (Test-Path "$root\$f") { $files += Get-Item "$root\$f" } }
  foreach ($d in 'css', 'js', 'data', 'pipeline', 'seasons') { if (Test-Path "$root\$d") { $files += Get-ChildItem "$root\$d" -Recurse -File } }
}
$files_tree = @()
foreach ($f in $files) {
  $rel = $f.FullName.Substring($root.Length + 1).Replace('\', '/')
  $blob = Invoke-GitHub Post '/git/blobs' @{ content = [Convert]::ToBase64String([IO.File]::ReadAllBytes($f.FullName)); encoding = 'base64' }
  $files_tree += @{ path = $rel; mode = '100644'; type = 'blob'; sha = $blob.sha }
}
$msg = if ($Message) { $Message } elseif ($All) { 'First Pick source and data' } else { 'First Pick source update' }
# The cloud commits every 30 minutes, so if it saves between reading the latest commit and moving the branch, GitHub
# refuses ("not a fast forward"): build the commit again on top of the new latest one and retry
for ($try = 1; ; $try++) {
  $head = Invoke-GitHub Get "/git/refs/heads/$($cfg.branch)" $null
  $parent = Invoke-GitHub Get "/git/commits/$($head.object.sha)" $null
  $tree = @($files_tree)
  # The game and scoreboard archive only exists on GitHub (the cloud and the scoreboard reader add to it), so it is
  # never uploaded from this PC, and -All keeps it as it is instead of deleting it
  if ($All) { $pt = Invoke-GitHub Get "/git/trees/$($parent.tree.sha)?recursive=1" $null
    foreach ($e in @($pt.tree | Where-Object { $_.type -eq 'blob' -and $_.path -like 'build/archive/*' })) { $tree += @{ path = $e.path; mode = $e.mode; type = 'blob'; sha = $e.sha } } }
  $body = @{ tree = $tree }; if (-not $All) { $body.base_tree = $parent.tree.sha }
  $t = Invoke-GitHub Post '/git/trees' $body
  $c = Invoke-GitHub Post '/git/commits' @{ message = $msg; tree = $t.sha; parents = @($head.object.sha) }
  try { Invoke-GitHub Patch "/git/refs/heads/$($cfg.branch)" @{ sha = $c.sha } | Out-Null; break }
  catch { if ($try -ge 4 -or "$_" -notmatch 'fast forward') { throw }; "GitHub moved on while uploading; retrying on top of the latest commit ($try)..."; Start-Sleep -Seconds 3 }
}
"Pushed $($files.Count) files to $($cfg.owner)/$($cfg.repo) (commit $($c.sha.Substring(0, 7)))."
