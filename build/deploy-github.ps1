# Publishes the built site to GitHub Pages (free, no per-deploy charge) through the GitHub API. No git install needed.
# One-time setup (done by you; never paste the token into a chat):
#   1. Create a public repository (default name "first-pick") with a README.
#   2. Create a fine-grained token for that repository with Contents: Read and write, and Pages: Read and write.
#   3. In PowerShell:  [Environment]::SetEnvironmentVariable('GITHUB_PAGES_TOKEN', '<your token>', 'User')
#   4. Put your GitHub username in build/hosting.json ("owner").
# Each deploy replaces the gh-pages branch with a single fresh commit, so the repository never grows.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
# Updates now run on GitHub (.github/workflows/update.yml), which publishes the site itself. This old deploy replaced the
# whole repository, so it's switched off; send code changes with build\cloud\push-source.ps1 instead.
if (Test-Path "$root\.github\workflows\update.yml") { "Not deployed from this PC: GitHub runs the updates now. To publish code changes: powershell -File build\cloud\push-source.ps1"; exit 0 }
$cfg = Get-Content -Raw "$PSScriptRoot\hosting.json" | ConvertFrom-Json
if (-not $cfg.owner) { "Not deployed: add your GitHub username as ""owner"" in build/hosting.json."; exit 2 }
$token = $env:GITHUB_PAGES_TOKEN
if (-not $token) { $token = [Environment]::GetEnvironmentVariable('GITHUB_PAGES_TOKEN', 'User') }
if (-not $token) { "Not deployed: GITHUB_PAGES_TOKEN isn't set. See the top of build/deploy-github.ps1."; exit 2 }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$api = "https://api.github.com/repos/$($cfg.owner)/$($cfg.repo)"
$H = @{ Authorization = "Bearer $token"; Accept = 'application/vnd.github+json'; 'X-GitHub-Api-Version' = '2022-11-28'; 'User-Agent' = 'first-pick-deploy' }
function Invoke-GitHub($method, $path, $body) {
  $p = @{ Method = $method; Uri = $api + $path; Headers = $H }
  if ($null -ne $body) { $p.Body = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Depth 6 -Compress)); $p.ContentType = 'application/json; charset=utf-8' }
  Invoke-RestMethod @p
}

# Everything the site needs
$files = @()
foreach ($f in 'index.html', 'favicon.svg', 'og.png') { if (Test-Path "$root\$f") { $files += Get-Item "$root\$f" } }
foreach ($d in 'css', 'js', 'data', 'pipeline', 'seasons') { if (Test-Path "$root\$d") { $files += Get-ChildItem "$root\$d" -Recurse -File } }

$tree = @(@{ path = '.nojekyll'; mode = '100644'; type = 'blob'; content = '' })
foreach ($f in $files) {
  $rel = $f.FullName.Substring($root.Length + 1).Replace('\', '/')
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($f.FullName))
  $blob = Invoke-GitHub Post '/git/blobs' @{ content = $b64; encoding = 'base64' }
  $tree += @{ path = $rel; mode = '100644'; type = 'blob'; sha = $blob.sha }
}
$t = Invoke-GitHub Post '/git/trees' @{ tree = $tree }
$c = Invoke-GitHub Post '/git/commits' @{ message = 'Update First Pick ' + (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm') + ' UTC'; tree = $t.sha; parents = @() }
try { Invoke-GitHub Patch "/git/refs/heads/$($cfg.branch)" @{ sha = $c.sha; force = $true } | Out-Null }
catch { Invoke-GitHub Post '/git/refs' @{ ref = "refs/heads/$($cfg.branch)"; sha = $c.sha } | Out-Null }

# Turn GitHub Pages on the first time
$site = $null
try { $site = Invoke-GitHub Get '/pages' $null } catch {
  try { $site = Invoke-GitHub Post '/pages' @{ source = @{ branch = $cfg.branch; path = '/' } } }
  catch { "Uploaded, but GitHub Pages is not switched on yet. In the repository: Settings > Pages > Source: Deploy from a branch > Branch: $($cfg.branch), / (root) > Save." }
}
$url = if ($site -and $site.html_url) { $site.html_url } elseif ($cfg.repo -ieq "$($cfg.owner).github.io") { "https://$($cfg.repo.ToLower())/" } else { "https://$($cfg.owner.ToLower()).github.io/$($cfg.repo)/" }
"Deployed $($files.Count + 1) files to $url (commit $($c.sha.Substring(0, 7))). GitHub can take a minute to show the new version."
