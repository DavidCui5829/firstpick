# After the collector has copied its output to the clipboard: merge it, rebuild the site, and deploy it.
#   powershell -ExecutionPolicy Bypass -File ".\build\update.ps1"            (uses the clipboard)
#   powershell -ExecutionPolicy Bypass -File ".\build\update.ps1" -NoDeploy  (build only)
param([string]$From = 'clipboard', [switch]$NoDeploy)
$ErrorActionPreference = 'Stop'
& "$PSScriptRoot\pipeline\merge.ps1" -From $From
& "$PSScriptRoot\build.ps1"
if (-not $NoDeploy) {
  # Hosting is chosen in build/hosting.json: "vercel" (since Dec 10: GitHub Actions pushes the site branch and Vercel
  # publishes it, so there is nothing to upload from here), "github" (GitHub Pages) or "netlify" (the old host).
  $provider = (Get-Content -Raw "$PSScriptRoot\hosting.json" | ConvertFrom-Json).provider
  if ($provider -eq 'vercel') { 'Built only. Vercel publishes the site from the site branch, which the Update First Pick workflow writes.' }
  elseif ($provider -eq 'netlify') { & "$PSScriptRoot\deploy.ps1" } else { & "$PSScriptRoot\deploy-github.ps1" }
}
