param(
  [ValidateSet("all", "portraits", "textures", "refs_3d", "videos")]
  [string]$Only = "all",
  [switch]$DryRun,
  [switch]$Force,
  [switch]$Login
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Push-Location $RepoRoot

try {
  $uvBin = "$env:USERPROFILE\AppData\Local\hermes\bin\uv.exe"
  if (-not (Get-Command gflow -ErrorAction SilentlyContinue)) {
    if (Test-Path "$env:USERPROFILE\.local\bin\gflow.exe") {
      $env:Path = "$env:USERPROFILE\.local\bin;$env:Path"
    } elseif (Test-Path $uvBin) {
      Write-Host "[gflow] Instalando gflow-cli con uv..." -ForegroundColor Yellow
      & $uvBin tool install gflow-cli
      $env:Path = "$env:USERPROFILE\.local\bin;$env:Path"
    }
  }

  if ($Login) {
    Write-Host "[gflow] Abriendo autenticacion interactiva en Chrome..." -ForegroundColor Cyan
    gflow auth login --browser chrome
  }

  $argsList = @("tools/gflow/generate_assets.mjs")
  if ($Only -ne "all") {
    $argsList += @("--only", $Only)
  }
  if ($DryRun) {
    $argsList += "--dry-run"
  }
  if ($Force) {
    $argsList += "--force"
  }

  Write-Host "[gflow] Ejecutando: node $($argsList -join ' ')" -ForegroundColor Green
  node @argsList
}
finally {
  Pop-Location
}
