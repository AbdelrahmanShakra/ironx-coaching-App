import React, { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';
import { C } from '../theme';

type Props = { lang: 'ar'|'en'; userId: string|null; role: string; name: string; supabase: SupabaseClient|null; demoMode?: boolean };
const moods = ['Focused','Motivated','Calm','Busy','Resting'];
const moodsAr = ['مركز','متحمس','هادي','مشغول','راحة'];
const quoteCards = [
 {en:'Discipline is built one honest session at a time.',ar:'الالتزام بيتبني من تمرينة صادقة للتانية.'},
 {en:'Train smart. Recover well. Repeat.',ar:'اتمرن بذكاء، اتعافى كويس، وكرر.'},
 {en:'Your only competition is yesterday’s consistency.',ar:'منافستك الحقيقية هي استمراريتك امبارح.'},
];

export function CommunityHubScreen({lang,userId,role,name,supabase,demoMode}:Props){
 const ar=lang==='ar';
 const [mood,setMood]=useState('Focused');
 const [greeting,setGreeting]=useState('');
 const [remoteCoach,setRemoteCoach]=useState(false);
 const [referralCode,setReferralCode]=useState('');
 const [referralInput,setReferralInput]=useState('');
 const [guardianCode,setGuardianCode]=useState('');
 const [guardianInviteCode,setGuardianInviteCode]=useState('');
 const [guardianLinks,setGuardianLinks]=useState<any[]>([]);
 const [guardianSummary,setGuardianSummary]=useState<any[]>([]);
 const [pendingReferrals,setPendingReferrals]=useState<any[]>([]);
 const [discountPercent,setDiscountPercent]=useState('');
 const key=`ironx.community.v2.${userId||'guest'}`;
 const quote=quoteCards[Math.floor(Date.now()/86400000)%quoteCards.length];

 useEffect(()=>{AsyncStorage.getItem(key).then(raw=>{if(raw){const v=JSON.parse(raw);if(moods.includes(v.mood))setMood(v.mood);if(typeof v.greeting==='string')setGreeting(v.greeting);}}).catch(()=>{});},[key]);
 useEffect(()=>{
  if(!supabase||!userId||demoMode)return;
  let alive=true;
  (async()=>{
   const [statusRes,linksRes]=await Promise.all([
    supabase.from('ironx_v2_coach_status').select('mood,greeting').limit(1),
    supabase.from('ironx_v2_guardian_links').select('id,member_id,guardian_id,status').or(`member_id.eq.${userId},guardian_id.eq.${userId}`).order('created_at',{ascending:false}),
   ]);
   if(!alive)return;
   if(!statusRes.error&&statusRes.data?.[0]){setMood(statusRes.data[0].mood);setGreeting(statusRes.data[0].greeting||'');setRemoteCoach(true);}
   if(!linksRes.error)setGuardianLinks(linksRes.data||[]);
   if(role!=='coach'&&role!=='admin'){
    const summary=await supabase.rpc('ironx_guardian_summary');
    if(alive&&!summary.error)setGuardianSummary(Array.isArray(summary.data)?summary.data:[]);
   } else {
    const referrals=await supabase.rpc('ironx_list_pending_referrals');
    if(alive&&!referrals.error)setPendingReferrals(Array.isArray(referrals.data)?referrals.data:[]);
   }
  })().catch(()=>{});
  return()=>{alive=false;};
 },[supabase,userId,demoMode,role]);

 const save=async(nextMood:string,nextGreeting:string)=>{
  setMood(nextMood);setGreeting(nextGreeting);
  try{
   await AsyncStorage.setItem(key,JSON.stringify({mood:nextMood,greeting:nextGreeting}));
   if(supabase&&userId&&!demoMode&&(role==='coach'||role==='admin')){
    const {error}=await supabase.from('ironx_v2_coach_status').upsert({coach_id:userId,mood:nextMood,greeting:nextGreeting,updated_at:new Date().toISOString()},{onConflict:'coach_id'});
    if(error)throw error;setRemoteCoach(true);
   }
  }catch{Alert.alert('IRONX',ar?'تعذر حفظ أو مزامنة الحالة.':'Could not save or sync status.');}
 };
 const report=()=>Linking.openURL(`mailto:?subject=${encodeURIComponent('IRONX app report')}&body=${encodeURIComponent(`User: ${name}\nRole: ${role}\n\nPlease describe the issue:\n`)}`).catch(()=>Alert.alert('IRONX',ar?'تعذر فتح تطبيق البريد.':'Could not open your email app.'));
 const createReferral=async()=>{
  if(!supabase||!userId||demoMode)return Alert.alert('IRONX',ar?'سجّل الدخول لإنشاء كود دعوة.':'Sign in to create a referral code.');
  try{const {data,error}=await supabase.rpc('ironx_create_referral_code');if(error)throw error;setReferralCode(String(data));await Share.share({message:ar?`كود دعوة IRONX: ${data}\nاستخدمه بعد إنشاء حسابك. الخصم يصدر بعد مراجعة الكوتش.`:`My IRONX referral code: ${data}\nRedeem it after creating your account. A voucher is issued after coach review.`});}
  catch(e:any){Alert.alert('IRONX',e?.message||'Could not create referral code.');}
 };
 const redeemReferral=async()=>{
  if(!supabase||!userId||demoMode)return;
  try{const {error}=await supabase.rpc('ironx_redeem_referral',{p_code:referralInput.trim().toUpperCase()});if(error)throw error;setReferralInput('');Alert.alert('IRONX',ar?'تم تسجيل الإحالة للمراجعة.':'Referral submitted for review.');}
  catch(e:any){Alert.alert('IRONX',e?.message||'Could not redeem referral.');}
 };
 const reviewReferral=async(id:string)=>{
  if(!supabase||!userId||demoMode)return;
  const percent=Number(discountPercent);
  if(!Number.isInteger(percent)||percent<1||percent>100)return Alert.alert('IRONX',ar?'اكتب نسبة خصم من 1 إلى 100.':'Enter a discount from 1 to 100 percent.');
  try{const {data,error}=await supabase.rpc('ironx_review_referral',{p_referral_id:id,p_discount_percent:percent});if(error)throw error;const codes=Array.isArray(data)?data:[];if(codes.length){await Share.share({message:codes.map((v:any)=>`Account ${v.beneficiary_id}: ${v.voucher_code} (${v.discount_percent}% off)`).join('\n')});}setPendingReferrals(rows=>rows.filter(row=>row.id!==id));}
  catch(e:any){Alert.alert('IRONX',e?.message||'Could not approve referral.');}
 };
 const reloadLinks=async()=>{if(!supabase||!userId)return;const {data}=await supabase.from('ironx_v2_guardian_links').select('id,member_id,guardian_id,status').or(`member_id.eq.${userId},guardian_id.eq.${userId}`).order('created_at',{ascending:false});setGuardianLinks(data||[]);};
 const createGuardianInvite=async()=>{
  if(!supabase||!userId||demoMode)return;
  try{const {data,error}=await supabase.rpc('ironx_create_guardian_invite');if(error)throw error;setGuardianInviteCode(String(data));await Share.share({message:ar?`كود ربط ولي الأمر في IRONX: ${data}\nالكود صالح لمدة 7 أيام، ولازم يتستخدم من حساب ولي الأمر نفسه.`:`IRONX guardian link code: ${data}\nValid for 7 days and must be redeemed from the guardian’s own account.`});}
  catch(e:any){Alert.alert('IRONX',e?.message||'Could not create guardian invite.');}
 };
 const acceptGuardianInvite=async()=>{
  if(!supabase||!userId||demoMode)return;
  try{const {error}=await supabase.rpc('ironx_accept_guardian_invite',{p_code:guardianCode.trim().toUpperCase()});if(error)throw error;setGuardianCode('');Alert.alert('IRONX',ar?'تم ربط الحسابين بموافقة الطرفين.':'Guardian link activated with both accounts consenting.');await reloadLinks();}
  catch(e:any){Alert.alert('IRONX',e?.message||'Could not accept guardian invite.');}
 };
 const revokeGuardian=async(id:string)=>{
  if(!supabase)return;
  try{const {error}=await supabase.rpc('ironx_revoke_guardian_link',{p_link_id:id});if(error)throw error;await reloadLinks();}
  catch(e:any){Alert.alert('IRONX',e?.message||'Could not revoke access.');}
 };
 const battle=()=>Share.share({message:ar?'افتح IRONX Gym Model وابعثلي معرّف حسابك بعد تفعيل التحديات العامة.':'Open IRONX Gym Model, enable public challenges, and share your account ID with me.'});

 return <ScrollView contentContainerStyle={s.page}>
  <View style={s.hero}><Text style={s.kicker}>IRONX / COMMUNITY</Text><Text style={s.title}>{ar?'مجتمع IRONX':'IRONX Community'}</Text><Text style={s.sub}>{ar?'التحديات، المشاركة، والتواصل في مكان واحد.':'Challenges, sharing and support in one place.'}</Text><Text style={s.quote}>{ar?quote.ar:quote.en}</Text><Text style={s.note}>{ar?'اقتباس يومي':'DAILY QUOTE'}</Text></View>
  {(role==='coach'||role==='admin')?<><View style={s.card}><Text style={s.heading}>{ar?'حالة الكوتش':'Coach status'}</Text><Text style={s.sub}>{ar?'الحالة بتظهر للعملاء المرتبطين بحسابك.':'Visible to your assigned clients.'}</Text><View style={s.wrap}>{moods.map((m,i)=><Pressable key={m} onPress={()=>save(m,greeting)} style={[s.chip,mood===m&&s.active]}><Text style={s.chipText}>{ar?moodsAr[i]:m}</Text></Pressable>)}</View><Text style={s.note}>{remoteCoach?(ar?'متزامنة مع الحساب':'Synced to account'):(ar?'محفوظة محليًا حتى تثبيت Migration':'Saved locally until migration is installed')}</Text></View>
  <View style={s.card}><Text style={s.heading}>{ar?'رسالة ترحيب':'Greeting message'}</Text><TextInput value={greeting} onChangeText={v=>save(mood,v)} maxLength={100} placeholder={ar?'اكتب رسالة قصيرة...':'Write a short greeting...'} placeholderTextColor={C.muted} style={s.input}/><Text style={s.note}>{ar?'حد أقصى 100 حرف.':'Up to 100 characters.'}</Text></View></>:<View style={s.card}><Text style={s.heading}>{ar?'حالة الكوتش':'Coach status'}</Text><Text style={s.sub}>{remoteCoach?`${mood} · ${greeting}`:(ar?'حالة الكوتش هتظهر هنا بعد الربط.':'Your assigned coach status will appear here once linked.')}</Text></View>}
  <View style={s.card}><Text style={s.heading}>{ar?'تحدي Gym Model':'Gym Model challenge'}</Text><Text style={s.sub}>{ar?'المقارنة بين مراحل شخصية Pixel الخيالية فقط، مش القوة الحقيقية.':'Compare fictional Mini stages only, not real-world strength.'}</Text><Pressable style={s.primary} onPress={battle}><Text style={s.primaryText}>{ar?'مشاركة دعوة تحدي':'SHARE CHALLENGE INVITE'}</Text></Pressable></View>
  <View style={s.card}><Text style={s.heading}>{ar?'دعوة صديق ومكافآت الإحالة':'Refer a friend'}</Text><Text style={s.sub}>{ar?'كود فريد لكل دعوة. الخصم يتصدر بعد مراجعة الكوتش.':'Unique referral codes. Vouchers are issued after coach review.'}</Text><Pressable style={s.primary} onPress={createReferral}><Text style={s.primaryText}>{ar?'إنشاء ومشاركة كود دعوة':'CREATE & SHARE REFERRAL'}</Text></Pressable>{referralCode?<Text selectable style={s.link}>{referralCode}</Text>:null}<TextInput value={referralInput} onChangeText={setReferralInput} autoCapitalize="characters" maxLength={24} placeholder={ar?'اكتب كود صاحبك':'Enter a friend’s referral code'} placeholderTextColor={C.muted} style={s.input}/><Pressable style={s.secondary} onPress={redeemReferral}><Text style={s.secondaryText}>{ar?'استخدام كود الدعوة':'REDEEM REFERRAL'}</Text></Pressable>{(role==='coach'||role==='admin')?<><Text style={s.note}>{ar?'مراجعة الإحالات المعلقة':'Pending referral reviews'} · {pendingReferrals.length}</Text><TextInput value={discountPercent} onChangeText={setDiscountPercent} keyboardType="number-pad" maxLength={3} placeholder={ar?'نسبة الخصم %':'Discount percent'} placeholderTextColor={C.muted} style={s.input}/>{pendingReferrals.map(row=><View key={row.id} style={s.wrap}><Text style={s.note}>{row.id.slice(0,8)} · {row.invited_id?.slice(0,8)}</Text><Pressable style={s.secondary} onPress={()=>reviewReferral(row.id)}><Text style={s.secondaryText}>{ar?'اعتماد وإصدار كودين':'APPROVE & ISSUE TWO VOUCHERS'}</Text></Pressable></View>)}</>:null}</View>
  <View style={s.card}><Text style={s.heading}>{ar?'منطقة ولي الأمر':'Parents Zone'}</Text><Text style={s.sub}>{ar?'صاحب الحساب ينشئ كود دعوة، وولي الأمر يقبله من حسابه. البيانات المشتركة محدودة بالالتزام والعضوية فقط، ويمكن إلغاء الوصول في أي وقت.':'The member creates an invite code and the guardian accepts it from their own account. Shared data is limited to attendance and membership status; access can be revoked anytime.'}</Text><Pressable style={s.primary} onPress={createGuardianInvite}><Text style={s.primaryText}>{ar?'إنشاء كود دعوة ولي الأمر':'CREATE GUARDIAN INVITE'}</Text></Pressable>{guardianInviteCode?<Text selectable style={s.link}>{guardianInviteCode}</Text>:null}<TextInput value={guardianCode} onChangeText={setGuardianCode} autoCapitalize="characters" maxLength={24} placeholder={ar?'كود الدعوة المرسل لولي الأمر':'Guardian invite code'} placeholderTextColor={C.muted} style={s.input}/><Pressable style={s.secondary} onPress={acceptGuardianInvite}><Text style={s.secondaryText}>{ar?'قبول كود الربط':'ACCEPT GUARDIAN CODE'}</Text></Pressable>{guardianLinks.map(link=><View key={link.id} style={s.wrap}><Text style={s.note}>{link.status.toUpperCase()}</Text>{link.status==='active'&&link.member_id===userId?<Pressable onPress={()=>revokeGuardian(link.id)}><Text style={s.link}>{ar?'إلغاء الوصول':'REVOKE ACCESS'}</Text></Pressable>:null}</View>)}{guardianSummary.map((row,i)=><Text key={i} style={s.note}>{row.member_name}: {row.completed_sessions_30d} {ar?'تمرين مكتمل خلال 30 يوم':'completed sessions in 30 days'} · {row.active_membership?'Active':'No active membership'}</Text>)}</View>
  <View style={s.card}><Text style={s.heading}>{ar?'الإبلاغ عن مشكلة':'Report an issue'}</Text><Text style={s.sub}>{ar?'يفتح رسالة بريد جاهزة من غير افتراض عنوان دعم غير مؤكد.':'Opens a prefilled email without assuming an unverified support address.'}</Text><Pressable style={s.secondary} onPress={report}><Text style={s.secondaryText}>{ar?'إرسال تقرير بالبريد':'REPORT BY EMAIL'}</Text></Pressable></View>
  <View style={s.card}><Text style={s.heading}>{ar?'موسيقى مجانية مرخّصة':'Free music libraries'}</Text><Text style={s.sub}>{ar?'راجع ترخيص كل مقطع وشروط التحميل قبل استخدامه أو إعادة نشره.':'Check each track’s license and download terms before using or redistributing it.'}</Text><Pressable onPress={()=>Linking.openURL('https://mixkit.co/free-stock-music/')}><Text style={s.link}>Mixkit Free Stock Music ↗</Text></Pressable><Pressable onPress={()=>Linking.openURL('https://pixabay.com/music/')}><Text style={s.link}>Pixabay Music ↗</Text></Pressable></View>
 </ScrollView>;
}
const s=StyleSheet.create({page:{padding:18,paddingBottom:46,gap:13},hero:{padding:18,borderRadius:20,backgroundColor:'#101A13',borderWidth:1,borderColor:'rgba(165,243,107,.28)',gap:8},kicker:{color:C.green,fontSize:9,fontWeight:'900',letterSpacing:1.5},title:{color:C.text,fontSize:25,fontWeight:'900'},sub:{color:C.muted,fontSize:11,lineHeight:18},note:{color:C.muted,fontSize:9,lineHeight:15},quote:{color:C.text,fontSize:18,fontWeight:'900',lineHeight:27,marginTop:10},card:{backgroundColor:C.panel,borderColor:C.border,borderWidth:1,borderRadius:17,padding:15,gap:10},heading:{color:C.text,fontSize:15,fontWeight:'900'},wrap:{flexDirection:'row',flexWrap:'wrap',gap:7},chip:{paddingHorizontal:12,paddingVertical:9,borderRadius:20,borderWidth:1,borderColor:C.border},active:{borderColor:C.green,backgroundColor:'rgba(165,243,107,.12)'},chipText:{color:C.text,fontSize:10,fontWeight:'800'},input:{borderWidth:1,borderColor:C.border,borderRadius:10,padding:12,color:C.text,minHeight:44},primary:{backgroundColor:C.green,padding:13,borderRadius:11,alignItems:'center'},primaryText:{color:'#10170C',fontSize:10,fontWeight:'900'},secondary:{borderWidth:1,borderColor:C.green,padding:12,borderRadius:11,alignItems:'center'},secondaryText:{color:C.green,fontSize:10,fontWeight:'900'},link:{color:C.green,fontSize:12,fontWeight:'800',paddingVertical:5}});
