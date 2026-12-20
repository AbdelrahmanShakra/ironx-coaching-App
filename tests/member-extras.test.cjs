const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const app = fs.readFileSync('App.tsx', 'utf8');
const screen = fs.readFileSync('src/screens/MemberExtrasScreen.tsx', 'utf8');

test('daily tools screen is reachable from More and includes help, daily quotes and to-do', () => {
  assert.match(app, /detail === 'extras'.*MemberExtrasScreen/s);
  assert.match(app, /openDetail\('extras'\)/);
  assert.match(screen, /QUOTE OF THE DAY/);
  assert.match(screen, /How to use IRONX/);
  assert.match(screen, /To-do list/);
});

test('to-do list persists per signed-in user and validates task length', () => {
  assert.match(screen, /ironx\.todo\.v1\.\$\{id \|\| 'guest'\}/);
  assert.match(screen, /AsyncStorage\.setItem/);
  assert.match(screen, /text\.length > 120/);
  assert.match(screen, /setTasks\(current=>current\.filter/);
});

test('daily quote changes by date and includes original Arabic and English copy', () => {
  assert.match(screen, /Math\.floor\(Date\.UTC/);
  assert.match(screen, /en: 'Consistency beats intensity/);
  assert.match(screen, /ar: 'الاستمرارية/);
});

test('missed-session UI records a reason through the server RPC and never penalizes rest days client-side', () => {
 const screen = fs.readFileSync('src/screens/MemberExtrasScreen.tsx','utf8');
 assert.match(screen,/ironx_record_missed_workout/);
 assert.match(screen,/p_workout_date:missedDate/);
 assert.match(screen,/p_reason:missedReason\.trim\(\)/);
 assert.match(screen,/Rest days are never counted as absences/);
});
