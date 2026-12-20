const test = require('node:test');
const assert = require('node:assert/strict');
const {
  findCatalogExercise,
  getCatalogVideoUrl,
  getCatalogExerciseRecord,
  getCatalogExerciseList,
  getExerciseVideoUrl,
  getExerciseVideoSources,
} = require('../src/lib/exerciseMedia.js');

test('exercise catalog resolves all bundled video metadata to remote CDN URLs', () => {
  const catalog = require('../exercises.json');
  const withVideo = catalog.filter(item => item.video && item.video.path);
  assert.ok(withVideo.length >= 50);
  for (const item of withVideo) {
    const url = getCatalogVideoUrl(item);
    assert.match(url, /^https:\/\/cdn\.jsdelivr\.net\/gh\/namnq\/workout-free-videos@v2\.0\.0\/media\/video\/.+\.mp4$/);
  }
});

test('exercise video lookup matches coach-plan names and catalog slugs', () => {
  const byName = findCatalogExercise('Dumbbell Bench Press');
  const bySlug = findCatalogExercise('dumbbell-bench-press');
  assert.equal(byName.slug, 'dumbbell-bench-press');
  assert.equal(bySlug.slug, byName.slug);
  assert.equal(findCatalogExercise('Dumbbell Bench Press - Flat').slug, byName.slug);
});

test('database video URL wins, with catalog CDN as a fallback when it is missing', () => {
  const direct = 'https://example.invalid/exercise.mp4';
  assert.equal(getExerciseVideoUrl({ name_en: 'Dumbbell Bench Press', video_url: direct }), direct);
  assert.match(getExerciseVideoUrl({ name_en: 'Dumbbell Bench Press', video_url: null }), /dumbbell-bench-press\.mp4$/);
});

test('unknown exercises do not receive a fabricated video URL', () => {
  assert.equal(getExerciseVideoUrl({ name_en: 'Unknown Movement', video_url: null }), '');
});

test('local exercise library fallback exposes the catalog and streaming video URLs', () => {
  const library = getCatalogExerciseList();
  assert.equal(library.length, require('../exercises.json').length);
  assert.ok(library.every(item => item.id.startsWith('catalog:')));
  assert.ok(library.filter(item => item.video_url).length >= 50);
  assert.equal(getCatalogExerciseRecord('Dumbbell Bench Press').name_en, 'Dumbbell Bench Press');
});

test('exercise video sources include a raw GitHub fallback when jsDelivr is unavailable', () => {
  const sources = getExerciseVideoSources({ name_en: 'Dumbbell Bench Press', video_url: null });
  assert.equal(sources.length, 2);
  assert.match(sources[0], /^https:\/\/cdn\.jsdelivr\.net\//);
  assert.match(sources[1], /^https:\/\/raw\.githubusercontent\.com\/namnq\/workout-free-videos\/v2\.0\.0\//);
});
