import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const files = fs.readdirSync(srcDir).filter(file => file.endsWith('.js'));
const errors = [];

for (const file of files) {
  const filePath = path.join(srcDir, file);
  const source = fs.readFileSync(filePath, 'utf8');
  let module;
  try {
    module = new vm.SourceTextModule(source, { identifier: filePath });
  } catch (error) {
    errors.push(`${file}: ${error.message}`);
    continue;
  }
  for (const specifier of module.dependencySpecifiers) {
    if (!specifier.startsWith('.')) continue;
    const resolved = path.resolve(path.dirname(filePath), specifier);
    if (!fs.existsSync(resolved)) errors.push(`${file}: missing import ${specifier}`);
  }
}

const manifestPath = path.join(root, 'assets', 'gflow', 'manifest.lock.json');
let manifest = {};
try {
  manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
} catch (error) {
  errors.push(`manifest.lock.json: ${error.message}`);
}

for (const group of ['models', 'portraits', 'scenes', 'videos', 'voices']) {
  for (const [key, value] of Object.entries(manifest[group] || {})) {
    if (typeof value !== 'string' || !value.startsWith('./')) continue;
    const resolved = path.join(root, value);
    if (!fs.existsSync(resolved)) errors.push(`manifest ${group}.${key}: missing ${value}`);
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

console.log(`ES modules valid: ${files.length}`);
console.log(`Manifest assets valid: ${Object.keys(manifest.models || {}).length} models, ${Object.keys(manifest.portraits || {}).length} portraits, ${Object.keys(manifest.scenes || {}).length} scenes, ${Object.keys(manifest.voices || {}).length} voices`);
