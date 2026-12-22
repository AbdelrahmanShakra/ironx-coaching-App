export type ExportPlan = {
  title?: string;
  summary?: string;
  plan?: any[];
  daily_calories?: number | null;
  daily_protein_g?: number | null;
};

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char] as string));

const list = (value: unknown) => Array.isArray(value) ? value : [];
const field = (item: any, keys: string[], fallback = '') => {
  for (const key of keys) if (item?.[key] !== undefined && item?.[key] !== null && item?.[key] !== '') return item[key];
  return fallback;
};

function renderExercise(exercise: any, index: number, ar: boolean) {
  const name = field(exercise, ar ? ['name_ar', 'name'] : ['name', 'name_en'], ar ? `تمرين ${index + 1}` : `Exercise ${index + 1}`);
  const meta = [
    field(exercise, ['sets'], ''), field(exercise, ['reps'], ''), field(exercise, ['rest'], ''),
    field(exercise, ['tempo'], ''), field(exercise, ['duration'], ''),
  ].filter(Boolean).map(esc).join(' · ');
  const note = field(exercise, ar ? ['note_ar', 'notes_ar', 'note', 'notes'] : ['note', 'notes', 'note_en'], '');
  return `<div class="entry"><div class="entry-main"><b>${esc(name)}</b>${meta ? `<span>${meta}</span>` : ''}</div>${note ? `<p>${esc(note)}</p>` : ''}</div>`;
}

function renderMeal(item: any, index: number, ar: boolean) {
  const title = field(item, ar ? ['meal_ar', 'meal', 'name_ar', 'name'] : ['meal', 'name', 'meal_name'], ar ? `وجبة ${index + 1}` : `Meal ${index + 1}`);
  const foods = list(item.foods || item.items || item.meals || item.exercises);
  const foodHtml = foods.length
    ? foods.map((food: any, i: number) => {
      if (typeof food === 'string') return `<div class="entry"><b>${esc(food)}</b></div>`;
      const foodName = field(food, ar ? ['name_ar', 'name'] : ['name', 'name_en'], ar ? `صنف ${i + 1}` : `Food ${i + 1}`);
      const details = [field(food, ['quantity', 'portion'], ''), field(food, ['calories'], '') ? `${food.calories} kcal` : '', field(food, ['protein_g'], '') ? `${food.protein_g}g protein` : '', field(food, ['nutrition_basis'], '')].filter(Boolean).map(esc).join(' · ');
      return `<div class="entry"><div class="entry-main"><b>${esc(foodName)}</b>${details ? `<span>${details}</span>` : ''}</div></div>`;
    }).join('')
    : `<p class="muted">${esc(field(item, ar ? ['note_ar', 'note', 'description_ar', 'description'] : ['note', 'description'], ''))}</p>`;
  const macros = ['calories', 'protein_g', 'carbs_g', 'fat_g'].filter((key) => item?.[key] !== undefined && item?.[key] !== null)
    .map((key) => `<span>${esc(key.replace('_g', '').toUpperCase())}: ${esc(item[key])}${key.endsWith('_g') ? 'g' : ' kcal'}</span>`).join('');
  return `<section class="plan-card"><div class="section-head"><span class="number">${String(index + 1).padStart(2, '0')}</span><h2>${esc(title)}</h2></div>${foodHtml}${macros ? `<div class="macro-row">${macros}</div>` : ''}</section>`;
}

