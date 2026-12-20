const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync('src/lib/foodSearch.ts', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const sandbox = { exports: {}, URLSearchParams, fetch: async () => { throw new Error('fetch should be mocked'); } };
vm.runInNewContext(compiled, sandbox);
const { normalizeFoodProduct } = sandbox.exports;

test('food search normalizes product name, serving, macros and safe image URLs', () => {
  const result = normalizeFoodProduct({
    code: '123', product_name: 'Plain oats', brands: 'Example', quantity: '500 g',
    image_front_small_url: 'https://images.example/oats.jpg',
    nutriments: { 'energy-kcal_100g': 372, proteins_100g: 13.5, carbohydrates_100g: 60, fat_100g: 7 },
  });
  assert.equal(result.name, 'Plain oats');
  assert.equal(result.calories, 372);
  assert.equal(result.protein, 13.5);
  assert.equal(result.carbs, 60);
  assert.equal(result.fat, 7);
  assert.equal(result.image, 'https://images.example/oats.jpg');
});

test('food search rejects empty names, negative macros and non-HTTPS images', () => {
  assert.equal(normalizeFoodProduct({ product_name: '  ' }), null);
  const result = normalizeFoodProduct({ product_name: 'Food', image_front_small_url: 'http://unsafe.example/x', nutriments: { proteins_100g: -3 } });
  assert.equal(result.protein, null);
  assert.equal(result.image, null);
});

test('Food Search is connected to the food log and selected values fill the meal form', () => {
  const screen = fs.readFileSync('src/screens/MemberFeatureScreens.tsx', 'utf8');
  assert.match(screen, /searchOpenFoodFacts\(foodQuery\)/);
  assert.match(screen, /onPress=\{\(\)=>chooseFood\(item\)\}/);
  assert.match(screen, /setCalories\(item\.calories/);
});
