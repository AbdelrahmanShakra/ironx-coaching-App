import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import type { SupabaseClient } from '@supabase/supabase-js';
import { C } from '../theme';
import { searchOpenFoodFacts, type FoodSearchResult } from '../lib/foodSearch';

type Props = { supabase: SupabaseClient | null; userId: string | null; lang: 'ar' | 'en'; demoMode?: boolean; role?: string };
const ar = (lang: 'ar' | 'en') => lang === 'ar';
const msg = (lang: 'ar' | 'en', en: string, arabic: string) => ar(lang) ? arabic : en;

function Field({ label, value, onChangeText, placeholder, keyboardType = 'default', multiline = false }: any) {
  return <View style={st.field}><Text style={st.label}>{label}</Text><TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={C.muted} keyboardType={keyboardType} multiline={multiline} style={[st.input, multiline && { minHeight: 76, textAlignVertical: 'top' }]} /></View>;
}
function Button({ title, onPress, disabled = false, secondary = false }: any) {
  return <Pressable onPress={onPress} disabled={disabled} style={[st.button, secondary && st.secondary, disabled && { opacity: 0.45 }]}><Text style={[st.buttonText, secondary && { color: C.text }]}>{title}</Text></Pressable>;
}
function Header({ lang, title, subtitle }: any) {
  return <View style={{ gap: 5, marginBottom: 8 }}><Text style={st.kicker}>IRONX / MEMBER TOOLS</Text><Text style={st.title}>{title}</Text><Text style={st.subtitle}>{subtitle}</Text></View>;
}

