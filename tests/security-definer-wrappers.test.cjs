const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sql=fs.readFileSync('supabase/migrations/202612120003_ironx_security_definer_wrappers.sql','utf8');
test('exposed security-definer helpers are moved to private and public names become invoker wrappers',()=>{
 for(const name of ['ironx_is_admin','ironx_is_assigned_coach','ironx_user_role','ironx_consume_ai_quota','redeem_ironx_trial_code']){
  assert.match(sql,new RegExp(`alter function public\\.${name.replace(/[.*+?^${}()|[\\]\\]/g,'\\$&')}\\(`));
 }
 assert.match(sql,/security invoker/);
 assert.match(sql,/private\.ironx_is_admin_internal/);
 assert.match(sql,/private\.ironx_consume_ai_quota_internal\(20,300\)/);
});
test('public role lookup is restricted to self, assigned participants, or admins',()=>{
 assert.match(sql,/target_user = \(select auth\.uid\(\)\)/);
 assert.match(sql,/cc\.is_active = true/);
 assert.match(sql,/private\.ironx_is_admin_internal\(\)/);
});
test('AI quota configuration cannot be weakened through direct RPC arguments',()=>{
 assert.match(sql,/input_limit is distinct from 20 or input_window_seconds is distinct from 300/);
 assert.match(sql,/request_count\+1,21/);
});

test('trial activation and AI quota retain compatible public RPCs without public definer execution',()=>{
 assert.match(sql,/public\.redeem_ironx_trial_code\(p_code text\)[\s\S]*security invoker/i);
 assert.match(sql,/public\.ironx_consume_ai_quota\([\s\S]*security invoker/i);
 assert.match(sql,/revoke all on function public\.ironx_consume_ai_quota\(integer,integer\) from public, anon/i);
});
