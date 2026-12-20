const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('production trial redemption uses account-scoped rate limiting', () => {
  const sql = fs.readFileSync(
    'supabase/migrations/202612090001_ironx_trial_activation_rate_limit.sql',
    'utf8'
  );

  assert.match(sql, /trial_access_codes/);
  assert.match(sql, /trial_redemptions/);
  assert.match(sql, /ironx_activation_attempt_limits/);
  assert.match(sql, /where user_id = v_uid\s+for update/i);
  assert.match(sql, /v_next_attempts >= 5/);
  assert.match(sql, /interval '15 minutes'/);
  assert.match(sql, /set search_path = ''/i);
  assert.match(sql, /'ok', true/);
  assert.match(sql, /'retry_after_seconds'/);
  assert.match(sql, /revoke all on public\.ironx_activation_attempt_limits from public, anon, authenticated/i);
  assert.match(sql, /grant execute on function public\.redeem_ironx_trial_code\(text\) to authenticated/i);
});
