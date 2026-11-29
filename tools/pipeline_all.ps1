param(
  [switch]$RunBlender,
  [switch]$RegenVoices,
  [switch]$SkipAudit
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Push-Location $RepoRoot

try {
  Write-Host "=== 1. Validando modulos ES y manifest.lock.json ===" -ForegroundColor Cyan
  node -e "
    const fs = require('fs'), vm = require('vm'), path = require('path');
    if (typeof vm.SourceTextModule !== 'function') {
      console.log('[warn] Execute with --experimental-vm-modules for strict ES validation');
      process.exit(0);
    }
    const files = fs.readdirSync('src').filter(f => f.endsWith('.js'));
    for (const f of files) {
      new vm.SourceTextModule(fs.readFileSync(path.join('src', f), 'utf8'), { identifier: f });
    }
    const lock = JSON.parse(fs.readFileSync('assets/gflow/manifest.lock.json', 'utf8'));
    console.log('ES modules valid:', files.length, '| models:', Object.keys(lock.models || {}).length, '| portraits:', Object.keys(lock.portraits || {}).length, '| scenes:', Object.keys(lock.scenes || {}).length, '| voices:', Object.keys(lock.voices || {}).length);
  " --experimental-vm-modules

  if ($RunBlender) {
    $BlenderExe = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
    if (-not (Test-Path $BlenderExe)) { throw "No se encontro Blender 5.3 en $BlenderExe" }
    Write-Host "=== 2. Ejecutando Blender 5.3 (Auto-Rig + RigidBody Bake) ===" -ForegroundColor Cyan
    if (Test-Path "models\_originales\soldado_japones_sh5_tpose.glb") {
      & $BlenderExe --background --python tools/blender/autorig_soldiers.py -- --input models/_originales/soldado_japones_sh5_tpose.glb --output models/soldado_japones_rig.glb --height 1.80 --decimate 0.20 --max-tex 512
    } elseif (Test-Path "models\_originales\soldado_japones_tpose.glb") {
      & $BlenderExe --background --python tools/blender/autorig_soldiers.py -- --input models/_originales/soldado_japones_tpose.glb --output models/soldado_japones_rig.glb --height 1.80 --decimate 0.20 --max-tex 512
    }
    if (Test-Path "models\_originales\soldado_japones_oficial_tpose.glb") {
      & $BlenderExe --background --python tools/blender/autorig_soldiers.py -- --input models/_originales/soldado_japones_oficial_tpose.glb --output models/soldado_japones_oficial_rig.glb --height 1.80 --decimate 0.20 --max-tex 512
    }
    if (Test-Path "models\_originales\soldado_japones_tirador_tpose.glb") {
      & $BlenderExe --background --python tools/blender/autorig_soldiers.py -- --input models/_originales/soldado_japones_tirador_tpose.glb --output models/soldado_japones_tirador_rig.glb --height 1.80 --decimate 0.20 --max-tex 512
    }
    if (Test-Path "models\_originales\soldado_chino_29ej_tpose.glb") {
      & $BlenderExe --background --python tools/blender/autorig_soldiers.py -- --input models/_originales/soldado_chino_29ej_tpose.glb --output models/soldado_chino_rig.glb --height 1.80 --decimate 0.20 --max-tex 512
    } elseif (Test-Path "models\_originales\soldado_chino_tpose.glb") {
      & $BlenderExe --background --python tools/blender/autorig_soldiers.py -- --input models/_originales/soldado_chino_tpose.glb --output models/soldado_chino_rig.glb --height 1.80 --decimate 0.20 --max-tex 512
    }
    if (Test-Path "models\_originales\soldado_chino_m35_tpose.glb") {
      & $BlenderExe --background --python tools/blender/autorig_soldiers.py -- --input models/_originales/soldado_chino_m35_tpose.glb --output models/soldado_chino_m35_rig.glb --height 1.80 --decimate 0.20 --max-tex 512
    }
    if (Test-Path "models\_originales\soldado_chino_8route_tpose.glb") {
      & $BlenderExe --background --python tools/blender/autorig_soldiers.py -- --input models/_originales/soldado_chino_8route_tpose.glb --output models/soldado_chino_8route_rig.glb --height 1.80 --decimate 0.20 --max-tex 512
    }
    & $BlenderExe --background --python tools/blender/bake_wanping_collapse.py -- --output assets/gflow/scenes/wanping_collapse.glb
  }

  if ($RegenVoices) {
    Write-Host "=== 3. Regenerando narracion neuronal ES ===" -ForegroundColor Cyan
    python tools/voice/generate_voices.py
  }

  Write-Host "=== 4. Resumen de GLBs ===" -ForegroundColor Cyan
  python -c "import glob, struct, json, os
for f in sorted(glob.glob('models/*.glb') + glob.glob('assets/gflow/scenes/*.glb')):
  data = open(f,'rb').read(); clen = struct.unpack('<I', data[12:16])[0]; g = json.loads(data[20:20+clen])
  print(f'{f:45s} {len(data)//1024:5d} KB | skins={len(g.get(\"skins\",[]))} anims={len(g.get(\"animations\",[]))}')"

  if (-not $SkipAudit) {
    Write-Host "=== 5. Auditoria Playwright (WebGL + A11y WCAG) ===" -ForegroundColor Cyan
    python tools/audit_game.py
  }
}
finally {
  Pop-Location
}
