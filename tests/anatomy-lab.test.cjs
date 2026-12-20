const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync('App.tsx', 'utf8');
const gym = fs.readFileSync('src/screens/GymModelScreen.tsx', 'utf8');
const anatomy = fs.readFileSync('src/screens/AnatomyLabScreen.tsx', 'utf8');
const viewport = fs.readFileSync('src/screens/ThreeDViewport.tsx', 'utf8');
const anatomyViewport = fs.readFileSync('src/screens/AnatomyModelViewport.tsx', 'utf8');
const fetchModel = fs.readFileSync('scripts/fetch-anatomy-model.mjs', 'utf8');
const pkg = require('../package.json');

test('Gym Model uses a separate shaped 3D companion and preserves gamification integrations', () => {
  assert.match(app, /detail === 'gymModel'.*GymModelScreen/s);
  assert.match(gym, /ThreeDViewport mode="avatar"/);
  assert.match(viewport, /LatheGeometry/);
  assert.match(viewport, /CylinderGeometry/);
  assert.match(gym, /ironx_create_gym_battle/);
  for (const rpc of ['ironx_create_gym_battle', 'ironx_respond_gym_battle', 'ironx_complete_gym_battle']) assert.ok(gym.includes(rpc));
  assert.match(gym, /ironx_v2_points_ledger/);
  assert.match(gym, /ironx_v2_achievements/);
  assert.match(gym, /cosmetic detail or companion effect/);
  assert.match(gym, /training.*TRAIN/s);
  assert.match(gym, /setAction\(value\)/);
  assert.doesNotMatch(gym, /pixelStage|pixelHead|pixelBody/);
});

test('Anatomy Lab uses the real interactive anatomical model with muscles, tendons and skeleton', () => {
  assert.match(app, /detail === 'anatomyLab'.*AnatomyLabScreen/s);
  assert.match(app, /openDetail\('anatomyLab'\)/);
  assert.match(anatomy, /AnatomyModelViewport/);
  assert.match(anatomy, /634 individually named structures/);
  assert.match(anatomy, /latissimus dorsi/i);
  assert.match(anatomy, /rectus abdominis/i);
  assert.match(anatomyViewport, /GLTFLoader/);
  assert.match(anatomyViewport, /ecorche\.uncompressed\.glb/);
  assert.doesNotMatch(anatomyViewport, /MeshoptDecoder/);
  const modelBuffer = fs.readFileSync('assets/anatomy/ecorche.uncompressed.glb');
  assert.ok(modelBuffer.length > 1_000_000, 'Uncompressed anatomy model is missing or too small');
  assert.equal(modelBuffer.toString('ascii', 0, 4), 'glTF');
  assert.equal(modelBuffer.readUInt32LE(4), 2);
  assert.equal(modelBuffer.readUInt32LE(8), modelBuffer.length);
  assert.match(anatomyViewport, /createExpoCanvas/);
  assert.match(anatomyViewport, /resourcePath = asset\.localUri\.slice/);
  assert.match(anatomyViewport, /loader\.parse\(buffer, resourcePath/);
  assert.match(anatomyViewport, /Raycaster/);
  assert.match(anatomyViewport, /onPanResponderMove/);
  assert.match(anatomyViewport, /forceContextLoss/);
  assert.match(fetchModel, /320805e06aee51e2e6f6b22533eb2a59d43f2d4d/);
  assert.match(fetchModel, /rows.length !== 634/);
  assert.equal(pkg.dependencies.three, '^0.166.1');
  assert.match(pkg.scripts.postinstall, /fetch-anatomy-model/);
});

test('3D companion supports touch rotation, idle animation and GL resource cleanup', () => {
  assert.match(viewport, /PanResponder\.create/);
  assert.match(viewport, /requestAnimationFrame/);
  assert.match(viewport, /createExpoCanvas/);
  assert.match(viewport, /clientWidth: width, clientHeight: height/);
  assert.match(viewport, /fallbackText/);
  assert.match(viewport, /endFrameEXP/);
  assert.match(viewport, /renderer\?\.dispose/);
  assert.match(viewport, /disposeRuntime/);
  assert.match(viewport, /current\.alive = false/);
  assert.match(viewport, /renderLists\?\.dispose/);
  assert.match(viewport, /new Set<any>/);
  assert.match(viewport, /if \(!activeRuntime\.alive \|\| r !== activeRuntime\) return/);
  assert.match(viewport, /failRuntime\(error\)/);
  assert.doesNotMatch(viewport, /forceContextLoss/);
});
