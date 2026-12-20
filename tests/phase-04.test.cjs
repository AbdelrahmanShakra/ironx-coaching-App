const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('workout set persistence has owner-scoped RLS and same-owner parent FK', () => {
  const sql = read('supabase/migrations/202612070001_ironx_workout_sets.sql');
  assert.match(sql, /create table if not exists public\.ironx_v2_workout_sets/);
  assert.match(sql, /foreign key \(workout_log_id, user_id\)/);
  assert.match(sql, /references public\.ironx_v2_workout_logs\(id, user_id\)/);
  assert.match(sql, /alter table public\.ironx_v2_workout_sets enable row level security/);
  assert.match(sql, /using \(user_id = \(select auth\.uid\(\)\)\)/);
  assert.match(sql, /with check \(user_id = \(select auth\.uid\(\)\)\)/);
  assert.match(sql, /grant select, insert, delete on public\.ironx_v2_workout_sets to authenticated/);
});

test('environment template contains placeholders and keeps provider keys server-only', () => {
  const env = read('.env.example');
  assert.match(env, /EXPO_PUBLIC_SUPABASE_URL=https:\/\/YOUR_PROJECT_REF\.supabase\.co/);
  assert.match(env, /EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME/);
  assert.match(env, /Server-side only/);
  assert.doesNotMatch(env, /AIza[0-9A-Za-z_-]{30,}|\bsk-[A-Za-z0-9]{20,}/);
});

test('mobile coaching workflows use canonical production tables and columns', () => {
  const app = read('App.tsx');
  for (const table of ['workout_plans', 'nutrition_plans', 'progress_checkins', 'coach_messages']) {
    assert.ok(app.includes(`from('${table}')`), `Missing production table ${table}`);
  }
  for (const legacy of ["from('plans')", "from('workouts')", "from('nutrition_meals')", "from('checkins')"]) {
    assert.ok(!app.includes(legacy), `Legacy table reference remains: ${legacy}`);
  }
  assert.match(app, /member_id: selectedMember/);
  assert.match(app, /created_by: currentUserId/);
  assert.match(app, /receiver_id/);
});

test('security migration targets only tables created by the core and V2 migrations', () => {
  const sql = read('supabase/migrations/202611030001_ironx_security_v2.sql');
  for (const table of ['profiles', 'workout_plans', 'nutrition_plans', 'memberships', 'coach_messages', 'progress_checkins', 'ironx_coach_clients', 'ironx_v2_points_ledger']) {
    assert.ok(sql.includes(`public.${table}`), `Missing canonical table ${table}`);
  }
  for (const legacy of ['public.plans', 'public.workouts', 'public.checkins', 'public.client_profiles', 'public.ai_messages']) {
    assert.ok(!sql.includes(legacy), `Legacy table reference remains: ${legacy}`);
  }
});


test('activation redemption rate-limits failed guesses without rolling back counters', () => {
  const sql = read('supabase/migrations/202612090001_ironx_trial_activation_rate_limit.sql');
  assert.match(sql, /ironx_activation_attempt_limits/);
  assert.match(sql, /for update/);
  assert.match(sql, /v_next_attempts >= 5/);
  assert.match(sql, /interval '15 minutes'/);
  assert.match(sql, /return pg_catalog\.jsonb_build_object\(\s*'ok', false/s);
  assert.match(sql, /grant execute on function public\.redeem_ironx_trial_code\(text\) to authenticated/);
  assert.match(sql, /revoke all on public\.ironx_activation_attempt_limits from public, anon, authenticated/);
});

test('activation UI handles structured rate-limit failures returned by the RPC', () => {
  const app = read('App.tsx');
  assert.match(app, /if \(!data\?\.ok\)/);
  assert.match(app, /data\?\.message \|\| 'Check the code and try again\.'/);
});

test('profile self-insert policy uses only a role accepted by the core schema', () => {
  const sql = read('supabase/migrations/202611030001_ironx_security_v2.sql');
  assert.match(sql, /role in \('member', 'client'\)/);
  assert.match(read('supabase/migrations/202612050001_ironx_profile_role_compat.sql'), /role in \('client','member','coach','admin'\)/);
});


test('profile self-insert policy stays compatible with the later client-role migration', () => {
  const security = read('supabase/migrations/202611030001_ironx_security_v2.sql');
  const compatibility = read('supabase/migrations/202612050001_ironx_profile_role_compat.sql');
  assert.match(security, /role in \('member', 'client'\)/);
  assert.match(compatibility, /role in \('client','member','coach','admin'\)/);
  assert.match(compatibility, /alter column role set default 'client'/);
});


test('legacy broad coach helper is no longer executable by public or anonymous roles', () => {
  const sql = read('supabase/migrations/202611030001_ironx_security_v2.sql');
  assert.match(sql, /revoke all on function public\.ironx_is_coach\(\) from public, anon/);
});


test('trial activation is reloaded and stale membership is cleared on sign-out', () => {
  const app = read('App.tsx');
  assert.match(app, /from\('trial_redemptions'\)/);
  assert.match(app, /from\('ironx_paid_memberships'\)/);
  assert.match(app, /setMembership\(paidMembership \?/);
  assert.match(app, /plan_code: paidMembership\.plan_code/);
  assert.match(app, /plan_code: 'TRIAL'/);
  assert.match(app, /setMembership\(null\);\s*setDetail\(null\);/);
  assert.match(app, /await loadMemberData\(\);[\s\S]{0,120}Membership activated/);
});
