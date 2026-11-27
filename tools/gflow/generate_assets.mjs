import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const MANIFEST_SPEC_PATH = path.join(__dirname, 'gflow_assets.json');
const LOCK_PATH = path.join(ROOT_DIR, 'assets', 'gflow', 'manifest.lock.json');

const VALID_CATEGORIES = ['portraits', 'textures', 'refs_3d', 'videos'];
const WEB_LOCK_CATEGORIES = new Set(['portraits', 'textures', 'videos']);

function parseArgs(argv) {
  const opts = {
    only: [...VALID_CATEGORIES],
    dryRun: false,
    force: false,
    help: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--force') {
      opts.force = true;
    } else if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '--only') {
      const raw = argv[i + 1];
      if (!raw || raw.startsWith('-')) {
        throw new Error('Falta valor para --only (usa portraits, textures, refs_3d o videos).');
      }
      i++;
      const requested = raw.split(',').map((s) => s.trim()).filter(Boolean);
      const invalid = requested.filter((c) => !VALID_CATEGORIES.includes(c));
      if (!requested.length || invalid.length) {
        throw new Error(`Categoría inválida en --only: ${invalid.join(', ')}. Válidas: ${VALID_CATEGORIES.join(', ')}`);
      }
      opts.only = requested;
    } else if (arg.startsWith('--only=')) {
      const raw = arg.slice('--only='.length);
      const requested = raw.split(',').map((s) => s.trim()).filter(Boolean);
      const invalid = requested.filter((c) => !VALID_CATEGORIES.includes(c));
      if (!requested.length || invalid.length) {
        throw new Error(`Categoría inválida en --only: ${invalid.join(', ')}. Válidas: ${VALID_CATEGORIES.join(', ')}`);
      }
      opts.only = requested;
    } else {
      throw new Error(`Argumento desconocido: ${arg}`);
    }
  }
  return opts;
}

function printHelp() {
  console.log([
    'MarcoPolo1937 — Generador de assets con gflow-cli',
    '',
    'Uso:',
    '  node tools/gflow/generate_assets.mjs [--only <categorias>] [--dry-run] [--force]',
    '',
    'Opciones:',
    '  --only <lista>   Una o más categorías separadas por coma:',
    `                   ${VALID_CATEGORIES.join(', ')}`,
    '  --dry-run        Muestra los comandos gflow planeados sin ejecutarlos ni tocar manifest.lock.json',
    '  --force          Regenera archivos aunque ya existan en disco',
    '  -h, --help       Muestra esta ayuda'
  ].join('\n'));
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

async function fileExists(filePath) {
  try {
    const st = await fs.stat(filePath);
    return st.size > 0;
  } catch {
    return false;
  }
}

function checkGflowInstalled() {
  const probe = spawnSync('gflow', ['--version'], {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    shell: process.platform === 'win32'
  });
  if (probe.error || probe.status !== 0) {
    const detail = probe.error?.message || probe.stderr?.trim() || `exit ${probe.status}`;
    throw new Error(
      `No se encontró el binario "gflow" en el PATH (${detail}).\n` +
      'Instálalo con Python >= 3.11 (`uv tool install gflow-cli`) y autentica Chrome interactivamente:\n' +
      '  gflow auth login --browser chrome\n' +
      'Consulta tools/gflow/README_GFLOW.md para la guía completa.'
    );
  }
}

function buildGflowArgs(category, entry) {
  const subcommand = category === 'videos' ? ['video', 't2v'] : ['image', 't2i'];
  return [
    ...subcommand,
    entry.prompt,
    '--aspect',
    entry.aspect || (category === 'videos' ? '16:9' : '1:1'),
    '-o',
    entry.output
  ];
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
    return;
  }

  if (opts.help) {
    printHelp();
    return;
  }

  const spec = await readJsonSafe(MANIFEST_SPEC_PATH, null);
  if (!spec) {
    console.error(`No se pudo leer ${MANIFEST_SPEC_PATH}`);
    process.exitCode = 1;
    return;
  }

  const defaultLock = {
    portraits: {},
    textures: {},
    refs_3d: {},
    videos: {},
    models: {}
  };
  const lock = await readJsonSafe(LOCK_PATH, defaultLock);
  for (const key of [...VALID_CATEGORIES, 'models']) {
    if (!lock[key] || typeof lock[key] !== 'object') lock[key] = {};
  }

  if (!opts.dryRun) {
    try {
      checkGflowInstalled();
    } catch (err) {
      console.error(err.message);
      process.exitCode = 1;
      return;
    }
  }

  let planned = 0;
  let generated = 0;
  let skipped = 0;
  let failed = 0;

  for (const category of opts.only) {
    const entries = Array.isArray(spec[category]) ? spec[category] : [];
    console.log(`\n=== ${category} (${entries.length} elementos) ===`);

    for (const entry of entries) {
      const absOut = path.resolve(ROOT_DIR, entry.output);
      const args = buildGflowArgs(category, entry);
      const printableCmd = `gflow ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' ')}`;

      if (opts.dryRun) {
        planned++;
        console.log(`[dry-run] (${entry.id}) ${printableCmd}`);
        continue;
      }

      const exists = await fileExists(absOut);
      if (exists && !opts.force) {
        skipped++;
        console.log(`[skip] ${entry.id}: ya existe ${entry.output}`);
        const relPosix = entry.output.replace(/\\/g, '/');
        if (WEB_LOCK_CATEGORIES.has(category) || category === 'refs_3d') {
          lock[category][entry.id] = `./${relPosix}`;
        }
        continue;
      }

      await fs.mkdir(path.dirname(absOut), { recursive: true });
      console.log(`[run] ${entry.id} -> ${entry.output}`);
      const res = spawnSync('gflow', args, {
        cwd: ROOT_DIR,
        stdio: 'inherit',
        shell: process.platform === 'win32'
      });

      if (res.status === 0 && (await fileExists(absOut))) {
        generated++;
        const relPosix = entry.output.replace(/\\/g, '/');
        lock[category][entry.id] = `./${relPosix}`;
      } else {
        failed++;
        console.error(`[error] Falló ${entry.id} (exit ${res.status ?? 'desconocido'}). Revisa tu sesión de gflow / créditos.`);
      }
    }
  }

  if (opts.dryRun) {
    console.log(`\nDry-run completo: ${planned} comandos planeados. Ningún archivo modificado.`);
    return;
  }

  await fs.mkdir(path.dirname(LOCK_PATH), { recursive: true });
  await fs.writeFile(LOCK_PATH, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
  console.log(`\nManifiesto actualizado: ${path.relative(ROOT_DIR, LOCK_PATH)}`);
  console.log(`Resumen -> generados: ${generated}, omitidos: ${skipped}, errores: ${failed}`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

await main();
