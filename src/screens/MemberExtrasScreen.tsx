import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { C } from '../theme';
import type { SupabaseClient } from '@supabase/supabase-js';

type Props = { lang: 'ar' | 'en'; userId: string | null; supabase: SupabaseClient | null; demoMode?: boolean };
type Task = { id: string; text: string; done: boolean };
const quotes = [
  { en: 'Consistency beats intensity when intensity cannot be sustained.', ar: 'الاستمرارية تكسب الاندفاع لما الاندفاع ميبقاش مستدام.' },
  { en: 'Build the habit. The results will follow.', ar: 'ابنِ العادة، والنتائج هتيجي بعدها.' },
  { en: 'A good session is one you can recover from and repeat.', ar: 'التمرين الكويس هو اللي تقدر تتعافى منه وتكرره.' },
  { en: 'Progress is measured across weeks, not one workout.', ar: 'التقدم بيتقاس على مدار أسابيع، مش تمرينة واحدة.' },
  { en: 'Train with purpose. Rest without guilt.', ar: 'اتمرن بهدف، واستريح من غير تأنيب ضمير.' },
];
const funny = [
  { en: 'Your gym bag has seen more consistency than your alarm clock.', ar: 'شنطة الجيم عندها التزام أكتر من المنبه بتاعك.' },
  { en: 'Leg day is not a personal attack. Probably.', ar: 'يوم الرجل مش هجوم شخصي عليك... غالبًا.' },
  { en: 'The dumbbells are not getting lighter. Your technique is getting better.', ar: 'الدامبلز مش بتخف، تكنيكك هو اللي بيتحسن.' },
];
const keyFor = (id: string | null) => `ironx.todo.v1.${id || 'guest'}`;

