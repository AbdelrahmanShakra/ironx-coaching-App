const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync('App.tsx', 'utf8');
const screen = fs.readFileSync('src/screens/GymModelScreen.tsx', 'utf8');
const sql = fs.readFileSync('supabase/migrations/202612120001_ironx_public_points_leaderboard.sql', 'utf8');
const community = fs.readFileSync('supabase/migrations/202612120002_ironx_gamification_community.sql', 'utf8');

test('Gym Model is reachable and levels up from recorded workout sets', () => {
  assert.match(app, /detail === 'gymModel'.*GymModelScreen/s);
  assert.match(app, /openDetail\('gymModel'\)/);
  assert.match(screen, /ironx_v2_workout_sets/);
  assert.match(screen, /Math\.floor\(sets \/ 8\)/);
  assert.match(screen, /IRONX \$\{name/);
});

test('points remain read-only and leaderboard requires explicit public opt-in', () => {
  assert.match(screen, /ironx_v2_points_ledger/);
  assert.match(screen, /leaderboard_visibility: next/);
  assert.match(sql, /settings\.leaderboard_visibility = 'public'/);
  assert.match(sql, /security invoker/i);
  assert.match(sql, /private\.ironx_get_points_leaderboard_internal/);
  assert.match(sql, /revoke all on function public\.ironx_get_points_leaderboard\(\) from public, anon/i);
  assert.doesNotMatch(screen, /insert\(\{[^}]*points_delta/s);
});

test('Gym Model avoids body photos and body measurement comparison', () => {
  assert.match(screen, /never body-size changes/);
  assert.match(screen, /3D game character/i);
});

test('Gym Model has persisted head-to-head battles and server-issued achievements',()=>{
  assert.match(screen,/ironx_create_gym_battle/);
  assert.match(screen,/ironx_respond_gym_battle/);
  assert.match(screen,/ironx_complete_gym_battle/);
  assert.match(screen,/ironx_v2_achievements/);
  assert.match(community,/ironx_v2_gym_battles/);
  assert.match(community,/unique \(user_id, event_key\)/);
  assert.match(community,/achievement:gym_rat/);
});