export function FoodLogScreen({ supabase, userId, lang, demoMode }: Props) {
  const [rows, setRows] = useState<any[]>([]); const [food, setFood] = useState(''); const [quantity, setQuantity] = useState('');
  const [meal, setMeal] = useState('breakfast'); const [calories, setCalories] = useState(''); const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState(''); const [fat, setFat] = useState(''); const [loading, setLoading] = useState(false);
  const [foodQuery,setFoodQuery]=useState(''); const [foodResults,setFoodResults]=useState<FoodSearchResult[]>([]);
  const [searching,setSearching]=useState(false); const [searchError,setSearchError]=useState('');
  const runFoodSearch=async()=>{
    if(foodQuery.trim().length<2){setSearchError(msg(lang,'Enter at least 2 characters.','اكتب حرفين على الأقل.'));return;}
    setSearching(true);setSearchError('');
    try{setFoodResults(await searchOpenFoodFacts(foodQuery));}
    catch(e:any){setSearchError(e?.message||msg(lang,'Food search failed. Check your connection.','البحث فشل. راجع اتصال الإنترنت.'));setFoodResults([]);}
    finally{setSearching(false);}
  };
  const chooseFood=(item:FoodSearchResult)=>{
    setFood(item.name);setQuantity('100 g');
    setCalories(item.calories===null?'':String(item.calories));
    setProtein(item.protein===null?'':String(item.protein));
    setCarbs(item.carbs===null?'':String(item.carbs));
    setFat(item.fat===null?'':String(item.fat));
    setFoodResults([]);setFoodQuery('');
  };
  const load = useCallback(async () => { if (!supabase || !userId || demoMode) return; const { data, error } = await supabase.from('ironx_food_logs').select('*').eq('user_id', userId).order('logged_at', { ascending: false }).limit(40); if (error) throw error; setRows(data || []); }, [supabase, userId, demoMode]);
  useEffect(() => { load().catch(e => Alert.alert('IRONX', e.message)); }, [load]);
  const save = async () => { if (!supabase || !userId || demoMode) return Alert.alert('Preview mode', 'Connect a Supabase account to save food logs.'); if (!food.trim()) return Alert.alert('Missing food', 'Enter a food name first.');
    const nums = [calories, protein, carbs, fat].map(v => v.trim() ? Number(v) : null); if (nums.some(v => v !== null && (!Number.isFinite(v) || v < 0))) return Alert.alert('Invalid values', 'Nutrition values must be non-negative numbers.');
    setLoading(true); try { const { error } = await supabase.from('ironx_food_logs').insert({ user_id: userId, meal_type: meal, food_name: food.trim().slice(0,160), quantity: quantity.trim().slice(0,80), calories: nums[0], protein_g: nums[1], carbs_g: nums[2], fat_g: nums[3] }); if (error) throw error; setFood(''); setQuantity(''); setCalories(''); setProtein(''); setCarbs(''); setFat(''); await load(); } catch (e:any) { Alert.alert('Save failed', e.message); } finally { setLoading(false); }
  };
  const todayKey = new Date().toLocaleDateString();
  const todayRows = rows.filter(r => new Date(r.logged_at).toLocaleDateString() === todayKey);
  const total = todayRows.reduce((a,r) => a + (Number(r.calories)||0), 0);
  return <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled"><Header lang={lang} title={msg(lang,'Food log','سجل الأكل')} subtitle={msg(lang,'Record meals and review your daily intake.','سجّل وجباتك وراجع مدخلاتك اليومية.')} />
    <View style={st.card}><Text style={st.cardTitle}>{msg(lang,'Food search','البحث عن الأكل')}</Text><Text style={st.note}>{msg(lang,'Search the Open Food Facts catalogue. Nutrition values are estimates per 100 g and may be incomplete; check the package label.','ابحث في قاعدة Open Food Facts. القيم تقديرية لكل 100 جم وممكن تكون ناقصة؛ راجع ملصق المنتج.')}</Text><View style={{flexDirection:'row',gap:8,alignItems:'center'}}><View style={{flex:1}}><Field label={msg(lang,'Search food or product','اسم الأكل أو المنتج')} value={foodQuery} onChangeText={setFoodQuery} placeholder={msg(lang,'e.g. oats, yogurt, rice','مثال: شوفان، زبادي، أرز')}/></View><Pressable onPress={runFoodSearch} disabled={searching} style={[st.button,{alignSelf:'flex-end',opacity:searching?0.5:1}]}><Text style={st.buttonText}>{searching?'…':msg(lang,'SEARCH','بحث')}</Text></Pressable></View>{searchError?<Text style={st.note}>{searchError}</Text>:null}{foodResults.map(item=><Pressable key={item.id} onPress={()=>chooseFood(item)} style={st.item}><Text style={st.itemTitle}>{item.name}</Text><Text style={st.itemMeta}>{[item.brand,item.quantity].filter(Boolean).join(' · ')}</Text><Text style={st.itemMeta}>{item.calories??'—'} kcal · P {item.protein??'—'}g · C {item.carbs??'—'}g · F {item.fat??'—'}g / 100g</Text><Text style={[st.itemMeta,{color:C.green}]}>{msg(lang,'TAP TO ADD TO MEAL','اضغط لإضافته للوجبة')}</Text></Pressable>)}</View>
    <View style={st.card}><Text style={st.cardTitle}>{msg(lang,'Add a meal','إضافة وجبة')}</Text><View style={st.chips}>{['breakfast','lunch','dinner','snack'].map(v=><Pressable key={v} onPress={()=>setMeal(v)} style={[st.chip,meal===v&&st.chipOn]}><Text style={st.chipText}>{msg(lang,v,({breakfast:'فطار',lunch:'غدا',dinner:'عشا',snack:'سناك'} as any)[v])}</Text></Pressable>)}</View>
      <Field label={msg(lang,'Food','الأكل')} value={food} onChangeText={setFood} placeholder={msg(lang,'e.g. rice and chicken','مثال: رز وفراخ')} /><Field label={msg(lang,'Quantity / serving','الكمية')} value={quantity} onChangeText={setQuantity} placeholder="e.g. 1 plate" />
      <View style={st.grid}><View style={st.half}><Field label="Calories (kcal)" value={calories} onChangeText={setCalories} keyboardType="numeric" /></View><View style={st.half}><Field label="Protein (g)" value={protein} onChangeText={setProtein} keyboardType="decimal-pad" /></View><View style={st.half}><Field label="Carbs (g)" value={carbs} onChangeText={setCarbs} keyboardType="decimal-pad" /></View><View style={st.half}><Field label="Fat (g)" value={fat} onChangeText={setFat} keyboardType="decimal-pad" /></View></View>
      <Button title={loading ? '…' : msg(lang,'SAVE MEAL','حفظ الوجبة')} onPress={save} disabled={loading}/></View>
    <View style={st.rowBetween}><Text style={st.cardTitle}>{msg(lang,'Recent entries','آخر الوجبات')}</Text><Text style={st.metric}>{total} kcal</Text></View>
    {rows.map(r=><View key={r.id} style={st.item}><Text style={st.itemTitle}>{r.food_name}</Text><Text style={st.itemMeta}>{r.meal_type} · {r.quantity || '—'} · {r.calories ?? '—'} kcal · P {r.protein_g ?? '—'}g</Text></View>)}
    {!rows.length&&<Text style={st.subtitle}>{msg(lang,'No meals logged yet.','لسه مفيش وجبات متسجلة.')}</Text>}
  </ScrollView>;
}