export function MemberExtrasScreen({ lang, userId, supabase, demoMode }: Props) {
  const ar = lang === 'ar';
  const [tasks, setTasks] = useState<Task[]>([]);
  const [draft, setDraft] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [missedDate,setMissedDate]=useState('');
  const [missedReason,setMissedReason]=useState('');
  const [missedBusy,setMissedBusy]=useState(false);
  const today = new Date();
  const dayIndex = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000);
  const quote = quotes[((dayIndex % quotes.length) + quotes.length) % quotes.length];
  const joke = funny[((dayIndex % funny.length) + funny.length) % funny.length];

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(keyFor(userId)).then(raw => {
      if (!active) return;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setTasks(parsed.filter(x => x && typeof x.id === 'string' && typeof x.text === 'string' && typeof x.done === 'boolean').slice(0, 80));
      }
    }).catch(() => Alert.alert('IRONX', ar ? 'تعذر تحميل قائمة المهام.' : 'Could not load your task list.'))
      .finally(() => active && setLoaded(true));
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(keyFor(userId), JSON.stringify(tasks)).catch(() => Alert.alert('IRONX', ar ? 'تعذر حفظ قائمة المهام.' : 'Could not save your task list.'));
  }, [tasks, loaded, userId]);

  const addTask = () => {
    const text = draft.trim();
    if (!text) return;
    if (text.length > 120) return Alert.alert('IRONX', ar ? 'المهمة طويلة جدًا.' : 'Task is too long.');
    setTasks(current => [{ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, text, done: false }, ...current].slice(0, 80));
    setDraft('');
  };
  const completed = useMemo(() => tasks.filter(t => t.done).length, [tasks]);
  const recordMissed=async()=>{
    if(!supabase||!userId||demoMode)return Alert.alert('IRONX',ar?'سجّل الدخول لحفظ الغياب.':'Sign in to record an absence.');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(missedDate)||missedReason.trim().length<3)return Alert.alert('IRONX',ar?'اكتب تاريخًا بصيغة YYYY-MM-DD وسببًا واضحًا.':'Enter a YYYY-MM-DD date and a reason (at least 3 characters).');
    setMissedBusy(true);try{const {data,error}=await supabase.rpc('ironx_record_missed_workout',{p_workout_date:missedDate,p_reason:missedReason.trim()});if(error)throw error;setMissedDate('');setMissedReason('');Alert.alert('IRONX',ar?`تم تسجيل الغياب. النقاط: ${data?.points_delta??-5}`:`Absence recorded. Points: ${data?.points_delta??-5}`);}catch(e:any){Alert.alert('IRONX',e?.message||'Could not record missed session.');}finally{setMissedBusy(false);}
  };

  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    <View style={styles.header}><Text style={styles.kicker}>IRONX / DAILY TOOLS</Text><Text style={styles.title}>{ar ? 'أدواتك اليومية' : 'Daily tools'}</Text><Text style={styles.sub}>{ar ? 'نظّم يومك وخد جرعة تحفيز بسيطة.' : 'Organize your day and get a small motivation boost.'}</Text></View>
    <View style={styles.card}><Text style={styles.kicker}>{ar ? 'اقتباس اليوم' : 'QUOTE OF THE DAY'}</Text><Text style={styles.quote}>{ar ? quote.ar : quote.en}</Text><Text style={styles.caption}>{today.toLocaleDateString(ar ? 'ar-EG' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</Text></View>
    <View style={styles.card}><Text style={styles.kicker}>{ar ? 'ضحكة سريعة' : 'GYM HUMOUR'}</Text><Text style={styles.body}>{ar ? joke.ar : joke.en}</Text></View>
    <View style={styles.card}><View style={styles.row}><Text style={styles.section}>{ar ? 'قائمة المهام' : 'To-do list'}</Text><Text style={styles.count}>{completed}/{tasks.length}</Text></View><View style={styles.entry}><TextInput value={draft} onChangeText={setDraft} onSubmitEditing={addTask} returnKeyType="done" maxLength={120} placeholder={ar ? 'اكتب مهمة جديدة...' : 'Add a task...'} placeholderTextColor={C.muted} style={styles.input}/><Pressable onPress={addTask} style={styles.add}><Text style={styles.addText}>{ar ? 'إضافة' : 'ADD'}</Text></Pressable></View>{tasks.map(task=><View key={task.id} style={styles.task}><Pressable onPress={()=>setTasks(current=>current.map(t=>t.id===task.id?{...t,done:!t.done}:t))} style={[styles.check,task.done&&styles.checked]}><Text style={styles.checkText}>{task.done?'✓':''}</Text></Pressable><Text style={[styles.taskText,task.done&&styles.done]}>{task.text}</Text><Pressable accessibilityRole="button" accessibilityLabel={ar?'حذف المهمة':'Delete task'} onPress={()=>setTasks(current=>current.filter(t=>t.id!==task.id))}><Text style={styles.delete}>×</Text></Pressable></View>)}{!tasks.length?<Text style={styles.caption}>{ar ? 'لسه مفيش مهام. ابدأ بحاجة بسيطة.' : 'No tasks yet. Start with one small thing.'}</Text>:null}</View>
    {supabase&&userId&&!demoMode?<View style={styles.card}><Text style={styles.section}>{ar?'Maxwell · تسجيل تمرين فائت':'Maxwell · Missed session'}</Text><Text style={styles.caption}>{ar?'سجّل السبب بوضوح. أيام الراحة لا تُحسب غيابًا، والخصم يطبق فقط على يوم تمرين مجدول سابق.':'Record the reason honestly. Rest days are never counted as absences; a small points adjustment applies only to a past scheduled training day.'}</Text><TextInput value={missedDate} onChangeText={setMissedDate} placeholder="YYYY-MM-DD" placeholderTextColor={C.muted} style={styles.input}/><TextInput value={missedReason} onChangeText={setMissedReason} maxLength={240} multiline placeholder={ar?'سبب الغياب...':'Reason for missing the session...'} placeholderTextColor={C.muted} style={[styles.input,{minHeight:72,textAlignVertical:'top'}]}/><Pressable onPress={recordMissed} disabled={missedBusy} style={styles.add}><Text style={styles.addText}>{missedBusy?'…':(ar?'تسجيل الغياب':'RECORD ABSENCE')}</Text></Pressable></View>:null}
    <View style={styles.card}><Text style={styles.section}>{ar ? 'شرح استخدام التطبيق' : 'How to use IRONX'}</Text><Guide lang={lang} number="01" title={ar?'الرئيسية':'Home'} body={ar?'تابع ملخص خطتك، التزامك الأسبوعي، وحالة اشتراكك.':'Review your plan summary, weekly consistency and membership status.'}/><Guide lang={lang} number="02" title={ar?'التدريب':'Training'} body={ar?'افتح يوم التمرين، راجع المجموعات والتكرارات وسجّل اللي نفذته فعلًا.':'Open your training day, review sets and reps, then log what you actually completed.'}/><Guide lang={lang} number="03" title={ar?'التغذية':'Nutrition'} body={ar?'راجع خطة الكوتش وسجّل وجباتك من سجل الأكل وابحث عن المنتجات الغذائية.':'Review your coach plan and log meals using Food Search and Food Log.'}/><Guide lang={lang} number="04" title={ar?'المساعد والرسائل':'AI & Messages'} body={ar?'استخدم المساعد للأسئلة العامة، وابعت للكوتش في الرسائل. متشاركش بيانات حساسة.':'Use AI for general guidance and Messages to contact your coach. Do not share sensitive data.'}/><Guide lang={lang} number="05" title={ar?'الملف والاشتراك':'Profile & Membership'} body={ar?'حدّث اسمك ولغتك وصورتك، وتابع الباقة وطلبات الدفع من المزيد.':'Update your name, language and avatar, and manage membership and payment requests from More.'}/></View>
  </ScrollView>;
}

function Guide({ lang, number, title, body }: { lang: 'ar'|'en'; number: string; title: string; body: string }) {
  return <View style={styles.guide}><Text style={styles.guideNumber}>{number}</Text><View style={{flex:1,gap:3}}><Text style={styles.guideTitle}>{title}</Text><Text style={styles.caption}>{body}</Text></View></View>;
}

const styles = StyleSheet.create({ page:{padding:18,paddingBottom:44,gap:14},header:{gap:6,marginBottom:4},kicker:{color:C.green,fontSize:9,fontWeight:'900',letterSpacing:1.7},title:{color:C.text,fontSize:25,fontWeight:'900'},sub:{color:C.muted,fontSize:12,lineHeight:18},card:{backgroundColor:C.panel,borderColor:C.border,borderWidth:1,borderRadius:18,padding:15,gap:12},quote:{color:C.text,fontSize:19,fontWeight:'900',lineHeight:29},caption:{color:C.muted,fontSize:10,lineHeight:16},body:{color:C.silver,fontSize:14,lineHeight:22},row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},section:{color:C.text,fontSize:16,fontWeight:'900'},count:{color:C.green,fontSize:12,fontWeight:'900'},entry:{flexDirection:'row',gap:8},input:{flex:1,minHeight:44,borderWidth:1,borderColor:C.border,borderRadius:11,paddingHorizontal:11,color:C.text,backgroundColor:'#0B100D'},add:{paddingHorizontal:15,justifyContent:'center',borderRadius:11,backgroundColor:C.green},addText:{color:'#10170C',fontSize:10,fontWeight:'900'},task:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:8,borderBottomWidth:1,borderBottomColor:C.border},check:{width:23,height:23,borderRadius:7,borderWidth:1,borderColor:C.muted,alignItems:'center',justifyContent:'center'},checked:{borderColor:C.green,backgroundColor:'rgba(165,243,107,0.16)'},checkText:{color:C.green,fontWeight:'900'},taskText:{flex:1,color:C.silver,fontSize:12},done:{textDecorationLine:'line-through',color:C.muted},delete:{color:C.muted,fontSize:22,paddingHorizontal:5},guide:{flexDirection:'row',gap:12,paddingVertical:8,borderBottomWidth:1,borderBottomColor:C.border},guideNumber:{color:C.green,fontSize:12,fontWeight:'900'},guideTitle:{color:C.text,fontSize:12,fontWeight:'800'}});
