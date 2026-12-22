const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const app=fs.readFileSync('App.tsx','utf8');
test('AI coach and progress photos accept paid membership or special full access while core tools remain free',()=>{
 assert.match(app,/const hasFullAccess = \['coach', 'admin'\]\.includes\(profile\?\.role \?\? ''\) \|\| specialAccess \|\| membership\?\.status === 'active'/);
 assert.match(app,/tab === 'ai' && \(hasFullAccess/);
 assert.match(app,/detail === 'progress' && \(hasFullAccess/);
 assert.match(app,/Core app tools remain free/);
});
