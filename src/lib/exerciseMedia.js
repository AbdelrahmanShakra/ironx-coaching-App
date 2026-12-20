const exerciseCatalog = require('../../exercises.json');

const EXERCISE_VIDEO_CDN = 'https://cdn.jsdelivr.net/gh/namnq/workout-free-videos@v2.0.0/';

function normalizeExerciseLabel(value) {
  return String(value || '').trim().toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]/g, '');
}

function findCatalogExercise(name) {
  const wanted = normalizeExerciseLabel(name);
  if (!wanted) return null;
  const exact = exerciseCatalog.find(item =>
    normalizeExerciseLabel(item.name) === wanted ||
    normalizeExerciseLabel(item.slug) === wanted
  );
  if (exact) return exact;
  if (wanted.length < 5) return null;
  return exerciseCatalog.find(item => {
    const name = normalizeExerciseLabel(item.name);
    const slug = normalizeExerciseLabel(item.slug);
    return name.includes(wanted) || wanted.includes(name) ||
      slug.includes(wanted) || wanted.includes(slug);
  }) || null;
}

function getCatalogVideoUrl(item) {
  const path = String(item?.video?.path || '').replace(/^\/+/, '');
  return path ? `${EXERCISE_VIDEO_CDN}${path}` : '';
}

function getCatalogExerciseRecord(name) {
  const item = findCatalogExercise(name);
  if (!item) return null;
  return {
    id: `catalog:${item.slug}`,
    name_en: item.name,
    name_ar: item.name,
    muscle_group: item.primaryMuscle || 'general',
    secondary_muscles: item.secondaryMuscles || [],
    equipment: (item.equipment || []).join(', '),
    difficulty: item.level || 'beginner',
    instructions_en: (item.cues || []).join(' · '),
    instructions_ar: (item.cues || []).join(' · '),
    mistakes_en: '',
    mistakes_ar: '',
    breathing_en: '',
    breathing_ar: '',
    safety_notes_en: '',
    safety_notes_ar: '',
    alternatives: [],
    video_url: getCatalogVideoUrl(item),
    thumbnail_url: '',
    is_active: true,
  };
}

function getCatalogExerciseList() {
  return exerciseCatalog.map(item => getCatalogExerciseRecord(item.name)).filter(Boolean);
}

function getExerciseVideoSources(exercise) {
  const direct = String(exercise?.video_url || '').trim();
  const item = findCatalogExercise(exercise?.name_en) || findCatalogExercise(exercise?.name_ar);
  const catalogUrl = getCatalogVideoUrl(item);
  const sources = [];
  if (/^https?:\/\//i.test(direct)) sources.push(direct);
  if (catalogUrl && !sources.includes(catalogUrl)) sources.push(catalogUrl);
  const path = String(item?.video?.path || '').replace(/^\/+/, '');
  const rawUrl = path ? `https://raw.githubusercontent.com/namnq/workout-free-videos/v2.0.0/${path}` : '';
  if (rawUrl && !sources.includes(rawUrl)) sources.push(rawUrl);
  return sources;
}

function getExerciseVideoUrl(exercise) {
  return getExerciseVideoSources(exercise)[0] || '';
}

module.exports = {
  findCatalogExercise,
  getCatalogVideoUrl,
  getCatalogExerciseRecord,
  getCatalogExerciseList,
  getExerciseVideoUrl,
  getExerciseVideoSources,
  normalizeExerciseLabel,
};
