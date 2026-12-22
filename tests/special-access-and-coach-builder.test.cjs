const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync('App.tsx', 'utf8');
const gym = fs.readFileSync('src/screens/GymModelScreen.tsx', 'utf8');
const viewport = fs.readFileSync('src/screens/ThreeDViewport.tsx', 'utf8');
const builder = fs.readFileSync('src/screens/CoachPlanBuilder.tsx', 'utf8');
const space = fs.readFileSync('src/screens/SpecialSpaceScreen.tsx', 'utf8');
const migration = fs.readFileSync('supabase/migrations/202612200001_ironx_special_access_and_personal_space.sql', 'utf8');
const edge = fs.readFileSync('supabase/functions/ai-coach/index.ts', 'utf8');

test('Gym Model chooses a male or female avatar from the saved profile gender', () => {
  assert.match(app, /'gender' in p && p\.gender === 'female'/);
  assert.match(app, /select\('id,display_name,role,avatar_path,gender'\)/);
  assert.match(app, /select\('id,display_name,role,avatar_path'\)/);
  assert.match(app, /gender=\{profile\?\.gender \|\| 'male'\}/);
  assert.match(gym, /gender=\{gender\}/);
  assert.match(viewport, /buildAvatar\(stage: number, gender: 'male' \| 'female'/);
  assert.match(viewport, /userData\.elbows/);
  assert.match(viewport, /trainingPhase/);
});

test('coach builds plans from searchable exercise and food catalogues instead of raw JSON', () => {
  assert.match(app, /<CoachPlanBuilder type=\{planType\}/);
  assert.match(builder, /getCatalogExerciseList\(\)/);
  assert.match(builder, /searchOpenFoodFacts\(query\)/);
  assert.match(builder, /addExercise/);
  assert.match(builder, /addFood/);
  assert.doesNotMatch(app, /Structured items \(JSON array\)/);
});

test('special access code is single-use, non-expiring, hashed and coach/admin generated', () => {
  assert.match(migration, /code_hash text not null unique/);
  assert.match(migration, /'IXS-' \|\| upper\(encode\(extensions\.gen_random_bytes\(12\)/);
  assert.match(migration, /coalesce\(v_role,''\) not in \('coach','admin'\)/);
  assert.match(migration, /redeemed_at is not null/);
  assert.match(migration, /extensions\.digest\(v_code,'sha256'\)/);
  assert.doesNotMatch(migration, /expires_at timestamptz/);
  assert.match(app, /ironx_redeem_special_access_code/);
  assert.match(app, /ironx_create_special_access_code/);
});

test('special access bypasses paid feature gates and the AI edge function verifies its grant server-side', () => {
  assert.match(app, /const hasFullAccess = \['coach', 'admin'\]\.includes\(profile\?\.role \?\? ''\) \|\| specialAccess \|\| membership\?\.status === 'active'/);
  assert.match(app, /tab === 'ai' && \(hasFullAccess/);
  assert.match(app, /detail === 'progress' && \(hasFullAccess/);
  assert.match(edge, /ironx_special_access_grants/);
  assert.match(edge, /!specialAccess\.data/);
});

test('Personal Space is only available to special-access users and stores private member tools', () => {
  assert.match(app, /detail === 'specialSpace' && specialAccess/);
  assert.match(space, /ironx_personal_notes/);
  assert.match(space, /ironx_personal_tasks/);
  assert.match(space, /ironx_personal_checkins/);
  assert.match(space, /ironx_special_messages/);
  assert.match(migration, /alter table public\.ironx_personal_notes enable row level security/);
  assert.match(migration, /ironx_personal_notes_owner/);
  assert.match(migration, /ironx_special_messages_coach_insert/);
});
