const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('profile avatar migration keeps storage private and owner-scoped', () => {
  const sql = fs.readFileSync('supabase/migrations/202612070002_ironx_profile_avatars.sql', 'utf8');
  assert.match(sql, /public = false/);
  assert.match(sql, /bucket_id = 'profile-avatars'/);
  assert.match(sql, /storage\.foldername\(name\).*auth\.uid\(\)/s);
  assert.match(sql, /grant update \(avatar_path\) on public\.profiles to authenticated/i);
});

test('EAS config excludes local env files from uploaded source', () => {
  const ignore = fs.readFileSync('.easignore', 'utf8');
  assert.match(ignore, /^\.env\.\*$/m);
  assert.match(ignore, /!\.env\.example/);
  assert.match(ignore, /\*\.keystore/);
});
