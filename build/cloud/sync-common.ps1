# Shared by pull-source.ps1 and push-source.ps1: which files count as source, how to compare them with GitHub, and the
# sync point (what GitHub had at the last pull or push, kept in .claude\first-pick-sync.json, never uploaded).
$script:root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$script:cfg = Get-Content -Raw "$script:root\build\hosting.json" | ConvertFrom-Json
$script:token = $env:GITHUB_PAGES_TOKEN; if (-not $script:token) { $script:token = [Environment]::GetEnvironmentVariable('GITHUB_PAGES_TOKEN', 'User') }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$script:api = "https://api.github.com/repos/$($script:cfg.owner)/$($script:cfg.repo)"
$script:H = @{ Accept = 'application/vnd.github+json'; 'X-GitHub-Api-Version' = '2022-11-28'; 'User-Agent' = 'first-pick-sync' }
if ($script:token) { $script:H.Authorization = "Bearer $($script:token)" }
$script:syncFile = "$script:root\.claude\first-pick-sync.json"
# Saved data and the built site belong to the cloud updater; these scripts never pull or push them
$script:notSource = '^(build/(data|seasons|archive|backup-[^/]*)/|build/pipeline/(last-[^/]*|cloud-out)\.json$|index\.html$|css/|js/|data/|seasons/|pipeline/|favicon\.svg$|og\.png$|preview/|lab/|\.claude/)|/node_modules/'

function Invoke-GitHub($method, $path, $body) {
  $p = @{ Method = $method; Uri = $script:api + $path; Headers = $script:H }
  if ($null -ne $body) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Depth 6 -Compress)); $p.ContentType = 'application/json; charset=utf-8' }
  Invoke-RestMethod @p
}
function Get-LocalPath($path) { Join-Path $script:root ($path -replace '/', '\') }
$script:sha1 = [Security.Cryptography.SHA1]::Create()
# Git's own fingerprint of a file ("blob <size>\0<bytes>"), so local files compare exactly with GitHub's
function Get-BlobSha([byte[]]$bytes) { $hdr = [Text.Encoding]::ASCII.GetBytes("blob $($bytes.Length)`0"); ($script:sha1.ComputeHash([byte[]]($hdr + $bytes)) | ForEach-Object { $_.ToString('x2') }) -join '' }
function Get-LocalSha($path) { $f = Get-LocalPath $path; if (Test-Path $f -PathType Leaf) { Get-BlobSha ([IO.File]::ReadAllBytes($f)) } else { $null } }
function Get-RemoteSource($branch) {
  $head = Invoke-GitHub Get "/git/refs/heads/$branch" $null
  $commit = Invoke-GitHub Get "/git/commits/$($head.object.sha)" $null
  $tree = Invoke-GitHub Get "/git/trees/$($commit.tree.sha)?recursive=1" $null
  if ($tree.truncated) { throw 'GitHub returned a partial file list; try again.' }
  $files = [ordered]@{}; foreach ($e in @($tree.tree | Where-Object { $_.type -eq 'blob' -and $_.path -notmatch $script:notSource })) { $files[$e.path] = $e.sha }
  [pscustomobject]@{ branch = $branch; commit = $head.object.sha; tree = $commit.tree.sha; files = $files }
}
function Save-RemoteFile($branch, $path) {
  $blob = Invoke-GitHub Get "/contents/$($path)?ref=$branch" $null   # exact bytes (no CDN cache)
  $bytes = if ($blob.content) { [Convert]::FromBase64String(($blob.content -replace '\s', '')) } else { (New-Object Net.WebClient).DownloadData($blob.download_url) }
  $f = Get-LocalPath $path; New-Item -ItemType Directory -Force (Split-Path $f) | Out-Null; [IO.File]::WriteAllBytes($f, $bytes)
}
function Get-SyncPoint {
  if (-not (Test-Path $script:syncFile)) { return $null }
  $j = Get-Content -Raw $script:syncFile | ConvertFrom-Json; $files = @{}
  foreach ($p in $j.files.PSObject.Properties) { $files[$p.Name] = $p.Value }
  [pscustomobject]@{ commit = $j.commit; files = $files }
}
function Save-SyncPoint($remote) {
  New-Item -ItemType Directory -Force (Split-Path $script:syncFile) | Out-Null
  $o = [ordered]@{ branch = $remote.branch; commit = $remote.commit; at = (Get-Date).ToUniversalTime().ToString('o'); files = $remote.files }
  [IO.File]::WriteAllText($script:syncFile, ($o | ConvertTo-Json -Depth 4 -Compress))
}
