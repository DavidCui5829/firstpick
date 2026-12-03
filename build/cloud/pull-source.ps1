# Pulls the newest source files from GitHub (main) into this folder, so nothing someone else changed (David, the
# workflows) gets overwritten by the next push. Run before every push; push-source.ps1 refuses to push until this
# folder is up to date.
#   powershell -ExecutionPolicy Bypass -File .\build\cloud\pull-source.ps1
# How it decides, file by file (the "sync point" is what GitHub had at the last pull or push, kept in
# .claude\first-pick-sync.json, which is never uploaded):
#   - same here and on GitHub                     -> nothing to do
#   - changed on GitHub only                      -> downloaded here
#   - changed here only                           -> kept (push-source.ps1 uploads it)
#   - changed on both sides                       -> kept here, listed as a conflict to sort out by hand
#   - deleted on GitHub, unchanged here           -> deleted here
# Only source files: saved data (build/data, build/seasons, build/archive, build/pipeline/last-*.json) and the built
# site belong to the cloud updater and are never pulled or pushed by these scripts.
param([string]$Branch = 'main')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'sync-common.ps1')

$remote = Get-RemoteSource $Branch
$base = Get-SyncPoint
$pulled = @(); $conflicts = @(); $deleted = @()
foreach ($path in $remote.files.Keys) {
  $r = $remote.files[$path]; $l = Get-LocalSha $path; $b = if ($base) { $base.files[$path] } else { $null }
  if ($l -eq $r) { continue }
  if ($b -and $r -eq $b) { continue }                                                    # changed here only: keep it
  if ($null -eq $l -or $l -eq $b -or ($null -eq $b -and $null -eq $base)) { Save-RemoteFile $Branch $path; $pulled += $path; continue }
  $conflicts += $path                                                                    # changed on both sides
}
if ($base) { foreach ($path in $base.files.Keys) {
  if ($remote.files.Contains($path)) { continue }
  $l = Get-LocalSha $path
  if ($l -and $l -eq $base.files[$path]) { Remove-Item (Get-LocalPath $path) -Force; $deleted += $path } elseif ($l) { $conflicts += $path }
} }
Save-SyncPoint $remote
"Pulled from GitHub $Branch ($($remote.commit.Substring(0, 7))): $($pulled.Count) updated, $($deleted.Count) deleted."
$pulled | ForEach-Object { "  + $_" }; $deleted | ForEach-Object { "  - $_" }
if ($conflicts.Count) { "Changed both here and on GitHub (kept the copy here; merge by hand):"; $conflicts | ForEach-Object { "  ! $_" }; exit 2 }
