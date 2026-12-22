import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { C } from '../theme';
import { getCatalogExerciseList } from '../lib/exerciseMedia';
import { searchOpenFoodFacts, type FoodSearchResult } from '../lib/foodSearch';

type Props = { type: 'workout' | 'nutrition'; value: string; onChange: (value: string) => void; lang: 'ar' | 'en' };
type Food = { id: string; name: string; quantity: string; calories: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; brand?: string; nutrition_basis?: string };
const arText = (ar: boolean, en: string, arValue: string) => ar ? arValue : en;
const exercises: any[] = getCatalogExerciseList() as any[];
const localFoods: Food[] = [
  ['rice-cooked','Cooked white rice','أرز أبيض مطبوخ',130,2.7,28.2,0.3],
  ['chicken-breast','Chicken breast, cooked','صدر فراخ مطبوخ',165,31,0,3.6],
  ['egg','Whole egg','بيضة كاملة',143,12.6,0.7,9.5],
  ['egg-white','Egg white','بياض بيض',52,10.9,0.7,0.2],
  ['oats','Oats, dry','شوفان جاف',389,16.9,66.3,6.9],
  ['banana','Banana','موز',89,1.1,22.8,0.3],
  ['apple','Apple','تفاح',52,0.3,13.8,0.2],
  ['potato','Boiled potato','بطاطس مسلوقة',87,1.9,20.1,0.1],
  ['sweet-potato','Sweet potato','بطاطا',86,1.6,20.1,0.1],
  ['lentils','Cooked lentils','عدس مطبوخ',116,9,20.1,0.4],
  ['beans','Cooked fava beans','فول مدمس',110,7.6,19.7,0.4],
  ['yogurt','Plain yogurt','زبادي سادة',61,3.5,4.7,3.3],
  ['milk','Whole milk','لبن كامل الدسم',61,3.2,4.8,3.3],
  ['tuna','Tuna in water, drained','تونة بالماء مصفاة',116,25.5,0,0.8],
  ['beef','Lean beef, cooked','لحم بقري قليل الدهن',217,26,0,12],
  ['pasta','Cooked pasta','مكرونة مطبوخة',158,5.8,30.9,0.9],
  ['bread-baladi','Egyptian baladi bread','عيش بلدي',275,9,56,2],
  ['cottage-cheese','Cottage cheese','جبنة قريش',98,11.1,3.4,4.3],
  ['orange','Orange','برتقال',47,0.9,11.8,0.1],
  ['peanuts','Peanuts','فول سوداني',567,25.8,16.1,49.2],
  ['almonds','Almonds','لوز',579,21.2,21.6,49.9],
  ['olive-oil','Olive oil','زيت زيتون',884,0,0,100],
  ['tomato','Tomato','طماطم',18,0.9,3.9,0.2],
  ['cucumber','Cucumber','خيار',15,0.7,3.6,0.1],
  ['salmon','Salmon, cooked','سلمون مطبوخ',206,22.1,0,12.4],
].map(([id,name,nameAr,cal,protein,carbs,fat]) => ({ id:String(id), name: String(name), quantity:'100 g', calories:Number(cal), protein_g:Number(protein), carbs_g:Number(carbs), fat_g:Number(fat), brand: String(nameAr) }));

function parseItems(value: string, type: Props['type']): any[] {
  try { const parsed = JSON.parse(value); if (Array.isArray(parsed) && parsed.length) return parsed; } catch { /* use a safe starter */ }
  return type === 'workout' ? [{ day: 'DAY 01', exercises: [] }] : [{ meal: 'BREAKFAST', name: '', note: '', foods: [] }];
}
function saveJson(onChange: Props['onChange'], items: any[]) { onChange(JSON.stringify(items)); }

