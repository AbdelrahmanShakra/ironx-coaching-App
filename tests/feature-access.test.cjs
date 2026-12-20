const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const app=fs.readFileSync('App.tsx','utf8');
test('AI coach and progress photos require an active membership while core tools remain free',()=>{
 assert.match(app,/tab === 'ai' && \(membership\?\.status === 'active'/);
 assert.match(app,/detail === 'progress' && \(membership\?\.status === 'active'/);
 assert.match(app,/Core app tools remain free/);
});
