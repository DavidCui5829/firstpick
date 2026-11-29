# After the collector has copied its output to the clipboard: merge it, rebuild the site, and deploy it.
#   powershell -ExecutionPolicy Bypass -File ".\build\update.ps1"            (uses the clipboard)
#   powershell -ExecutionPolicy Bypass -File ".\build\update.ps1" -NoDeploy  (build only)
param([string]$From = 'clipboard', [switch]$NoDeploy)
$ErrorActionPreference = 'Stop'
& "$PSScriptRoot\pipeline\merge.ps1" -From $From
& "$PSScriptRoot\build.ps1"
if (-not $NoDeploy) {
  # Hosting is chosen in build/hosting.json: "github" (GitHub Pages, free) or "netlify" (the old host, out of credits).
  $provider = (Get-Content -Raw "$PSScriptRoot\hosting.json" | ConvertFrom-Json).provider
  if ($provider -eq 'netlify') { & "$PSScriptRoot\deploy.ps1" } else { & "$PSScriptRoot\deploy-github.ps1" }
}
