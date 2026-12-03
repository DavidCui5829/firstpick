# Uploads source files changed in this folder to GitHub, without overwriting anything someone else changed there.
#   powershell -ExecutionPolicy Bypass -File .\build\cloud\push-source.ps1 -Message "What changed and why"
# Pull first (build\cloud\pull-source.ps1). This script refuses to push while GitHub has source changes this folder
# hasn't pulled, and stops if a file changed on both sides. It only uploads files that actually changed here, never the
# whole folder, so other people's work on GitHub is left alone.
# The repo is shared now (see CLAUDE.md): `main` is the live site and only takes workflow and collector changes when the
# user asks; site and scoring work goes on the `preview` branch. Saved data and the built site belong to the cloud
# updater and are never pushed from here.
#   -DryRun: only list what would be pushed (nothing is uploaded)
param([Parameter(Mandatory = $true)][string]$Message, [string]$Branch = 'main', [switch]$DryRun)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'sync-common.ps1')
if (-not $script:token) { throw "GITHUB_PAGES_TOKEN isn't set." }
$base = Get-SyncPoint
if (-not $base) { throw 'No sync point yet: run build\cloud\pull-source.ps1 first.' }

# Source files in this folder (same rules as the pull), plus anything GitHub or the sync point already tracks
function Get-LocalSourcePaths {
  $list = New-Object 'System.Collections.Generic.HashSet[string]'
  foreach ($f in 'README.md', '.gitignore', 'CLAUDE.md') { if (Test-Path (Get-LocalPath $f)) { [void]$list.Add($f) } }
  foreach ($d in '.github', 'build') { foreach ($f in Get-ChildItem (Join-Path $script:root $d) -Recurse -File) {
    $rel = $f.FullName.Substring($script:root.Length + 1).Replace('\', '/'); if ($rel -notmatch $script:notSource) { [void]$list.Add($rel) } } }
  $list
}

for ($try = 1; ; $try++) {
  $remote = Get-RemoteSource $Branch
  $paths = New-Object 'System.Collections.Generic.HashSet[string]'
  foreach ($p in (Get-LocalSourcePaths)) { [void]$paths.Add($p) }; foreach ($p in $remote.files.Keys) { [void]$paths.Add($p) }; foreach ($p in $base.files.Keys) { [void]$paths.Add($p) }
  $upload = @(); $remove = @(); $behind = @(); $conflict = @()
  foreach ($p in $paths) {
    $l = Get-LocalSha $p; $r = $remote.files[$p]; $b = $base.files[$p]
    if ($l -eq $r) { continue }
    if ($r -eq $b) { if ($l) { $upload += $p } else { $remove += $p }; continue }   # changed (or deleted) here only
    if ($l -eq $b) { $behind += $p; continue }                                        # changed on GitHub only
    $conflict += $p                                                                     # changed on both sides
  }
  if ($behind.Count -or $conflict.Count) {
    if ($behind.Count) { 'GitHub has changes this folder has not pulled yet:'; $behind | ForEach-Object { "  < $_" } }
    if ($conflict.Count) { 'Changed both here and on GitHub:'; $conflict | ForEach-Object { "  ! $_" } }
    throw 'Not pushed. Run build\cloud\pull-source.ps1 first (and merge any file changed on both sides).'
  }
  if (-not $upload.Count -and -not $remove.Count) { "Nothing to push: GitHub $Branch already matches this folder."; if (-not $DryRun) { Save-SyncPoint $remote }; return }
  if ($DryRun) { "Dry run: would push to $Branch ($($upload.Count) changed, $($remove.Count) removed):"; $upload | ForEach-Object { "  ~ $_" }; $remove | ForEach-Object { "  - $_" }; return }
  $tree = @()
  foreach ($p in $upload) { $blob = Invoke-GitHub Post '/git/blobs' @{ content = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Get-LocalPath $p))); encoding = 'base64' }; $tree += @{ path = $p; mode = '100644'; type = 'blob'; sha = $blob.sha } }
  foreach ($p in $remove) { $tree += @{ path = $p; mode = '100644'; type = 'blob'; sha = $null } }
  $t = Invoke-GitHub Post '/git/trees' @{ base_tree = $remote.tree; tree = $tree }
  $c = Invoke-GitHub Post '/git/commits' @{ message = $Message; tree = $t.sha; parents = @($remote.commit) }
  # The cloud commits data every 30 minutes; if it lands in between, GitHub refuses ("not a fast forward") and this
  # tries again on top of the newest commit (the checks above run again too)
  try { Invoke-GitHub Patch "/git/refs/heads/$Branch" @{ sha = $c.sha } | Out-Null; break }
  catch { if ($try -ge 4 -or "$_" -notmatch 'fast forward') { throw }; "GitHub moved on while uploading; retrying ($try)..."; Start-Sleep -Seconds 3 }
}
Save-SyncPoint (Get-RemoteSource $Branch)
"Pushed to $Branch (commit $($c.sha.Substring(0, 7))): $($upload.Count) changed, $($remove.Count) removed."
$upload | ForEach-Object { "  ~ $_" }; $remove | ForEach-Object { "  - $_" }