export function CoachPlanBuilder({ type, value, onChange, lang }: Props) {
  const ar = lang === 'ar';
  const items = useMemo(() => parseItems(value, type), [value, type]);
  const [activeDay, setActiveDay] = useState(0);
  const [query, setQuery] = useState('');
  const [foodResults, setFoodResults] = useState<FoodSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [quantity, setQuantity] = useState('100 g');
  const [sets, setSets] = useState('3');
  const [reps, setReps] = useState('8–12');
  const [rest, setRest] = useState('90 sec');
  const [mealName, setMealName] = useState('BREAKFAST');
  useEffect(() => { setActiveDay(0); setQuery(''); setFoodResults([]); }, [type]);

  const exerciseResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((x) => !q || `${x.name_en} ${x.name_ar} ${x.muscle_group} ${x.equipment}`.toLowerCase().includes(q)).slice(0, 18);
  }, [query]);
  const localFoodResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return localFoods.slice(0, 12);
    return localFoods.filter((x) => `${x.name} ${x.brand || ''}`.toLowerCase().includes(q)).slice(0, 12);
  }, [query]);

  const update = (next: any[]) => saveJson(onChange, next);
  const searchOnline = async () => {
    if (query.trim().length < 2) { setSearchError(ar ? 'اكتب حرفين على الأقل.' : 'Enter at least two characters.'); return; }
    setSearching(true); setSearchError('');
    try { setFoodResults(await searchOpenFoodFacts(query)); }
    catch (error: any) { setSearchError(error?.message || (ar ? 'تعذر البحث أونلاين.' : 'Online search failed.')); }
    finally { setSearching(false); }
  };
  const addExercise = (exercise: any) => {
    const next = [...items]; const day = next[activeDay] || { day: `DAY ${String(activeDay + 1).padStart(2,'0')}`, exercises: [] };
    day.exercises = [...(day.exercises || []), { name: exercise.name_en || exercise.name_ar, name_ar: exercise.name_ar, sets, reps, rest, muscle_group: exercise.muscle_group }];
    next[activeDay] = day; update(next); setQuery('');
  };
  const addFood = (food: Food | FoodSearchResult) => {
    const next = [...items]; const meal = next[activeDay] || { meal: mealName, name: '', note: '', foods: [] };
    const base = 'protein' in food
      ? { id: food.id, name: food.name, calories: food.calories, protein_g: food.protein, carbs_g: food.carbs, fat_g: food.fat, brand: food.brand }
      : food;
    const gramMatch = quantity.trim().match(/^(\d+(?:\.\d+)?)\s*(?:g|gm|grams?)$/i);
    const grams = gramMatch ? Number(gramMatch[1]) : null;
    const factor = grams && Number.isFinite(grams) ? grams / 100 : 1;
    const scale = (value: number | null) => value === null ? null : Math.round(value * factor * 10) / 10;
    const row: Food = { id: base.id, name: base.name, quantity, calories: scale(base.calories), protein_g: scale(base.protein_g), carbs_g: scale(base.carbs_g), fat_g: scale(base.fat_g), brand: base.brand, nutrition_basis: grams ? `for ${grams} g` : 'per 100 g estimate' };
    meal.foods = [...(meal.foods || []), row];
    meal.meal = meal.meal || mealName;
    meal.name = meal.foods.map((x: Food) => x.name).join(' + ');
    meal.note = meal.foods.map((x: Food) => `${x.name}: ${x.quantity}`).join(' · ');
    next[activeDay] = meal; update(next); setFoodResults([]); setQuery('');
  };
  const removeSelected = (index: number) => {
    const next = [...items];
    if (type === 'workout') next[activeDay].exercises = (next[activeDay].exercises || []).filter((_: any, i: number) => i !== index);
    else { next[activeDay].foods = (next[activeDay].foods || []).filter((_: any, i: number) => i !== index); next[activeDay].name = next[activeDay].foods.map((x: Food) => x.name).join(' + '); }
    update(next);
  };
  const addSection = () => {
    const next = [...items];
    next.push(type === 'workout' ? { day: `DAY ${String(next.length + 1).padStart(2,'0')}`, exercises: [] } : { meal: `MEAL ${String(next.length + 1).padStart(2,'0')}`, name: '', note: '', foods: [] });
    update(next); setActiveDay(next.length - 1); setQuery('');
  };

  const active = items[activeDay] || items[0];
  return <View style={s.wrap}>
    <Text style={s.title}>{ar ? (type === 'workout' ? 'اختيار التمارين' : 'اختيار الأكلات') : (type === 'workout' ? 'Exercise library' : 'Food catalogue')}</Text>
    <Text style={s.note}>{ar ? 'اختار من المكتبة واضف العناصر للخطة. تقدر تعدل التفاصيل قبل الحفظ.' : 'Search the catalogue and add items to the plan. Edit the details before assigning.'}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
      {items.map((item, i) => <Pressable key={`${i}-${item.day || item.meal}`} onPress={() => setActiveDay(i)} style={[s.tab, activeDay === i && s.tabOn]}><Text style={s.tabText}>{type === 'workout' ? item.day : item.meal || `MEAL ${i+1}`}</Text></Pressable>)}
      <Pressable onPress={addSection} style={s.addTab}><Text style={s.addText}>+ {ar ? (type === 'workout' ? 'يوم' : 'وجبة') : (type === 'workout' ? 'DAY' : 'MEAL')}</Text></Pressable>
    </ScrollView>
    {type === 'workout' ? <>
      <View style={s.row}><Field value={sets} onChangeText={setSets} label={ar?'مجموعات':'Sets'} /><Field value={reps} onChangeText={setReps} label={ar?'تكرارات':'Reps'} /><Field value={rest} onChangeText={setRest} label={ar?'راحة':'Rest'} /></View>
      <TextInput value={query} onChangeText={setQuery} placeholder={ar ? 'ابحث باسم التمرين أو العضلة أو الجهاز...' : 'Search exercise, muscle or equipment...'} placeholderTextColor={C.muted} style={s.input}/>
      <ScrollView style={s.results} nestedScrollEnabled keyboardShouldPersistTaps="handled">
        {exerciseResults.map((exercise: any) => <Pressable key={exercise.id} onPress={() => addExercise(exercise)} style={s.result}><View style={{flex:1}}><Text style={s.resultTitle}>{ar ? exercise.name_ar : exercise.name_en}</Text><Text style={s.note}>{exercise.muscle_group} · {exercise.equipment || 'Bodyweight'} · {exercise.difficulty}</Text></View><Text style={s.addText}>+</Text></Pressable>)}
      </ScrollView>
      {(active.exercises || []).map((exercise: any, i: number) => <View key={`${exercise.name}-${i}`} style={s.selected}><View style={{flex:1}}><Text style={s.resultTitle}>{exercise.name}</Text><Text style={s.note}>{exercise.sets} sets · {exercise.reps} reps · {exercise.rest}</Text></View><Pressable onPress={() => removeSelected(i)}><Text style={s.remove}>×</Text></Pressable></View>)}
    </> : <>
      <TextInput value={active.meal || mealName} onChangeText={(value) => { setMealName(value); const next=[...items]; if (next[activeDay]) { next[activeDay].meal=value; update(next); } }} placeholder={ar?'اسم الوجبة':'Meal label'} placeholderTextColor={C.muted} style={s.input}/>
      <TextInput value={query} onChangeText={setQuery} placeholder={ar ? 'ابحث عن أكلة أو منتج...' : 'Search food or packaged product...'} placeholderTextColor={C.muted} style={s.input}/>
      <TextInput value={quantity} onChangeText={setQuantity} placeholder="100 g" placeholderTextColor={C.muted} style={s.input}/>
      <View style={s.row}><Pressable onPress={searchOnline} disabled={searching} style={s.button}><Text style={s.buttonText}>{searching ? '…' : (ar ? 'بحث أونلاين' : 'SEARCH ONLINE')}</Text></Pressable><Text style={[s.note,{flex:1}]}>{ar?'القيم لكل 100 جم تقديرية. راجع ملصق المنتج.':'Nutrition values are estimates per 100 g; check the product label.'}</Text></View>
      {searchError ? <Text style={s.note}>{searchError}</Text> : null}
      <ScrollView style={s.results} nestedScrollEnabled keyboardShouldPersistTaps="handled">
        {localFoodResults.map(food => <Pressable key={food.id} onPress={() => addFood(food)} style={s.result}><View style={{flex:1}}><Text style={s.resultTitle}>{ar ? food.brand : food.name}</Text><Text style={s.note}>{food.calories} kcal · P {food.protein_g}g · C {food.carbs_g}g · F {food.fat_g}g</Text></View><Text style={s.addText}>+</Text></Pressable>)}
        {foodResults.map(food => <Pressable key={food.id} onPress={() => addFood(food)} style={s.result}><View style={{flex:1}}><Text style={s.resultTitle}>{food.name}</Text><Text style={s.note}>{food.brand} · {food.calories ?? '—'} kcal · P {food.protein ?? '—'}g / 100g</Text></View><Text style={s.addText}>+</Text></Pressable>)}
      </ScrollView>
      {(active.foods || []).map((food: Food, i: number) => <View key={`${food.id}-${i}`} style={s.selected}><View style={{flex:1}}><Text style={s.resultTitle}>{food.name}</Text><Text style={s.note}>{food.quantity} · {food.calories ?? '—'} kcal · P {food.protein_g ?? '—'}g · {food.nutrition_basis || 'per 100 g estimate'}</Text></View><Pressable onPress={() => removeSelected(i)}><Text style={s.remove}>×</Text></Pressable></View>)}
    </>}
  </View>;
}

