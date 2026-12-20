const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const app=fs.readFileSync('App.tsx','utf8');
const sql=fs.readFileSync('supabase/migrations/202612120002_ironx_gamification_community.sql','utf8');
const atomic = fs.readFileSync('supabase/migrations/202612120005_ironx_atomic_workout_completion.sql','utf8');

test('workout completion uses one atomic server RPC',()=>{
 assert.match(app,/rpc\(\s*'ironx_complete_workout'/);
 assert.doesNotMatch(app,/rpc\('ironx_finalize_workout'/);
 assert.doesNotMatch(app,/\.from\('ironx_v2_workout_sets'\)\s*\.insert/);
 assert.doesNotMatch(app,/\.from\('ironx_v2_workout_logs'\)\s*\.insert/);
});

test('atomic workout RPC saves sets and awards rewards in one transaction',()=>{
 assert.match(atomic,/create or replace function private\.ironx_complete_workout/);
 assert.match(atomic,/insert into public\.ironx_v2_workout_logs/);
 assert.match(atomic,/insert into public\.ironx_v2_workout_sets/);
 assert.match(atomic,/private\.ironx_finalize_workout\(v_log\.id\)/);
 assert.match(atomic,/return jsonb_build_object\([\s\S]*'ok', true/);
 assert.match(atomic,/create or replace function public\.ironx_complete_workout/);
 assert.match(atomic,/^commit;\s*$/m);
});

test('mobile cannot directly mutate completed workout logs or sets',()=>{
 assert.match(atomic,/revoke all privileges[\s\S]*ironx_v2_workout_logs from authenticated/);
 assert.match(atomic,/revoke all privileges[\s\S]*ironx_v2_workout_sets from authenticated/);
 assert.match(atomic,/revoke all on function public\.ironx_finalize_workout\(uuid\)[\s\S]*from public, anon, authenticated/);
 assert.match(atomic,/drop policy if exists ironx_workout_sets_owner_all[\s\S]*ironx_v2_workout_sets/);
});
test('server rewards are idempotent and mobile cannot write the ledger',()=>{
 assert.match(sql,/unique \(user_id, event_key\)/);
 assert.match(sql,/revoke all on public\.ironx_v2_reward_events from public, anon, authenticated/);
 assert.match(sql,/revoke all on function private\.ironx_award_event\([\s\S]*from public, anon, authenticated/);
 assert.match(sql,/ironx_finalize_workout/);
 assert.match(sql,/ironx_record_missed_workout/);
 assert.match(sql,/weekly_streak/);
 assert.match(sql,/gym_rat/);
});
test('missed workout penalties exclude rest days and require a reason',()=>{
 assert.match(sql,/day_of_week=extract\(dow from p_workout_date\)::smallint and not s\.is_rest_day/);
 assert.match(sql,/length\(trim\(p_reason\)\) not between 3 and 240/);
 assert.match(sql,/values\(v_uid,p_workout_date,'missed',trim\(p_reason\)\)/);
 assert.match(sql,/v_uid,'missed:'\|\|p_workout_date::text,-5,'missed_workout'/);
});

test('referral vouchers are validated server-side when submitting fixed-price payments',()=>{
 assert.match(sql,/ironx_submit_payment/);
 assert.match(sql,/beneficiary_id=v_uid/);
 assert.match(sql,/redeemed_at is null and expires_at>now\(\)/);
 assert.match(sql,/v_amount := round\(v_base\*\(100-v_voucher\.discount_percent\)\/100\.0,2\)/);
 assert.match(sql,/revoke insert \(user_id,package_code,amount_egp,payment_method,reference_note,status\) on public\.ironx_payment_records from authenticated/);
});

test('rejected voucher payments release the voucher for a corrected resubmission',()=>{
 assert.match(sql,/ironx_release_rejected_voucher/);
 assert.match(sql,/old\.status='pending' and new\.status='rejected'/);
 assert.match(sql,/status in \('pending','verified'\)/);
});

test('guardian invite codes require member creation and guardian-side redemption',()=>{
 assert.match(sql,/ironx_create_guardian_invite/);
 assert.match(sql,/ironx_accept_guardian_invite/);
 assert.match(sql,/redeemed_at is null and expires_at>now\(\)/);
 assert.match(sql,/v_invite\.member_id=v_uid/);
});


test('reward event rejects NULL values and blank event keys',()=>{
 assert.match(sql,/p_points is null/);
 assert.match(sql,/p_reason is null/);
 assert.match(sql,/length\(btrim\(p_event_key\)\) not between 1 and 120/);
 assert.match(sql,/values \(p_user_id,btrim\(p_event_key\),p_points,p_reason,p_reference_id\)/);
});
