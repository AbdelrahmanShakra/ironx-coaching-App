const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('Expo project is configured for both mobile platforms', () => {
  const app = JSON.parse(read('app.json')).expo;
  assert.equal(app.name, 'IRONX');
  assert.equal(app.ios.bundleIdentifier, 'com.ironx.coaching');
  assert.equal(app.android.package, 'com.ironx.coaching');
});

test('Supabase client uses only public app variables and has no service-role secret', () => {
  const source = read('src/lib/supabase.ts');
  assert.match(source, /EXPO_PUBLIC_SUPABASE_URL/);
  assert.match(source, /EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  assert.doesNotMatch(source, /SERVICE_ROLE|service_role/i);
});

test('core schema enables RLS on every private feature table', () => {
  const sql = read('supabase/migrations/202610290001_ironx_core.sql');
  for (const table of ['profiles', 'workout_plans', 'nutrition_plans', 'memberships', 'activation_codes', 'coach_messages', 'progress_checkins']) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`, 'i'));
  }
  assert.match(sql, /revoke all on public\.activation_codes from anon, authenticated/i);
  assert.match(sql, /redeem_ironx_code/);
});

test('AI provider secret is read only by the Edge Function', () => {
  const app = read('App.tsx');
  const edge = read('supabase/functions/ai-coach/index.ts');
  assert.match(app, /functions\.invoke\('ai-coach'/);
  assert.match(edge, /Deno\.env\.get\('GEMINI_API_KEY'\)/);
  assert.doesNotMatch(app, /GEMINI_API_KEY\s*=/);
});

test('required product surfaces are present in the native app', () => {
  const app = read('App.tsx');
  for (const feature of ['Training', 'Nutrition', 'IRONX COACH AI', 'coach_messages', 'redeem_ironx_trial_code', 'expo-print', 'WhatsApp coaching desk']) {
    assert.ok(app.includes(feature), `Missing feature marker: ${feature}`);
  }

  const copy = read('src/i18n/copy.ts');
  assert.match(app, /CoachScreen/);
  assert.match(app, /t\.coachDashboard/);
  assert.match(copy, /coachDashboard:\s*'Coach dashboard'/);
  assert.match(copy, /coachDashboard:\s*'لوحة الكوتش'/);
});

test('required assets and environment template exist', () => {
  assert.ok(fs.statSync(path.join(root, 'assets/ironx-equations-background.png')).size > 100_000);
  assert.ok(fs.statSync(path.join(root, 'assets/ironx-wordmark.jpg')).size > 10_000);
  assert.match(read('.env.example'), /EXPO_PUBLIC_SUPABASE_URL/);
  assert.match(read('.env.example'), /GEMINI_API_KEY/);
});


test('Termux local verification is available as one safe command', () => {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const script = fs.readFileSync('scripts/verify-local.sh', 'utf8');
  assert.equal(pkg.scripts['verify:local'], 'bash scripts/verify-local.sh');
  assert.match(script, /npm ci/);
  assert.match(script, /npm test/);
  assert.match(script, /npm run typecheck/);
  assert.match(script, /expo-doctor@1\.21\.9/);
  assert.doesNotMatch(script, /^\s*npm audit fix/m);
});