export function WaterTracker({supabase,userId,lang,demoMode,targetLiters}:Props & {targetLiters?:number|null}) {
  const [rows,setRows]=useState<any[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const dayRange=useCallback(()=>{
    const start=new Date(); start.setHours(0,0,0,0);
    const end=new Date(start); end.setDate(end.getDate()+1);
    return {start:start.toISOString(),end:end.toISOString()};
  },[]);
  const load=useCallback(async()=>{
    if(!supabase||!userId||demoMode){setRows([]);return;}
    const range=dayRange();
    const {data,error:loadError}=await supabase.from('ironx_water_logs')
      .select('id,amount_ml,logged_at')
      .eq('user_id',userId)
      .gte('logged_at',range.start)
      .lt('logged_at',range.end)
      .order('logged_at',{ascending:false});
    if(loadError)throw loadError;
    setRows(data||[]);
    setError('');
  },[supabase,userId,demoMode,dayRange]);
  useEffect(()=>{load().catch(e=>setError(e.message||'Could not load water log.'));},[load]);
  const add=async()=>{
    if(!supabase||!userId||demoMode)return Alert.alert('Preview mode','Sign in to save water logs.');
    setBusy(true);
    try{
      const {error:insertError}=await supabase.from('ironx_water_logs').insert({user_id:userId,amount_ml:250});
      if(insertError)throw insertError;
      await load();
    }catch(e:any){Alert.alert('Water log',e.message||'Could not save this entry.');}
    finally{setBusy(false);}
  };
  const total=rows.reduce((sum,row)=>sum+(Number(row.amount_ml)||0),0);
  const target=Number(targetLiters);
  return <View style={st.card}>
    <Text style={st.cardTitle}>{msg(lang,'Water today','المياه النهارده')}</Text>
    <View style={st.rowBetween}>
      <Text style={st.metric}>{(total/1000).toFixed(2)} L</Text>
      {Number.isFinite(target)&&target>0?<Text style={st.itemMeta}>{msg(lang,'Coach target','هدف الكوتش')}: {target} L</Text>:null}
    </View>
    <Button title={busy?'…':msg(lang,'+ LOG 250 ML','+ تسجيل 250 مل')} onPress={add} disabled={busy}/>
    {error?<Text style={st.note}>{error}</Text>:null}
    <Text style={st.note}>{msg(lang,'Log what you actually drink. Follow your coach’s guidance; this tracker does not set a personal target.','سجّل الكمية اللي شربتها فعلًا، واتبع توجيه الكوتش. التطبيق مش بيحدد هدف مياه شخصي من نفسه.')}</Text>
  </View>;
}

const getWeekStartDate = () => {
  const now = new Date();
  const mondayOffset = (now.getDay() + 6) % 7;
  now.setDate(now.getDate() - mondayOffset);
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export function ProgressPhotosScreen({ supabase, userId, lang, demoMode }: Props) {
  const [photos,setPhotos]=useState<any[]>([]); const [note,setNote]=useState(''); const [busy,setBusy]=useState(false);
  const load=useCallback(async()=>{
    if(!supabase||!userId||demoMode){setPhotos([]);return;}
    const {data,error}=await supabase.from('progress_photos').select('id,user_id,storage_path,week_start,note,created_at').eq('user_id',userId).order('created_at',{ascending:false}).limit(30);
    if(error)throw error;
    const signed=await Promise.all((data||[]).map(async p=>{
      const {data:s,error:signedError}=await supabase.storage.from('progress-photos').createSignedUrl(p.storage_path,300);
      return {...p,preview:signedError?null:s?.signedUrl||null};
    }));
    setPhotos(signed);
  },[supabase,userId,demoMode]);
  useEffect(()=>{load().catch(e=>Alert.alert('Photos',e.message));},[load]);
  const upload=async()=>{
    if(!supabase||!userId||demoMode)return Alert.alert('Preview mode','Connect a Supabase account to upload privately.');
    const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,quality:0.78,exif:false});
    if(result.canceled||!result.assets[0])return;
    const asset=result.assets[0];
    const allowedTypes=['image/jpeg','image/png','image/webp'];
    if(asset.mimeType&&!allowedTypes.includes(asset.mimeType))return Alert.alert('Unsupported image','Choose a JPEG, PNG or WebP image.');
    if(asset.fileSize&&asset.fileSize>8*1024*1024)return Alert.alert('Image too large','Choose an image smaller than 8 MB.');
    const mimeType=asset.mimeType||'image/jpeg';
    const ext=mimeType.split('/')[1]?.replace('jpeg','jpg')||'jpg';
    const storagePath=`${userId}/${Date.now()}.${ext}`;
    setBusy(true);
    try {
      const response=await fetch(asset.uri);
      const blob=await response.blob();
      const {error:upErr}=await supabase.storage.from('progress-photos').upload(storagePath,blob,{contentType:mimeType,upsert:false});
      if(upErr)throw upErr;
      const {error}=await supabase.from('progress_photos').insert({user_id:userId,storage_path:storagePath,week_start:getWeekStartDate(),note:note.trim().slice(0,300)||null});
      if(error){await supabase.storage.from('progress-photos').remove([storagePath]);throw error;}
      setNote('');
      await load();
    } catch(e:any){Alert.alert('Upload failed',e.message);}
    finally{setBusy(false);}
  };
  const remove=async(p:any)=>{
    if(!supabase||!userId)return;
    Alert.alert(msg(lang,'Delete photo?','حذف الصورة؟'),msg(lang,'This cannot be undone.','الحذف نهائي.'),[
      {text:msg(lang,'Cancel','إلغاء'),style:'cancel'},
      {text:msg(lang,'Delete','حذف'),style:'destructive',onPress:async()=>{
        const {error}=await supabase.from('progress_photos').delete().eq('id',p.id).eq('user_id',userId);
        if(error)return Alert.alert('Delete failed',error.message);
        const {error:storageError}=await supabase.storage.from('progress-photos').remove([p.storage_path]);
        if(storageError)return Alert.alert('Photo record deleted','The file could not be removed from private storage. Contact support.');
        await load();
      }}
    ]);
  };
  return <ScrollView contentContainerStyle={st.page}>
    <Header lang={lang} title={msg(lang,'Progress photos','صور التقدم')} subtitle={msg(lang,'Private photos visible only to your account.','صورك خاصة ومش ظاهرة غير لحسابك.')} />
    <View style={st.card}>
      <Field label={msg(lang,'Note (optional)','ملاحظة (اختياري)')} value={note} onChangeText={setNote} placeholder={msg(lang,'Date or progress note','التاريخ أو ملاحظة')} />
      <Button title={busy?'…':msg(lang,'CHOOSE & UPLOAD PHOTO','اختيار ورفع صورة')} onPress={upload} disabled={busy}/>
      <Text style={st.note}>{msg(lang,'Private uploads · Up to 8 MB · Temporary secure preview links.','الصور خاصة · بحد أقصى 8 ميجا · روابط عرض آمنة ومؤقتة.')}</Text>
    </View>
    {photos.map(p=><View key={p.id} style={st.card}>
      {p.preview?<Image source={{uri:p.preview}} style={st.photo}/>:<Text style={st.note}>{msg(lang,'Preview unavailable. Refresh to try again.','الصورة مش متاحة حاليًا. حدّث الشاشة وحاول تاني.')}</Text>}
      <Text style={st.itemTitle}>{p.created_at?new Date(p.created_at).toLocaleDateString():p.week_start}</Text>
      {p.note?<Text style={st.itemMeta}>{p.note}</Text>:null}
      <Button secondary title={msg(lang,'DELETE','حذف')} onPress={()=>remove(p)}/>
    </View>)}
    {!photos.length&&!demoMode?<Text style={st.subtitle}>{msg(lang,'No progress photos yet.','لسه مفيش صور تقدم مرفوعة.')}</Text>:null}
  </ScrollView>;
}

