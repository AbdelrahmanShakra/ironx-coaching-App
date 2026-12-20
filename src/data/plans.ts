import type { Plan } from '../types';

export const plans = [
  { code: 'A7A', price: '250 EGP', en: 'The Foundation', ar: 'الأساس', description: 'Training plan + nutrition guidance', descriptionAr: 'خطة تمرين + إرشادات تغذية' },
  { code: '3ANTEL ALMA7ALA', price: '500 EGP', en: 'The Builder', ar: 'البناء', description: 'Training + nutrition + weekly check-ins', descriptionAr: 'تمرين وتغذية + متابعة أسبوعية' },
  { code: 'GORILLA', price: '800 EGP', en: 'The Full System', ar: 'النظام الكامل', description: 'Training + nutrition + daily follow-up by agreement', descriptionAr: 'تمرين وتغذية + متابعة يومية حسب الاتفاق' },
];
export const demoWorkout: Plan = {
  title: 'IRONX Strength Split', summary: 'Sample preview plan. Your real plan appears after your coach assigns it.',
  plan: [
    { day: 'DAY 01 · UPPER', exercises: [{ name: 'Bench press', sets: '3 × 6–8' }, { name: 'Chest-supported row', sets: '3 × 8–10' }, { name: 'Incline dumbbell press', sets: '3 × 8–12' }] },
    { day: 'DAY 02 · LOWER', exercises: [{ name: 'Squat variation', sets: '3 × 6–8' }, { name: 'Romanian deadlift', sets: '3 × 8–10' }, { name: 'Leg curl', sets: '3 × 10–12' }] },
  ],
};
export const demoNutrition: Plan = {
  title: 'Balanced Fuel', summary: 'Sample preview only. Targets should be set with your coach for your needs.', daily_calories: undefined, daily_protein_g: undefined,
  plan: [
    { meal: 'MEAL 01', name: 'Eggs, bread & vegetables', note: 'A practical balanced breakfast' },
    { meal: 'MEAL 02', name: 'Chicken or lentils, rice & salad', note: 'Protein, carbohydrates and fibre' },
    { meal: 'MEAL 03', name: 'Yoghurt or fruit snack', note: 'Choose what fits your appetite' },
  ],
};
