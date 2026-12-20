const test=require('node:test');
const assert=require('node:assert/strict');
const sql= require('node:fs').readFileSync('supabase/migrations/202612120004_ironx_database_performance_cleanup.sql','utf8');
test('RLS policies cache auth.uid and overlapping policies are merged',()=>{
 assert.match(sql,/regexp_replace\(r\.qual,'auth\\\.uid\\\(\\\)'/);
 assert.match(sql,/ironx_profiles_insert_self_or_admin/);
 assert.match(sql,/ironx_profiles_update_self_or_admin/);
 assert.match(sql,/ironx_assignments_admin_insert/);
 assert.match(sql,/ironx_assignments_admin_update/);
 assert.match(sql,/ironx_assignments_admin_delete/);
});
test('all six valid foreign keys receive covering indexes',()=>{
 for(const name of ['progress_checkins_created_by_idx','ironx_coach_clients_assigned_by_idx','ironx_payment_records_verified_by_idx','ironx_v2_workout_sets_exercise_library_id_idx','nutrition_plans_coach_id_idx','trial_access_codes_redeemed_by_idx']) assert.ok(sql.includes(name),name);
});
test('only confirmed duplicate indexes are removed',()=>{
 for(const name of ['ai_messages_user_idx','messages_receiver_idx','coach_messages_sender_receiver_created_idx','coach_messages_users_idx','messages_pair_idx']) assert.ok(sql.includes(`drop index if exists public.${name}`),name);
});

test('performance cleanup does not reference legacy checkins or plans tables',()=>{
 assert.doesNotMatch(sql,/public\.(checkins|plans)\s*\(/);
 assert.doesNotMatch(sql,/drop index if exists public\.plans_client_idx/);
});