function Field({label,value,onChangeText}:any) { return <View style={{flex:1,gap:4}}><Text style={s.note}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholderTextColor={C.muted} style={s.input}/></View>; }
const s = StyleSheet.create({wrap:{gap:10},title:{color:C.text,fontSize:14,fontWeight:'900'},note:{color:C.muted,fontSize:10,lineHeight:15},tabs:{gap:7,paddingVertical:4},tab:{paddingHorizontal:11,paddingVertical:9,borderRadius:10,borderWidth:1,borderColor:C.border},tabOn:{borderColor:C.green,backgroundColor:'rgba(165,243,107,0.09)'},tabText:{color:C.silver,fontSize:10,fontWeight:'800'},addTab:{paddingHorizontal:10,paddingVertical:9,borderRadius:10,borderWidth:1,borderColor:C.green,borderStyle:'dashed'},addText:{color:C.green,fontSize:12,fontWeight:'900'},row:{flexDirection:'row',gap:8,alignItems:'center'},input:{minHeight:42,borderWidth:1,borderColor:C.border,borderRadius:10,paddingHorizontal:10,color:C.text,backgroundColor:'#0B100D',fontSize:11,flex:1},results:{maxHeight:220,borderWidth:1,borderColor:C.border,borderRadius:11},result:{flexDirection:'row',alignItems:'center',padding:10,borderBottomWidth:1,borderBottomColor:C.border,gap:8},resultTitle:{color:C.text,fontSize:11,fontWeight:'800'},selected:{flexDirection:'row',alignItems:'center',padding:10,borderRadius:10,borderWidth:1,borderColor:'rgba(165,243,107,0.25)',backgroundColor:'rgba(165,243,107,0.04)'},remove:{color:'#F58C8C',fontSize:22,fontWeight:'900',paddingHorizontal:7},button:{backgroundColor:C.green,paddingHorizontal:12,paddingVertical:11,borderRadius:10},buttonText:{color:'#10170C',fontSize:9,fontWeight:'900'}});