export function PaymentsScreen({supabase,userId,lang,demoMode,role}:Props){
 const [rows,setRows]=useState<any[]>([]);
 const [packageCode,setPackageCode]=useState<'A7A'|'3ANTEL ALMA7ALA'|'GORILLA'>('A7A');
 const [method,setMethod]=useState('instapay');
 const [reference,setReference]=useState('');
 const [voucherCode,setVoucherCode]=useState('');
 const [busy,setBusy]=useState(false);
 const admin=role==='admin';
 const packages=[
  {code:'A7A' as const,price:250},
  {code:'3ANTEL ALMA7ALA' as const,price:500},
  {code:'GORILLA' as const,price:800},
 ];
 const selectedPackage=packages.find(p=>p.code===packageCode)!;
 const load=useCallback(async()=>{
  if(!supabase||!userId||demoMode)return;
  const {data,error}=await supabase.from('ironx_payment_records').select('*').order('created_at',{ascending:false}).limit(100);
  if(error)throw error;
  setRows(data||[]);
 },[supabase,userId,demoMode]);
 useEffect(()=>{load().catch(e=>Alert.alert('Payments',e.message));},[load]);
 const submit=async()=>{
  if(!supabase||!userId||demoMode)return Alert.alert('Preview mode','Connect Supabase to submit a payment.');
  setBusy(true);
  try{
   const {data,error}=await supabase.rpc('ironx_submit_payment',{
    p_package_code:packageCode,
    p_payment_method:method,
    p_reference_note:reference.trim().slice(0,160),
    p_voucher_code:voucherCode.trim()||null
   });
   let submittedAmount=selectedPackage.price;
      if(error?.code==='PGRST202'&&!voucherCode.trim()){
        const {error:legacyError}=await supabase.from('ironx_payment_records').insert({
          user_id:userId,
          package_code:packageCode,
          amount_egp:selectedPackage.price,
          payment_method:method,
          reference_note:reference.trim().slice(0,160),
          status:'pending'
        });
        if(legacyError)throw legacyError;
      }else if(error){
        throw error;
      }else{
        if(!data?.ok)throw new Error('Payment could not be submitted.');
        submittedAmount=Number(data.amount_egp);
        if(!Number.isFinite(submittedAmount)||submittedAmount<0)
          throw new Error('Invalid payment amount returned by server.');
      }
      setReference('');setVoucherCode('');
   await load();
   Alert.alert(msg(lang,'Submitted','تم الإرسال'),msg(lang,`Payment request submitted: ${submittedAmount.toFixed(2)} EGP. Awaiting administrator review.`,`تم إرسال طلب الدفع بقيمة ${submittedAmount.toFixed(2)} جنيه، وفي انتظار مراجعة الإدارة.`));
  }catch(e:any){Alert.alert('Payment submission failed',e.message);}
  finally{setBusy(false);}
 };
 const verify=async(id:string,status:'verified'|'rejected')=>{
  if(!supabase||!admin)return;
  const {error}=await supabase.from('ironx_payment_records').update({status,verified_by:userId,verified_at:new Date().toISOString()}).eq('id',id);
  if(error)return Alert.alert('Update failed',error.message);
  await load();
 };
 return <ScrollView contentContainerStyle={st.page}>
  <Header lang={lang} title={msg(lang,'Payments','المدفوعات')} subtitle={msg(lang,'Choose a quarterly package, submit the payment reference and track verification.','اختار باقة ربع سنوية وسجّل بيانات الدفع وتابع المراجعة.')} />
  {!admin&&<View style={st.card}>
   <Text style={st.cardTitle}>{msg(lang,'Choose package','اختار الباقة')}</Text>
   <View style={st.chips}>{packages.map(p=><Pressable key={p.code} onPress={()=>setPackageCode(p.code)} style={[st.chip,packageCode===p.code&&st.chipOn]}><Text style={st.chipText}>{p.code} · {p.price} EGP</Text></Pressable>)}</View>
   <Text style={st.metric}>{selectedPackage.price} EGP / 90 days</Text>
   <Text style={st.cardTitle}>{msg(lang,'Payment method','طريقة الدفع')}</Text>
   <View style={st.chips}>{['instapay','wallet','cash','other'].map(v=><Pressable key={v} onPress={()=>setMethod(v)} style={[st.chip,method===v&&st.chipOn]}><Text style={st.chipText}>{v.toUpperCase()}</Text></Pressable>)}</View>
   <Field label={msg(lang,'Referral voucher (optional)','كود خصم (اختياري)')} value={voucherCode} onChangeText={setVoucherCode} placeholder="IXV-XXXXXXXXXXXXXXXX" autoCapitalize="characters"/>
   <Field label={msg(lang,'Reference / note','رقم مرجعي أو ملاحظة')} value={reference} onChangeText={setReference} placeholder="Optional"/>
   <Button title={busy?'…':msg(lang,'SUBMIT FOR REVIEW','إرسال للمراجعة')} onPress={submit} disabled={busy}/>
  </View>}
  <Text style={st.cardTitle}>{msg(lang,admin?'All payment submissions':'Your payment history',admin?'كل طلبات الدفع':'سجل مدفوعاتك')}</Text>
  {rows.map(r=><View key={r.id} style={st.item}>
   <View style={st.rowBetween}><Text style={st.itemTitle}>{Number(r.amount_egp).toFixed(2)} EGP</Text><Text style={[st.status,{color:r.status==='verified'?C.green:r.status==='rejected'?C.red:C.silver}]}>{r.status.toUpperCase()}</Text></View>
   <Text style={st.itemMeta}>{r.package_code||'Legacy payment'} · {r.payment_method} · {new Date(r.created_at).toLocaleDateString()} {r.reference_note?`· ${r.reference_note}`:''}</Text>
   {admin&&r.status==='pending'&&<View style={st.chips}><Button title="VERIFY" onPress={()=>verify(r.id,'verified')}/><Button secondary title="REJECT" onPress={()=>verify(r.id,'rejected')}/></View>}
  </View>)}
 </ScrollView>;
}

