# Serves the First Pick site at http://localhost:8080 for previewing. Stop with Ctrl+C.
param([int]$Port = 8080)
$root = Split-Path -Parent $PSScriptRoot
$types = @{ '.html'='text/html; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.json'='application/json'; '.png'='image/png'; '.svg'='image/svg+xml'; '.ico'='image/x-icon' }
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
$l.Start()
"First Pick preview running at http://localhost:$Port/"
try {
  while ($l.IsListening) {
    $c = $l.GetContext()
    try {
    $rel = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath.TrimStart('/'))
    if (-not $rel) { $rel = 'index.html' }
    $full = [System.IO.Path]::GetFullPath((Join-Path $root $rel))
    # Only files inside the site folder: the trailing \ keeps out sibling folders whose names start the same
    # ("FrSim website saves"), which an encoded ..%2F path could otherwise reach
    if ($full.StartsWith($root + '\', [StringComparison]::OrdinalIgnoreCase) -and (Test-Path $full -PathType Leaf)) {
      $bytes = [System.IO.File]::ReadAllBytes($full)
      $ext = [System.IO.Path]::GetExtension($full).ToLower()
      $c.Response.ContentType = $(if ($types[$ext]) { $types[$ext] } else { 'application/octet-stream' })
      $c.Response.AddHeader('Cache-Control', 'no-store')
      if ($c.Request.HttpMethod -ne 'HEAD') { $c.Response.ContentLength64 = $bytes.Length; $c.Response.OutputStream.Write($bytes, 0, $bytes.Length) }
    } else { $c.Response.StatusCode = 404 }
    } catch { } finally { try { $c.Response.Close() } catch { } }
  }
} finally { $l.Stop() }
