# Uploads the built site to Netlify (https://firstpicks.netlify.app).
# One-time setup, done by you (never paste the token into a chat):
#   1. Netlify > User settings > Applications > Personal access tokens > New access token.
#   2. In PowerShell:  [Environment]::SetEnvironmentVariable('NETLIFY_AUTH_TOKEN', '<your token>', 'User')
#   3. Close and reopen PowerShell (and the Claude app) so it picks the variable up.
param([string]$Site = 'firstpicks.netlify.app')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$token = $env:NETLIFY_AUTH_TOKEN
if (-not $token) { $token = [Environment]::GetEnvironmentVariable('NETLIFY_AUTH_TOKEN', 'User') }
if (-not $token) { "Not deployed: NETLIFY_AUTH_TOKEN isn't set. See the top of build/deploy.ps1, or drag the folder onto Netlify by hand."; exit 2 }

$stage = Join-Path $env:TEMP ('firstpick-' + [guid]::NewGuid())
New-Item -ItemType Directory $stage | Out-Null
Copy-Item "$root\index.html" $stage
foreach ($f in 'og.png','favicon.svg') { if (Test-Path "$root\$f") { Copy-Item "$root\$f" $stage } }
foreach ($d in 'css','js','data','pipeline','seasons') { if (-not (Test-Path "$root\$d")) { continue } Copy-Item "$root\$d" "$stage\$d" -Recurse }
$zip = "$stage.zip"
# Build the zip by hand: Compress-Archive in Windows PowerShell stores "data\x.js" with backslashes,
# which Netlify treats as file names rather than folders. Entries must use forward slashes.
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$fs = [System.IO.File]::Open($zip, [System.IO.FileMode]::Create)
$archive = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create)
foreach ($f in Get-ChildItem $stage -Recurse -File) {
  $entry = $f.FullName.Substring($stage.Length + 1).Replace('\', '/')
  [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $f.FullName, $entry) | Out-Null
}
$archive.Dispose(); $fs.Dispose()
try {
  $r = Invoke-RestMethod -Method Post -Uri "https://api.netlify.com/api/v1/sites/$Site/deploys" -Headers @{ Authorization = "Bearer $token" } -ContentType 'application/zip' -InFile $zip
  "Deployed to https://$Site (deploy $($r.id), state: $($r.state))."
} finally { Remove-Item $stage -Recurse -Force; Remove-Item $zip -Force }