export function AdminToolsScreen({supabase,userId,lang,demoMode,role}:Props){
 const [plan,setPlan]=useState('A7A');const [codes,setCodes]=useState<{code:string;expires_at:string}[]>([]);const [busy,setBusy]=useState(false);const [counts,setCounts]=useState({members:0,pending:0});
 const refresh=useCallback(async()=>{if(!supabase||role!=='admin'||demoMode)return;const [m,p]=await Promise.all([supabase.from('profiles').select('id',{count:'exact',head:true}),supabase.from('ironx_payment_records').select('id',{count:'exact',head:true}).eq('status','pending')]);if(m.error||p.error)throw m.error||p.error;setCounts({members:m.count||0,pending:p.count||0});},[supabase,role,demoMode]);useEffect(()=>{refresh().catch(e=>Alert.alert('Admin',e.message));},[refresh]);
 const rotate=async()=>{if(!supabase||!userId||role!=='admin'||demoMode)return Alert.alert('Unavailable','Admin access and a live Supabase connection are required.');setBusy(true);try{const {data,error}=await supabase.rpc('ironx_rotate_activation_codes',{input_plan_code:plan,input_count:20});if(error)throw error;setCodes(data||[]);Alert.alert('Codes generated','These codes are shown once. Copy or share them now; they expire in five minutes.');}catch(e:any){Alert.alert('Code generation failed',e.message);}finally{setBusy(false);}};
 if(role!=='admin')return <View style={st.page}><Header lang={lang} title="Admin" subtitle="Administrator role required."/><Text style={st.note}>This screen is not available to member or coach accounts.</Text></View>;
 return <ScrollView contentContainerStyle={st.page}><Header lang={lang} title="Admin control" subtitle="Restricted operational tools. Role assignment must remain a trusted SQL/service workflow."/><View style={st.grid}><View style={[st.metricBox,st.half]}><Text style={st.metric}>{counts.members}</Text><Text style={st.itemMeta}>PROFILES</Text></View><View style={[st.metricBox,st.half]}><Text style={st.metric}>{counts.pending}</Text><Text style={st.itemMeta}>PENDING PAYMENTS</Text></View></View><View style={st.card}><Text style={st.cardTitle}>Activation code rotation</Text><Text style={st.note}>20 one-time codes · 5-minute expiry · hashes stored in database</Text><View style={st.chips}>{['A7A','3ANTEL ALMA7ALA','GORILLA'].map(v=><Pressable key={v} onPress={()=>setPlan(v)} style={[st.chip,plan===v&&st.chipOn]}><Text style={st.chipText}>{v}</Text></Pressable>)}</View><Button title={busy?'GENERATING…':'GENERATE 20 CODES'} onPress={rotate} disabled={busy}/></View>{codes.map((c,i)=><View key={`${c.code}-${i}`} style={st.item}><Text style={st.itemTitle}>{c.code}</Text><Text style={st.itemMeta}>Expires {new Date(c.expires_at).toLocaleTimeString()}</Text></View>)}<Text style={st.note}>Never send service-role keys to the mobile app. Do not grant admin roles through client-side UI.</Text></ScrollView>;
}

