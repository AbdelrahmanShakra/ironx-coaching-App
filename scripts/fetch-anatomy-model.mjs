import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets', 'anatomy');
const REVISION = '320805e06aee51e2e6f6b22533eb2a59d43f2d4d';
const FILES = [
  { name: 'ecorche.meshopt.glb', size: 6004016, url: `https://raw.githubusercontent.com/Charleeh/ecorche/${REVISION}/model/ecorche.meshopt.glb`, kind: 'glb' },
  { name: 'ecorche.structures.json', size: 96243, url: `https://raw.githubusercontent.com/Charleeh/ecorche/${REVISION}/model/ecorche.structures.json`, kind: 'json' },
];

await mkdir(OUT, { recursive: true });
for (const file of FILES) {
  const target = path.join(OUT, file.name);
  try {
    const current = await stat(target);
    if (current.size === file.size) {
      console.log(`ANATOMY_ASSET_OK ${file.name} ${current.size}`);
      continue;
    }
  } catch { /* fetch below */ }

  const response = await fetch(file.url, { headers: { 'User-Agent': 'IRONX-Mobile/1.1 anatomy-asset-fetch' } });
  if (!response.ok) throw new Error(`Could not download ${file.name}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length !== file.size) throw new Error(`${file.name} size mismatch: expected ${file.size}, received ${bytes.length}`);
  if (file.kind === 'glb' && bytes.subarray(0, 4).toString('ascii') !== 'glTF') throw new Error('Anatomy GLB header is invalid.');
  if (file.kind === 'json') {
    const rows = JSON.parse(bytes.toString('utf8'));
    if (!Array.isArray(rows) || rows.length !== 634) throw new Error(`Anatomy structure catalog mismatch: expected 634, received ${rows?.length}`);
  }
  await writeFile(target, bytes);
  const digest = createHash('sha256').update(bytes).digest('hex');
  console.log(`ANATOMY_ASSET_DOWNLOADED ${file.name} ${bytes.length} SHA256=${digest}`);
}

const catalog = JSON.parse(await readFile(path.join(OUT, 'ecorche.structures.json'), 'utf8'));
if (catalog.length !== 634) throw new Error('Anatomy structure catalog failed final verification.');
console.log(`ANATOMY_MODEL_READY structures=${catalog.length} revision=${REVISION}`);
