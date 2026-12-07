# Server statico locale per sviluppo: serve la cartella del progetto su http://localhost:8765/
# POST /save/<nome> salva il corpo della richiesta in app/data/<nome> (usato da tools/build.html)
param([int]$Port = 8765)
$root = Split-Path -Parent $PSScriptRoot
$dataDir = Join-Path $root 'app\data'
$mime = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript'; '.css'='text/css'; '.json'='application/json';
           '.geojson'='application/json'; '.png'='image/png'; '.svg'='image/svg+xml'; '.ico'='image/x-icon'; '.md'='text/plain; charset=utf-8' }
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
$l.Start()
Write-Host "Server attivo su http://localhost:$Port/ (root: $root)"
while ($l.IsListening) {
  $ctx = $l.GetContext(); $req = $ctx.Request; $res = $ctx.Response
  try {
    $path = [Uri]::UnescapeDataString($req.Url.AbsolutePath)
    if ($req.HttpMethod -eq 'POST' -and $path -match '^/save/([A-Za-z0-9_\-\.]+)$') {
      $target = Join-Path $dataDir $matches[1]
      $fs = [IO.File]::Create($target); $req.InputStream.CopyTo($fs); $fs.Close()
      Write-Host "Salvato $target"
      $b = [Text.Encoding]::UTF8.GetBytes('ok'); $res.OutputStream.Write($b,0,$b.Length)
    } else {
      if ($path -eq '/') { $res.Redirect('/app/'); continue }
      if ($path.EndsWith('/')) { $path += 'index.html' }
      $file = [IO.Path]::GetFullPath((Join-Path $root $path.TrimStart('/')))
      if ($file.StartsWith($root) -and (Test-Path $file -PathType Leaf)) {
        $ext = [IO.Path]::GetExtension($file).ToLower()
        $res.ContentType = if ($mime[$ext]) { $mime[$ext] } else { 'application/octet-stream' }
        $res.Headers.Add('Cache-Control','no-cache')
        $bytes = [IO.File]::ReadAllBytes($file); $res.ContentLength64 = $bytes.Length
        $res.OutputStream.Write($bytes,0,$bytes.Length)
      } else { $res.StatusCode = 404 }
    }
  } catch { Write-Host "Errore: $_"; try { $res.StatusCode = 500 } catch {} }
  finally { try { $res.Close() } catch {} }
}