const st=StyleSheet.create({page:{padding:18,paddingBottom:40,gap:13},kicker:{color:C.green,fontSize:9,fontWeight:'900',letterSpacing:1.8},title:{color:C.text,fontSize:25,fontWeight:'900'},subtitle:{color:C.silver,fontSize:12,lineHeight:18},card:{backgroundColor:C.panel,borderColor:C.border,borderWidth:1,borderRadius:17,padding:14,gap:11},cardTitle:{color:C.text,fontSize:15,fontWeight:'900'},field:{gap:6,flex:1},label:{color:C.silver,fontSize:10,fontWeight:'800'},input:{minHeight:44,borderWidth:1,borderColor:C.border,borderRadius:11,paddingHorizontal:11,color:C.text,fontSize:12,backgroundColor:'#0B100D'},grid:{flexDirection:'row',flexWrap:'wrap',gap:9},half:{width:'48%'},chips:{flexDirection:'row',flexWrap:'wrap',gap:7},chip:{paddingVertical:8,paddingHorizontal:10,borderRadius:20,borderWidth:1,borderColor:C.border},chipOn:{borderColor:C.green,backgroundColor:'rgba(165,243,107,0.10)'},chipText:{color:C.silver,fontSize:9,fontWeight:'800'},button:{backgroundColor:C.green,paddingHorizontal:13,paddingVertical:13,borderRadius:11,alignItems:'center',justifyContent:'center'},secondary:{backgroundColor:'transparent',borderWidth:1,borderColor:C.border},buttonText:{color:'#10170C',fontWeight:'900',fontSize:10,letterSpacing:0.6},rowBetween:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},item:{backgroundColor:C.panel,borderColor:C.border,borderWidth:1,borderRadius:13,padding:12,gap:5},itemTitle:{color:C.text,fontSize:13,fontWeight:'900'},itemMeta:{color:C.muted,fontSize:10},metric:{color:C.green,fontSize:22,fontWeight:'900'},metricBox:{backgroundColor:C.panel,borderColor:C.border,borderWidth:1,borderRadius:13,padding:13},status:{fontSize:9,fontWeight:'900'},photo:{width:'100%',height:220,borderRadius:12,backgroundColor:'#080B09'},note:{color:C.muted,fontSize:10,lineHeight:15}});
