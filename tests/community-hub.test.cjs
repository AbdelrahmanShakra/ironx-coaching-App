const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync('App.tsx','utf8');
const screen = fs.readFileSync('src/screens/CommunityHubScreen.tsx','utf8');
const migration = fs.readFileSync('supabase/migrations/202612120002_ironx_gamification_community.sql','utf8');
test('community hub is reachable from More and receives authenticated app context',()=>{
 assert.match(app,/CommunityHubScreen/); assert.match(app,/openDetail\('community'\)/); assert.match(app,/detail === 'community'/); assert.match(app,/supabase=\{supabase\} demoMode=\{demoMode\}/);
});
test('community hub includes report email, consent-based guardians, referrals and coach status',()=>{
 for(const token of ['mailto:?subject=','ironx_create_guardian_invite','ironx_accept_guardian_invite','ironx_guardian_summary','ironx_create_referral_code','ironx_redeem_referral','ironx_list_pending_referrals','ironx_review_referral','ironx_v2_coach_status','Mixkit Free Stock Music','Pixabay Music']) assert.ok(screen.includes(token),`missing ${token}`);
});
test('guardian data is limited and requires member invitation plus guardian acceptance',()=>{
 assert.match(migration,/member_id uuid not null[\s\S]*guardian_id uuid not null/);
 assert.match(migration,/ironx_v2_guardian_invites/);
 assert.match(migration,/ironx_accept_guardian_invite/);
 assert.match(migration,/guardian_id=\(select auth\.uid\(\)\) and status='pending'/);
 assert.match(migration,/member_id=\(select auth\.uid\(\)\) and status='active'/);
 assert.match(migration,/completed_sessions_30d/);
 assert.doesNotMatch(migration,/progress_photos|food_logs|coach_messages/);
});
test('referral vouchers are hash-stored and only created after authorized review',()=>{
 assert.match(migration,/referral_code_hash text not null unique/);
 assert.match(migration,/code_hash text not null unique/);
 assert.match(migration,/ironx_is_admin\(\) or public\.ironx_is_assigned_coach/);
 assert.match(migration,/p_discount_percent not between 1 and 100/);
 assert.match(migration,/Daily referral code limit reached/);
});
test('coach status is visible only to the coach and assigned clients',()=>{
 assert.match(migration,/ironx_v2_coach_status_read_assigned/);
 assert.match(migration,/cc\.coach_id = ironx_v2_coach_status\.coach_id/);
 assert.match(migration,/cc\.client_id = \(select auth\.uid\(\)\)/);
});
