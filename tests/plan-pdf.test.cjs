const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync('src/lib/planPdf.ts', 'utf8');
const js = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
const pdfModule = { exports: {} };
new Function('module', 'exports', js)(pdfModule, pdfModule.exports);
const { renderPlanPdfHtml } = pdfModule.exports;

test('workout PDF includes branded layout, day and exercise details', () => {
  const html = renderPlanPdfHtml({ title: 'Upper A', summary: 'Strength block', plan: [{ day: 'Day 1', exercises: [{ name: 'Bench Press', sets: '3', reps: '8', rest: '90 sec' }] }] }, 'workout', 'en', '#65B9FF');
  assert.match(html, /IRONX \/ COACHING SYSTEM/);
  assert.match(html, /Day 1/);
  assert.match(html, /Bench Press/);
  assert.match(html, /3 · 8 · 90 sec/);
  assert.match(html, /#65B9FF/);
});

test('nutrition PDF includes macros and meal items', () => {
  const html = renderPlanPdfHtml({ title: 'Daily Nutrition', daily_calories: 2200, daily_protein_g: 140, plan: [{ meal: 'Breakfast', foods: [{ name: 'Eggs', quantity: '3 pieces', calories: 210, protein_g: 18 }] }] }, 'nutrition', 'en');
  assert.match(html, /2200/);
  assert.match(html, /140/);
  assert.match(html, /Breakfast/);
  assert.match(html, /Eggs/);
});

test('PDF HTML escapes user-controlled plan content', () => {
  const html = renderPlanPdfHtml({ title: '<script>alert(1)</script>', plan: [{ day: 'A&B', exercises: [{ name: '<img src=x onerror=alert(1)>', sets: '3' }] }] }, 'workout', 'en');
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;script&gt;/);
});
