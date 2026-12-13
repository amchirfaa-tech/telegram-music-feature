# Zero-dependency static server for the prototype (Windows PowerShell 5.1+ / PowerShell 7).
#   powershell -ExecutionPolicy Bypass -File scripts/serve.ps1 [-Port 5173]
# Any static server works too, e.g. `npx serve .` or `python -m http.server 5173`.
param(
  [int]$Port = 5173,
  [string]$Root = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path $Root).Path.TrimEnd('\', '/')
$RootPrefix = $Root + [IO.Path]::DirectorySeparatorChar

$mime = @{
  '.html'  = 'text/html; charset=utf-8'
  '.js'    = 'text/javascript; charset=utf-8'
  '.mjs'   = 'text/javascript; charset=utf-8'
  '.css'   = 'text/css; charset=utf-8'
  '.json'  = 'application/json; charset=utf-8'
  '.map'   = 'application/json; charset=utf-8'
  '.svg'   = 'image/svg+xml'
  '.png'   = 'image/png'
  '.jpg'   = 'image/jpeg'
  '.jpeg'  = 'image/jpeg'
  '.webp'  = 'image/webp'
  '.gif'   = 'image/gif'
  '.ico'   = 'image/x-icon'
  '.woff2' = 'font/woff2'
  '.mp3'   = 'audio/mpeg'
  '.m4a'   = 'audio/mp4'
  '.wav'   = 'audio/wav'
  '.ogg'   = 'audio/ogg'
  '.md'    = 'text/markdown; charset=utf-8'
  '.tl'    = 'text/plain; charset=utf-8'
  '.txt'   = 'text/plain; charset=utf-8'
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Serving $Root at http://localhost:$Port/  (Ctrl+C to stop)"

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response
    try {
      $rel = [Uri]::UnescapeDataString($req.Url.AbsolutePath).TrimStart('/')
      if ($rel -eq '') { $rel = 'index.html' }
      $path = [IO.Path]::GetFullPath((Join-Path $Root $rel))
      if ((Test-Path -LiteralPath $path -PathType Container)) { $path = Join-Path $path 'index.html' }

      if ($path -ne $Root -and -not $path.StartsWith($RootPrefix, [StringComparison]::OrdinalIgnoreCase)) {
        $res.StatusCode = 403
      }
      elseif (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        $res.StatusCode = 404
        $res.ContentType = 'text/plain; charset=utf-8'
        $body = [Text.Encoding]::UTF8.GetBytes("Not found: /$rel")
        $res.OutputStream.Write($body, 0, $body.Length)
      }
      else {
        $ext = [IO.Path]::GetExtension($path).ToLowerInvariant()
        if ($mime.ContainsKey($ext)) { $res.ContentType = $mime[$ext] } else { $res.ContentType = 'application/octet-stream' }
        $res.Headers.Add('Cache-Control', 'no-store')
        $bytes = [IO.File]::ReadAllBytes($path)
        $res.ContentLength64 = $bytes.Length
        if ($req.HttpMethod -ne 'HEAD') { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
      }
      Write-Host ('{0} {1} {2}' -f $res.StatusCode, $req.HttpMethod, $req.Url.AbsolutePath)
    }
    catch {
      Write-Host ('500 {0}: {1}' -f $req.Url.AbsolutePath, $_.Exception.Message)
      try { $res.StatusCode = 500 } catch { }
    }
    finally {
      try { $res.OutputStream.Close() } catch { }
    }
  }
}
finally {
  $listener.Stop()
}
