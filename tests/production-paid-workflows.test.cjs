const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/202612110001_ironx_paid_memberships_and_payment_packages.sql'), 'utf8');
const app = fs.readFileSync(path.join(root, 'App.tsx'), 'utf8');
const features = fs.readFileSync(path.join(root, 'src/screens/MemberFeatureScreens.tsx'), 'utf8');

test('paid activation codes store hashes only and are admin-generated with short expiry', () => {
  assert.match(migration, /code_hash text not null unique/);
  assert.match(migration, /extensions\.digest\(v_code,'sha256'\)/);
  assert.match(migration, /auth\.uid\(\).*ironx_is_admin/s);
  assert.match(migration, /v_now \+ interval '5 minutes'/);
  assert.match(migration, /input_count < 1 or input_count > 20/);
  assert.match(migration, /revoke all on public\.ironx_paid_activation_batches,[\s\S]*from public, anon, authenticated/);
});

test('paid activation redemption is single-use, owner-bound and rate-limited', () => {
  assert.match(migration, /for update/);
  assert.match(migration, /redeemed_at is not null or v_paid\.expires_at <= v_now/);
  assert.match(migration, /ironx_activation_attempt_limits/);
  assert.match(migration, /insert into public\.ironx_paid_memberships/);
  assert.match(migration, /grant select on public\.ironx_paid_memberships to authenticated/);
});

test('paid membership is loaded and activation routes paid codes to paid RPC', () => {
  assert.match(app, /from\('ironx_paid_memberships'\)/);
  assert.match(app, /ironx_redeem_paid_activation_code/);
  assert.match(app, /redeem_ironx_trial_code/);
  assert.match(app, /plan_code: paidMembership\.plan_code/);
});

test('payment submissions use fixed package prices and cannot choose arbitrary amounts', () => {
  assert.match(features, /p_package_code:packageCode/);
  assert.match(features, /p_voucher_code:voucherCode\.trim\(\)\|\|null/);
  const community = fs.readFileSync(path.join(root, 'supabase/migrations/202612120002_ironx_gamification_community.sql'), 'utf8');
  assert.match(community, /v_amount := round\(v_base\*\(100-v_voucher\.discount_percent\)\/100\.0,2\)/);
  assert.match(community, /revoke insert on public\.ironx_payment_records from authenticated/);
  assert.match(features, /A7A' as const,price:250/);
  assert.match(features, /3ANTEL ALMA7ALA' as const,price:500/);
  assert.match(features, /GORILLA' as const,price:800/);
  assert.doesNotMatch(features, /Field label="Amount \(EGP\)"/);
});

test('production migration removes only the redundant auth profile trigger', () => {
  assert.match(migration, /drop trigger if exists ironx_auth_user_profile on auth\.users/);
  assert.doesNotMatch(migration, /drop trigger if exists on_auth_user_created/);
});


test('daily water logging is owner-scoped and uses only coach-provided targets', () => {
  assert.match(migration, /create table if not exists public\.ironx_water_logs/);
  assert.match(migration, /amount_ml between 50 and 1000/);
  assert.match(migration, /for all to authenticated[\s\S]*user_id=\(select auth\.uid\(\)\)/);
  assert.match(features, /from\('ironx_water_logs'\)/);
  assert.match(features, /amount_ml:250/);
  assert.match(features, /Follow your coach/);
  assert.match(app, /targetLiters=\{plan\?\.water_liters\}/);
});

test('food log daily calorie total excludes entries from previous dates', () => {
  assert.match(features, /todayRows = rows\.filter/);
  assert.match(features, /todayRows\.reduce/);
});

test('app remains usable before the optional paid-membership migration is deployed', () => {
  assert.match(app, /PGRST205','42P01/);
  assert.match(app, /Paid activation requires the pending database migration/);
  assert.match(features, /PGRST202.*voucherCode/);
  assert.match(features, /from\('ironx_payment_records'\)\.insert/);
});
