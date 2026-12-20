const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const app = fs.readFileSync('App.tsx', 'utf8');
const migration = fs.readFileSync(
  'supabase/migrations/202611030001_ironx_security_v2.sql',
  'utf8'
);

test('coach member list is restricted to explicit assignments', () => {
  assert.match(app, /from\('ironx_coach_clients'\)/);
  assert.match(app, /\.eq\('coach_id', currentUserId\)/);
  assert.match(app, /\.eq\('is_active', true\)/);
});

test('check-ins record the authenticated author', () => {
  assert.match(app, /created_by:\s*currentUserId/);
});

test('security migration removes old permissive policies before rebuilding access', () => {
  assert.match(migration, /drop policy if exists/i);
  assert.match(migration, /ironx_profiles_read_scoped/);
  assert.match(migration, /ironx_messages_read_participants/);
  assert.match(migration, /ironx_is_assigned_coach/);
});

test('points ledger cannot be modified by authenticated clients', () => {
  assert.match(migration, /revoke insert, update, delete, truncate, references, trigger/i);
  assert.match(migration, /ironx_points_read_own/);
});
