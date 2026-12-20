import fs from 'node:fs';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const input = 'assets/anatomy/ecorche.meshopt.glb';
const output = 'assets/anatomy/ecorche.uncompressed.glb';

const src = fs.readFileSync(input);
if (src.toString('ascii', 0, 4) !== 'glTF') throw new Error('Invalid GLB');

let p = 12;
let json = null;
let bin = null;

while (p < src.length) {
  const length = src.readUInt32LE(p);
  const type = src.readUInt32LE(p + 4);
  const data = src.subarray(p + 8, p + 8 + length);
  if (type === 0x4E4F534A) json = JSON.parse(data.toString('utf8'));
  if (type === 0x004E4942) bin = data;
  p += 8 + length;
}

if (!json || !bin) throw new Error('Missing GLB JSON or BIN chunk');
await MeshoptDecoder.ready;

const views = json.bufferViews;
const outputBufferIndex = 1;
const compressedBufferIndex = 0;
const outputLength = json.buffers[outputBufferIndex].byteLength;
const decoded = new Uint8Array(outputLength);

let count = 0;

for (let i = 0; i < views.length; i++) {
  const view = views[i];
  const ext = view.extensions?.EXT_meshopt_compression;

  if (!ext) throw new Error(`Missing Meshopt extension at view ${i}`);
  if (view.buffer !== outputBufferIndex || ext.buffer !== compressedBufferIndex)
    throw new Error(`Unexpected buffer reference at view ${i}`);

  const stride = ext.byteStride;
  const size = ext.count * stride;
  if (size !== view.byteLength)
    throw new Error(`Size mismatch at view ${i}`);

  const start = ext.byteOffset || 0;
  const end = start + ext.byteLength;
  if (end > bin.length) throw new Error(`Compressed range out of bounds at view ${i}`);

  const target = decoded.subarray(view.byteOffset, view.byteOffset + size);
  const source = new Uint8Array(bin.buffer, bin.byteOffset + start, ext.byteLength);

  MeshoptDecoder.decodeGltfBuffer(
    target, ext.count, stride, source, ext.mode, ext.filter || 'NONE'
  );

  view.buffer = 0;
  delete view.extensions.EXT_meshopt_compression;
  if (Object.keys(view.extensions).length === 0) delete view.extensions;

  count++;
}

delete json.buffers[outputBufferIndex].extensions;
json.buffers = [{ byteLength: decoded.length }];

if (json.extensionsUsed)
  json.extensionsUsed = json.extensionsUsed.filter(x => x !== 'EXT_meshopt_compression');
if (json.extensionsRequired)
  json.extensionsRequired = json.extensionsRequired.filter(x => x !== 'EXT_meshopt_compression');

const jsonData = Buffer.from(JSON.stringify(json));
const jsonPadding = (4 - jsonData.length % 4) % 4;
const jsonChunk = Buffer.concat([jsonData, Buffer.alloc(jsonPadding, 0x20)]);

const binPadding = (4 - decoded.length % 4) % 4;
const binChunk = Buffer.concat([Buffer.from(decoded), Buffer.alloc(binPadding)]);

const totalLength = 12 + 8 + jsonChunk.length + 8 + binChunk.length;
const header = Buffer.alloc(12);
header.write('glTF', 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(totalLength, 8);

const jsonHeader = Buffer.alloc(8);
jsonHeader.writeUInt32LE(jsonChunk.length, 0);
jsonHeader.writeUInt32LE(0x4E4F534A, 4);

const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(binChunk.length, 0);
binHeader.writeUInt32LE(0x004E4942, 4);

fs.writeFileSync(output, Buffer.concat([
  header, jsonHeader, jsonChunk, binHeader, binChunk
]));

console.log('Decoded views:', count);
console.log('Output bytes:', totalLength);
console.log('Saved:', output);
