# Installs ELVARIS studio on Windows 10 or 11. No administrator rights are needed; everything goes into your ELVARIS folder.
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$src = Split-Path -Parent $PSScriptRoot
$base = if ($env:ELVARIS_HOME) { $env:ELVARIS_HOME } else { Join-Path $env:USERPROFILE 'ELVARIS' }
$runtime = Join-Path $base 'runtime'; $node = Join-Path $runtime 'node.exe'
function Test-Node($exe) { if (-not (Test-Path -LiteralPath $exe)) { return $false }; $v = & $exe --version 2>$null; if ($v -match '^v(\d+)\.(\d+)') { return ([int]$Matches[1] -gt 20) -or (([int]$Matches[1] -eq 20) -and ([int]$Matches[2] -ge 9)) }; return $false }
function Get-Node {
  # the 64-bit Intel build also runs on Windows for ARM, where the video encoder needs it
  $url = 'https://nodejs.org/dist/latest-v22.x'; $tmp = Join-Path ([IO.Path]::GetTempPath()) ('elvaris-' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Force $tmp | Out-Null
  Write-Host '* Fetching Node 22 from nodejs.org'
  $sums = Join-Path $tmp 'sums.txt'; Invoke-WebRequest -UseBasicParsing "$url/SHASUMS256.txt" -OutFile $sums
  $line = (Select-String -LiteralPath $sums -Pattern 'node-v[\d.]+-win-x64\.zip$' | Select-Object -First 1).Line; $want, $name = $line -split '\s+', 2; $name = $name.Trim()
  $zip = Join-Path $tmp $name; Invoke-WebRequest -UseBasicParsing "$url/$name" -OutFile $zip
  if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $want) { throw 'The download is damaged. Please run this again.' }
  $out = Join-Path $tmp 'out'; New-Item -ItemType Directory -Force $out | Out-Null
  $tar = Join-Path $env:SystemRoot 'System32\tar.exe'; if (Test-Path $tar) { & $tar -xf $zip -C $out; if ($LASTEXITCODE -ne 0) { throw 'Node could not be unpacked.' } } else { Expand-Archive -LiteralPath $zip -DestinationPath $out -Force }
  if (Test-Path -LiteralPath $runtime) { Remove-Item -LiteralPath $runtime -Recurse -Force }
  New-Item -ItemType Directory -Force $base | Out-Null; Move-Item -LiteralPath (Get-ChildItem -LiteralPath $out -Directory | Select-Object -First 1).FullName -Destination $runtime
  Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
try {
  if (-not (Test-Node $node)) {
    try { Get-Node } catch { $sys = Get-Command node -ErrorAction SilentlyContinue; if ($sys -and (Test-Node $sys.Source)) { $node = $sys.Source } else { throw "Node could not be fetched: $($_.Exception.Message)" } }
  }
  if (-not (Test-Path "$env:SystemRoot\System32\msvcp140.dll") -or -not (Test-Path "$env:SystemRoot\System32\vcruntime140_1.dll")) {
    Write-Host ''; Write-Host 'The voices need a free part from Microsoft (Visual C++ Redistributable). Windows will ask for permission to install it.'
    if ((Read-Host 'Install it now? [Y/n]') -notmatch '^[nN]') { $vc = Join-Path ([IO.Path]::GetTempPath()) 'vc_redist.x64.exe'; Invoke-WebRequest -UseBasicParsing 'https://aka.ms/vs/17/release/vc_redist.x64.exe' -OutFile $vc; Start-Process -FilePath $vc -ArgumentList '/install', '/passive', '/norestart' -Wait }
  }
  $env:ELVARIS_HOME = $base
  & $node (Join-Path $src 'installer\setup.mjs') @args
  exit $LASTEXITCODE
} catch { Write-Host ''; Write-Host "The installation stopped: $($_.Exception.Message)" -ForegroundColor Red; exit 1 }
