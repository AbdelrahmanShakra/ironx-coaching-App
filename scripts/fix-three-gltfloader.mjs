import fs from 'node:fs';

const file = 'node_modules/three/examples/jsm/loaders/GLTFLoader.js';

if (!fs.existsSync(file)) {
  console.error('ERROR: GLTFLoader.js not found');
  process.exit(1);
}

let source = fs.readFileSync(file, 'utf8');
const original = 'const userAgent = navigator.userAgent;';
const fixed = "const userAgent = navigator.userAgent || '';";

if (source.includes(fixed)) {
  console.log('PATCH_STATUS=ALREADY_APPLIED');
} else if (source.includes(original)) {
  fs.copyFileSync(file, `${file}.ironx-backup`);
  source = source.replace(original, fixed);
  fs.writeFileSync(file, source);
  console.log('PATCH_STATUS=APPLIED');
} else {
  console.error('ERROR: Expected GLTFLoader line not found. No changes made.');
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const oldPostinstall = pkg.scripts?.postinstall || '';
const patchCommand = 'node scripts/fix-three-gltfloader.mjs';

if (!oldPostinstall.includes(patchCommand)) {
  pkg.scripts.postinstall = oldPostinstall
    ? `${oldPostinstall} && ${patchCommand}`
    : patchCommand;
  fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
  console.log('POSTINSTALL=UPDATED');
} else {
  console.log('POSTINSTALL=ALREADY_CONFIGURED');
}
