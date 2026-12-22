const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync('App.tsx', 'utf8');
const config = JSON.parse(fs.readFileSync('app.json', 'utf8')).expo;

test('branded PDF renderer is wired to workout and nutrition exports', () => {
  assert.match(app, /renderPlanPdfHtml\(plan, kind, lang, accent\)/);
  assert.match(app, /margins: \{ left: 34, right: 34, top: 38, bottom: 38 \}/);
});

test('Android hardware Back navigates instead of immediately exiting detail screens', () => {
  assert.match(app, /BackHandler\.addEventListener\('hardwareBackPress'/);
  assert.match(app, /if \(detail\) \{ setDetail\(null\); return true; \}/);
  assert.match(app, /if \(tab !== 'home'\) \{ setTab\('home'\); return true; \}/);
});

test('profile screen supports curated avatars, private upload, and display name only', () => {
  assert.match(app, /profile-avatars/);
  assert.match(app, /avatar_path: profileAvatarPath/);
  assert.match(app, /avatar-06\.png/);
  assert.doesNotMatch(app, /updateUser\(\{\s*email/);
});

test('accent palette is persisted locally and includes six options', () => {
  assert.match(app, /ironx\.accent\.v1/);
  for (const color of ['#A5F36B', '#55A8FF', '#FF626B', '#FF9B42', '#B58CFF', '#42D6C5']) assert.ok(app.includes(color));
});

test('Android app uses the custom IRONX icon and avoids unsupported edge-to-edge config', () => {
  assert.equal(config.icon, './assets/ironx-icon.png');
  assert.equal(config.android.icon, './assets/ironx-icon.png');
  assert.equal(config.android.edgeToEdgeEnabled, undefined);
  assert.ok(fs.statSync('assets/ironx-icon.png').size > 100000);
});

test('profile reads and writes use the canonical display_name column', () => {
  assert.match(app, /select\('id,display_name,role,avatar_path,gender'\)/);
  assert.match(app, /select\('id,display_name,role'\)/);
  assert.match(app, /update\(\{ display_name: profileName\.trim\(\), avatar_path: profileAvatarPath, gender: profileGender \}\)/);
  assert.doesNotMatch(app, /full_name/);
});

test('member dashboard includes rest-day-aware consistency streak and liquid glass cards', () => {
  assert.match(app, /getConsistencyStats\(/);
  assert.match(app, /Rest days are part of the plan and never break your streak/);
  assert.match(app, /BlurView intensity=\{18\} tint="dark"/);
  assert.match(app, /consistency\.plannedThisWeek/);
});

test('exercise library has a local catalog fallback and retryable CDN video playback', () => {
  assert.match(app, /getCatalogExerciseList\(\)/);
  assert.match(app, /getExerciseVideoUrl\(exercise\)/);
  assert.match(app, /player\.replaceAsync\(source\)/);
  assert.match(app, /player\.play\(\)/);
  assert.match(app, /getExerciseVideoSources/);
  assert.match(app, /RETRY VIDEO/);
});
