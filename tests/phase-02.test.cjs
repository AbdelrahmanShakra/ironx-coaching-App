const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/202612040001_ironx_product_features.sql'), 'utf8');
const audit = fs.readFileSync(path.join(root, 'supabase/diagnostics/schema_audit_read_only.sql'), 'utf8');

test('phase 02 adds food, progress, payments and favorites with RLS', () => {
  for (const table of ['ironx_food_logs','ironx_progress_photos','ironx_payment_records','ironx_exercise_favorites']) {
    assert.match(migration, new RegExp(`create table if not exists public\\.${table}`));
    assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`));
  }
});

test('activation code rotation is admin-only and defaults to 20 codes with 5-minute expiry', () => {
  assert.match(migration, /ironx_rotate_activation_codes/);
  assert.match(migration, /input_count integer default 20/);
  assert.match(migration, /interval '5 minutes'/);
  assert.match(migration, /not public\.ironx_is_admin\(\)/);
  assert.match(migration, /extensions\.digest\(v_code, 'sha256'\)/);
});

test('progress photos use a private storage bucket and owner-scoped object paths', () => {
  assert.match(migration, /'ironx-progress', 'ironx-progress', false/);
  assert.match(migration, /storage\.foldername\(name\).*auth\.uid\(\)::text/s);
});

test('schema audit is read-only', () => {
  assert.match(audit, /select table_name, column_name/);
  assert.doesNotMatch(audit, /\b(insert|update|delete|alter|create|drop|truncate)\s+/i);
});


test('payment members cannot forge verification metadata during insert', () => {
  const sql = fs.readFileSync('supabase/migrations/202612040001_ironx_product_features.sql', 'utf8');
  assert.match(sql, /revoke insert on public\.ironx_payment_records from authenticated/i);
  assert.match(sql, /grant insert \(user_id, amount_egp, payment_method, reference_note, status\)/i);
  assert.match(sql, /ironx_payments_admin_update/);
});