export function renderPlanPdfHtml(plan: ExportPlan, kind: 'workout' | 'nutrition', lang: 'ar' | 'en', accent = '#A5F36B') {
  const ar = lang === 'ar';
  const rows = list(plan.plan);
  const body = kind === 'workout'
    ? rows.map((item: any, index: number) => {
      const title = field(item, ar ? ['day_ar', 'day', 'name_ar', 'name'] : ['day', 'name', 'title'], ar ? `اليوم ${index + 1}` : `Day ${index + 1}`);
      const exercises = list(item.exercises || item.items || item.workout);
      const details = exercises.length ? exercises.map((exercise: any, i: number) => renderExercise(exercise, i, ar)).join('')
        : `<p class="muted">${esc(field(item, ar ? ['note_ar', 'note', 'description'] : ['note', 'description'], ''))}</p>`;
      return `<section class="plan-card"><div class="section-head"><span class="number">${String(index + 1).padStart(2, '0')}</span><h2>${esc(title)}</h2></div>${details}</section>`;
    }).join('')
    : rows.map((item: any, index: number) => renderMeal(item, index, ar)).join('');
  const metrics = kind === 'nutrition' ? `<div class="stats">${plan.daily_calories ? `<div><small>${ar ? 'السعرات اليومية' : 'DAILY CALORIES'}</small><b>${esc(plan.daily_calories)} kcal</b></div>` : ''}${plan.daily_protein_g ? `<div><small>${ar ? 'البروتين اليومي' : 'DAILY PROTEIN'}</small><b>${esc(plan.daily_protein_g)} g</b></div>` : ''}</div>` : '';
  const title = ar ? (kind === 'workout' ? 'خطة التدريب' : 'الخطة الغذائية') : (kind === 'workout' ? 'TRAINING PLAN' : 'NUTRITION PLAN');
  return `<!doctype html><html lang="${lang}" dir="${ar ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
  @page{size:A4;margin:15mm}*{box-sizing:border-box}body{font-family:Arial,"Noto Naskh Arabic",sans-serif;color:#17211c;background:#f4f6f4;margin:0;line-height:1.55;-webkit-print-color-adjust:exact;print-color-adjust:exact}.sheet{max-width:800px;margin:0 auto;background:#fff;min-height:100vh;padding:34px}.hero{background:#0b120e;color:#fff;border-radius:18px;padding:26px 28px;position:relative;overflow:hidden}.brand{font-size:11px;letter-spacing:3px;color:${accent};font-weight:900}.hero h1{font-size:25px;line-height:1.2;margin:12px 0 6px;font-weight:900}.hero p{font-size:12px;color:#c3cdc6;margin:0}.rule{height:4px;width:52px;border-radius:5px;background:${accent};margin:18px 0 22px}.plan-title{font-size:20px;font-weight:900;margin:0 0 5px}.summary{color:#69756d;font-size:11px;margin:0 0 18px}.stats{display:flex;gap:10px;margin:14px 0 20px}.stats div{flex:1;padding:12px 14px;background:#f0f5ee;border:1px solid #dce8d7;border-radius:12px}.stats small{display:block;font-size:8px;letter-spacing:1px;color:#6d7b70;font-weight:800}.stats b{font-size:18px;color:#18251c}.plan-card{border:1px solid #e2e9e3;border-radius:13px;padding:15px 17px;margin:0 0 12px;break-inside:avoid}.section-head{display:flex;align-items:center;gap:10px;border-bottom:1px solid #e8eee9;padding-bottom:9px;margin-bottom:8px}.number{background:${accent};color:#10200f;border-radius:7px;padding:4px 8px;font-size:10px;font-weight:900}.section-head h2{font-size:14px;margin:0;font-weight:900}.entry{padding:8px 0;border-bottom:1px solid #f0f2f0}.entry:last-child{border-bottom:0}.entry-main{display:flex;justify-content:space-between;gap:12px;align-items:baseline}.entry b{font-size:11px}.entry span{font-size:9px;color:#68756d}.entry p,.muted{font-size:10px;color:#68756d;margin:4px 0 0}.macro-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.macro-row span{background:#f0f5ee;border-radius:7px;padding:5px 8px;font-size:9px;color:#405047}.footer{border-top:1px solid #e6ece7;margin-top:26px;padding-top:12px;color:#839087;font-size:8px;display:flex;justify-content:space-between;gap:12px}.footer b{color:#34453a}@media print{body{background:#fff}.sheet{padding:0;min-height:auto}.plan-card{break-inside:avoid}}
  </style></head><body><main class="sheet"><header class="hero"><div class="brand">IRONX / COACHING SYSTEM</div><h1>${title}</h1><p>${ar ? 'خطة شخصية منظمة لمساعدتك على الالتزام والتقدم.' : 'A structured plan built for consistency and measurable progress.'}</p></header><div class="rule"></div><h2 class="plan-title">${esc(plan.title || title)}</h2>${plan.summary ? `<p class="summary">${esc(plan.summary)}</p>` : ''}${metrics}${body || `<p class="muted">${ar ? 'لا توجد تفاصيل متاحة في الخطة.' : 'No plan details available.'}</p>`}<footer class="footer"><b>IRONX · TRAIN WITH PURPOSE</b><span>${ar ? 'استخدم الخطة حسب توجيهات مدربك.' : 'Follow your coach’s guidance.'}</span></footer></main></body></html>`;
}
