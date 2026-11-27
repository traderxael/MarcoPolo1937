# Pipeline de Assets con `gflow-cli` (Google Flow)

Este módulo integra [`ffroliva/gflow-cli`](https://github.com/ffroliva/gflow-cli) con **MarcoPolo1937** sin requerir compiladores ni acoplar dependencias al navegador.

> [!IMPORTANT]
> **`gflow-cli` genera imágenes 2D y videos 16:9, no mallas 3D `.glb` directamente.**
> En el juego cumple dos roles:
> 1. **Generación directa en el juego**: retratos históricos de comandantes (`assets/gflow/portraits/`), texturas/afiches (`assets/gflow/textures/`) y cinemáticas de noticiero 1937–1945 (`assets/gflow/videos/`).
> 2. **Hojas de referencia ortográficas (`referencias/gflow_3d_refs/`)**: vistas limpias sobre fondo neutro `#808080` pensadas para convertirlas a `.glb` con un servicio **Image-to-3D** (como Meshy o Hyper3D Rodin) y optimizarlas con `gltf-transform`.

---

## 1. Requisitos previos

1. **Python 3.11 o superior** y **Google Chrome** instalado localmente.
2. **Cuenta con créditos activos de Google AI Pro / Ultra** (Google Flow).
3. Instalar `gflow-cli` (recomendado con `uv` o `pipx`):
   ```powershell
   uv tool install gflow-cli
   ```
   Si el binario te solicita navegador Playwright:
   ```powershell
   uvx playwright install chromium
   ```
4. Iniciar sesión interactiva en Chrome (no automatizable; debes aprobar manualmente tu sesión de Google / posibles verificaciones):
   ```powershell
   gflow auth login --browser chrome
   ```

---

## 2. Verificar el plan de generación (`--dry-run`)

Antes de consumir créditos, inspecciona todos los prompts y rutas de salida:

```powershell
node tools/gflow/generate_assets.mjs --dry-run
```

También puedes filtrar por categoría (`portraits`, `textures`, `refs_3d`, `videos`):

```powershell
node tools/gflow/generate_assets.mjs --only portraits --dry-run
```

---

## 3. Generar assets y actualizar `manifest.lock.json`

Ejecuta las categorías deseadas cuando `gflow` esté autenticado:

```powershell
# Retratos de comandantes (se muestran automáticamente en la radio y briefing táctico)
node tools/gflow/generate_assets.mjs --only portraits

# Clips históricos de noticiero 16:9 para las cinemáticas (intro, Pingxingguan, Shanghái, 1945)
node tools/gflow/generate_assets.mjs --only videos

# Texturas y carteles de época
node tools/gflow/generate_assets.mjs --only textures

# Hojas ortográficas para Image-to-3D
node tools/gflow/generate_assets.mjs --only refs_3d
```

El script actualiza [`assets/gflow/manifest.lock.json`](../../assets/gflow/manifest.lock.json). En tiempo de ejecución:
- Si `manifest.lock.json` tiene entradas vacías `{}` (estado por defecto), el juego usa retratos SVG históricos procedurales, cinemáticas Canvas 2D y modelos/texturas procedurales sin generar errores 404.
- En cuanto existan archivos registrados en `portraits` o `videos`, `src/hud.js` y `src/main.js` los cargan automáticamente.

---

## 4. Convertir referencias `refs_3d` a `.glb` ligeros para el motor

Para reemplazar o añadir armas, tanquetas o defensores en 3D a 60 FPS:

1. Toma una hoja generada en `referencias/gflow_3d_refs/<nombre>.png` (por ejemplo `mp18.png`, `tanqueta_tipo94.png` o `canon_tipo92.png`).
2. Pásala por un generador **Image-to-3D** (como **Meshy** o **Hyper3D Rodin**) para obtener un `.glb` base.
3. Optimiza el `.glb` con `@gltf-transform/cli` antes de incluirlo en `models/` (manteniendo presupuesto bajo de polígonos y texturas de `512px`):
   ```powershell
   npx --yes @gltf-transform/cli optimize entrada_raw.glb models/mp18_opt.glb --compress meshopt --simplify-ratio 0.1 --texture-size 512
   ```
4. Registra la ruta resultante dentro de `"models"` en `assets/gflow/manifest.lock.json`:
   ```json
   {
     "portraits": {},
     "textures": {},
     "refs_3d": {},
     "videos": {},
     "models": {
       "mp18": "./models/mp18_opt.glb",
       "tankette": "./models/tanqueta_tipo94_opt.glb"
     }
   }
   ```
   Claves soportadas en `"models"`:
   - `mp18`: reemplaza el viewmodel de la MP-18 (`src/weapons.js`).
   - `tankette`: reemplaza la Tanqueta Tipo 94 enemiga (`src/enemies.js`).
   - `cannon`: reemplaza el cañón de asedio Tipo 92 de Shanghái (`src/story.js`).
   - `truck`: reemplaza los camiones de suministros de Pingxingguan (`src/story.js`).
   - O cualquiera de las claves existentes de `MODEL_URLS` en `src/config.js`.

---

## 5. Wrapper PowerShell + Pipeline Gemini Omni 1.2 Flash

- **Wrapper 1-click Google Flow**:
  ```powershell
  powershell -ExecutionPolicy Bypass -File tools/gflow/generate_assets.ps1 -DryRun
  powershell -ExecutionPolicy Bypass -File tools/gflow/generate_assets.ps1 -Login -Only videos
  ```
- **Cinemáticas con Gemini Omni 1.2 Flash** (`tools/omni/generate_cinematics.py`):
  ```powershell
  pip install -U google-genai
  $env:GEMINI_API_KEY="tu_clave"
  python tools/omni/generate_cinematics.py --dry-run
  python tools/omni/generate_cinematics.py --scene all --resolution 720p --duration 8s
  ```
- **Pipeline maestro local 1-click** (`tools/pipeline_all.ps1`):
  ```powershell
  powershell -ExecutionPolicy Bypass -File tools/pipeline_all.ps1
  ```
