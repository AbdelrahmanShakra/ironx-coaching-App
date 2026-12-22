import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import type { SupabaseClient } from '@supabase/supabase-js';
import { C } from '../theme';
import { ThreeDViewport } from './ThreeDViewport';

type Props = { supabase: SupabaseClient | null; userId: string | null; name: string; gender?: 'male' | 'female'; lang: 'ar' | 'en'; demoMode?: boolean };
type Rank = { rank: number; nickname: string; total_points: number; avatar_stage: number };
type Battle = { id: string; challenger_id: string; opponent_id: string; status: 'pending'|'accepted'|'declined'|'completed'; challenger_stage: number|null; opponent_stage: number|null; winner_id: string|null };
const msg = (lang: 'ar'|'en', en: string, ar: string) => lang === 'ar' ? ar : en;

export function GymModelScreen({ supabase, userId, name, gender = 'male', lang, demoMode }: Props) {
  const ar = lang === 'ar';
  const [nickname, setNickname] = useState(`IRONX ${name || 'Member'}`.slice(0,24));
  const [sets, setSets] = useState(0);
  const [points, setPoints] = useState(0);
  const [visibility, setVisibility] = useState<'public'|'private'>('private');
  const [ranking, setRanking] = useState<Rank[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [battles, setBattles] = useState<Battle[]>([]);
  const [opponentId, setOpponentId] = useState('');
  const [achievements, setAchievements] = useState<string[]>([]);
  const [action, setAction] = useState<'idle'|'training'|'rest'|'celebrate'>('idle');
  const stage = Math.min(10, Math.floor(sets / 8));

  const load = useCallback(async () => {
    if (!supabase || !userId || demoMode) return;
    setError('');
    const [profileRes, setRes, pointsRes, visibilityRes, rankRes, battleRes, achievementRes] = await Promise.all([
      supabase.from('ironx_v2_gamification_profiles').select('nickname').eq('user_id', userId).maybeSingle(),
      supabase.from('ironx_v2_workout_sets').select('id', { count: 'exact', head: true }).eq('user_id', userId),
      supabase.from('ironx_v2_points_ledger').select('points_delta').eq('user_id', userId),
      supabase.from('ironx_v2_settings').select('leaderboard_visibility').eq('user_id', userId).maybeSingle(),
      supabase.rpc('ironx_get_points_leaderboard'),
      supabase.from('ironx_v2_gym_battles').select('id,challenger_id,opponent_id,status,challenger_stage,opponent_stage,winner_id').or(`challenger_id.eq.${userId},opponent_id.eq.${userId}`).order('created_at',{ascending:false}).limit(20),
      supabase.from('ironx_v2_achievements').select('achievement_code').eq('user_id',userId),
    ]);
    if (profileRes.error) throw profileRes.error;
    if (setRes.error) throw setRes.error;
    if (pointsRes.error) throw pointsRes.error;
    if (visibilityRes.error) throw visibilityRes.error;
    if (rankRes.error && rankRes.error.code !== 'PGRST202') throw rankRes.error;
    // Community tables are installed by the optional community migration. Their absence
    // must not prevent the core Gym Model from loading.
    if (battleRes.error && !['42P01','PGRST205','PGRST204'].includes(battleRes.error.code || '')) console.warn('Gym battles:',battleRes.error.message);
    if (achievementRes.error && !['42P01','PGRST205','PGRST204'].includes(achievementRes.error.code || '')) console.warn('Gym achievements:',achievementRes.error.message);
    if (profileRes.data?.nickname) setNickname(profileRes.data.nickname);
    setSets(setRes.count || 0);
    setPoints((pointsRes.data || []).reduce((sum: number, row: any) => sum + (Number(row.points_delta) || 0), 0));
    setVisibility(visibilityRes.data?.leaderboard_visibility === 'public' ? 'public' : 'private');
    setRanking(Array.isArray(rankRes.data) ? rankRes.data : []);
    setBattles(Array.isArray(battleRes.data) ? battleRes.data as Battle[] : []);
    setAchievements(Array.isArray(achievementRes.data) ? achievementRes.data.map((row:any)=>row.achievement_code) : []);
  }, [supabase, userId, demoMode]);

  useEffect(() => { load().catch(e => setError(e?.message || 'Could not load Gym Model.')); }, [load]);

  const saveProfile = async () => {
    if (!supabase || !userId || demoMode) return Alert.alert('IRONX', msg(lang,'Sign in to save your model.','سجّل الدخول لحفظ الموديل.'));
    const clean = nickname.trim();
    if (clean.length < 2 || clean.length > 24) return Alert.alert('IRONX', msg(lang,'Name must be 2–24 characters.','الاسم لازم يكون من 2 لـ24 حرف.'));
    setBusy(true);
    try {
      const { error } = await supabase.from('ironx_v2_gamification_profiles').upsert({ user_id: userId, nickname: clean, avatar_stage: stage }, { onConflict: 'user_id' });
      if (error) throw error;
      Alert.alert('IRONX', msg(lang,'Model name saved.','تم حفظ اسم الموديل.'));
    } catch (e:any) { Alert.alert('IRONX', e?.message || 'Could not save.'); }
    finally { setBusy(false); }
  };

  const setPublic = async (next: 'public'|'private') => {
    if (!supabase || !userId || demoMode) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('ironx_v2_settings').upsert({ user_id: userId, leaderboard_visibility: next }, { onConflict: 'user_id' });
      if (error) throw error;
      setVisibility(next);
      await load();
    } catch (e:any) { Alert.alert('IRONX', e?.message || 'Could not update leaderboard privacy.'); }
    finally { setBusy(false); }
  };

  const createBattle = async () => {
    const target = opponentId.trim();
    if (!supabase || !userId || demoMode) return Alert.alert('IRONX',msg(lang,'Sign in to create a challenge.','سجّل الدخول لإنشاء تحدي.'));
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(target)) return Alert.alert('IRONX',msg(lang,'Enter your friend’s account ID.','اكتب معرّف حساب صاحبك.'));
    setBusy(true);
    try {
      const {data,error}=await supabase.rpc('ironx_create_gym_battle',{p_opponent_id:target});
      if(error) throw error;
      await Share.share({message:msg(lang,`I challenged you in IRONX Gym Model. Challenge ID: ${data}`,`بتحداك في IRONX Gym Model. رقم التحدي: ${data}`)});
      await load();
    } catch(e:any) { Alert.alert('IRONX',e?.message||msg(lang,'Could not create challenge.','تعذر إنشاء التحدي.')); }
    finally { setBusy(false); }
  };
  const respondBattle = async (id:string,accept:boolean) => {
    if(!supabase) return;
    setBusy(true);
    try { const {error}=await supabase.rpc('ironx_respond_gym_battle',{p_battle_id:id,p_accept:accept}); if(error) throw error; await load(); }
    catch(e:any){Alert.alert('IRONX',e?.message||'Could not update challenge.');}
    finally{setBusy(false);}
  };
  const completeBattle = async (id:string) => {
    if(!supabase) return;
    setBusy(true);
    try { const {data,error}=await supabase.rpc('ironx_complete_gym_battle',{p_battle_id:id}); if(error) throw error; Alert.alert('IRONX',msg(lang,`Game result: ${data?.challenger_stage} vs ${data?.opponent_stage}.`,`نتيجة اللعبة: ${data?.challenger_stage} مقابل ${data?.opponent_stage}.`)); await load(); }
    catch(e:any){Alert.alert('IRONX',e?.message||'Could not complete challenge.');}
    finally{setBusy(false);}
  };

  return <ScrollView contentContainerStyle={styles.page}>
    <View style={styles.header}><Text style={styles.kicker}>IRONX / GYM MODEL</Text><Text style={styles.title}>{msg(lang,'Your 3D Companion','الشخصية ثلاثية الأبعاد بتاعتك')}</Text><Text style={styles.sub}>{msg(lang,'A fully separate 3D game character. Training unlocks cosmetic details and companion effects, never body-size changes.','شخصية 3D مستقلة. التمرين بيفتح تفاصيل شكلية وتأثيرات للشخصية، من غير تغيير في حجم الجسم أو قياساته.')}</Text></View>
    <View style={styles.modelCard}><Text style={styles.modelName}>{nickname || `IRONX ${name}`}</Text><ThreeDViewport mode="avatar" height={245} stage={stage} gender={gender} action={action} /><View style={styles.actions}>{([['idle','IDLE','هادئ'],['training','TRAIN','تمرين'],['rest','REST','راحة'],['celebrate','WIN','احتفال']] as const).map(([value,en,arLabel])=><Pressable key={value} onPress={()=>setAction(value)} style={[styles.actionButton,action===value&&styles.actionButtonOn]}><Text style={[styles.actionText,action===value&&styles.actionTextOn]}>{msg(lang,en,arLabel)}</Text></Pressable>)}</View><Text style={styles.level}>{msg(lang,'LEVEL','المستوى')} {stage+1} / 11</Text><Text style={styles.caption}>{sets} {msg(lang,'logged sets counted','مجموعة مسجلة')}</Text><View style={styles.track}><View style={[styles.fill,{width:`${(sets%8)/8*100}%`}]}/></View><Text style={styles.caption}>{msg(lang,'Every 8 recorded sets unlocks a cosmetic detail or companion effect. Progress is a game reward, not a body measurement.','كل 8 مجموعات مسجلة بتفتح تفصيلة شكلية أو تأثير للشخصية. ده تقدم في اللعبة مش مقياس للجسم.')}</Text></View>
    <View style={styles.card}><Text style={styles.section}>{msg(lang,'Customize Companion','تخصيص الشخصية')}</Text><Text style={styles.caption}>{msg(lang,'Display name','الاسم الظاهر')}</Text><TextInput value={nickname} onChangeText={setNickname} maxLength={24} placeholder={`IRONX ${name}`} placeholderTextColor={C.muted} style={styles.input}/><Pressable onPress={saveProfile} disabled={busy} style={styles.button}><Text style={styles.buttonText}>{busy?'…':msg(lang,'SAVE MODEL','حفظ الموديل')}</Text></Pressable></View>
    <View style={styles.card}><View style={styles.row}><Text style={styles.section}>{msg(lang,'My points','نقاطي')}</Text><Text style={styles.points}>{points}</Text></View><Text style={styles.caption}>{msg(lang,'Points are awarded by trusted server-side workflows only. The app cannot add points from the device.','النقاط بتتضاف من النظام الآمن على السيرفر فقط، ومينفعش تزودها من الموبايل.')}</Text><Text style={styles.section}>{msg(lang,'Leaderboard privacy','خصوصية الترتيب')}</Text><View style={styles.row}><Pressable onPress={()=>setPublic('private')} disabled={busy} style={[styles.choice,visibility==='private'&&styles.choiceOn]}><Text style={styles.choiceText}>{msg(lang,'PRIVATE','خاص')}</Text></Pressable><Pressable onPress={()=>setPublic('public')} disabled={busy} style={[styles.choice,visibility==='public'&&styles.choiceOn]}><Text style={styles.choiceText}>{msg(lang,'PUBLIC','عام')}</Text></Pressable></View><Text style={styles.caption}>{msg(lang,'Only your chosen companion nickname and points appear when you opt in.','اللي بيظهر عند تفعيل العام هو اسم الشخصية والنقاط بس.')}</Text></View>
    <View style={styles.card}><Text style={styles.section}>{msg(lang,'Points ranking','ترتيب النقاط')}</Text>{ranking.map(row=><View key={`${row.rank}-${row.nickname}`} style={styles.rankRow}><Text style={styles.rankNo}>#{row.rank}</Text><Text style={styles.rankName}>{row.nickname}</Text><Text style={styles.rankPoints}>{row.total_points}</Text></View>)}{!ranking.length?<Text style={styles.caption}>{msg(lang,'No public entries yet. Opt in after the leaderboard migration is installed.','مفيش مشاركين ظاهرين لسه. فعّل الظهور العام بعد تثبيت Migration الترتيب.')}</Text>:null}</View>
    <View style={styles.card}><Text style={styles.section}>{msg(lang,'Gym Model challenges','تحديات Gym Model')}</Text><Text style={styles.caption}>{msg(lang,'Challenges compare companion game stages only. Ask your friend to share their account ID and enable public game challenges.','التحديات بتقارن مراحل اللعبة للشخصية بس. خلي صاحبك يشارك معاك معرّف حسابه ويفعّل التحديات العامة.')}</Text><TextInput value={opponentId} onChangeText={setOpponentId} autoCapitalize="none" placeholder={msg(lang,'Friend account ID','معرّف حساب صاحبك')} placeholderTextColor={C.muted} style={styles.input}/><Pressable onPress={createBattle} disabled={busy} style={styles.button}><Text style={styles.buttonText}>{msg(lang,'SEND CHALLENGE','إرسال تحدي')}</Text></Pressable>{battles.map(b=><View key={b.id} style={styles.battleRow}><View style={{flex:1,gap:4}}><Text style={styles.rankName}>{b.status.toUpperCase()} · {b.id.slice(0,8)}</Text>{b.status==='completed'?<Text style={styles.caption}>{msg(lang,`Companion stages ${b.challenger_stage} vs ${b.opponent_stage}`,`مراحل الشخصية: ${b.challenger_stage} مقابل ${b.opponent_stage}`)}</Text>:null}</View>{b.status==='pending'&&b.opponent_id===userId?<Pressable onPress={()=>respondBattle(b.id,true)} disabled={busy} style={styles.smallAction}><Text style={styles.choiceText}>{msg(lang,'ACCEPT','قبول')}</Text></Pressable>:null}{b.status==='accepted'?<Pressable onPress={()=>completeBattle(b.id)} disabled={busy} style={styles.smallAction}><Text style={styles.choiceText}>{msg(lang,'PLAY','العب')}</Text></Pressable>:null}{b.status==='pending'&&b.opponent_id===userId?<Pressable onPress={()=>respondBattle(b.id,false)} disabled={busy} style={styles.smallAction}><Text style={styles.choiceText}>{msg(lang,'DECLINE','رفض')}</Text></Pressable>:null}</View>)}</View>
    <View style={styles.card}><Text style={styles.section}>{msg(lang,'Achievements','الإنجازات')}</Text>{achievements.includes('gym_rat')?<Text style={styles.rankName}>🏆 GYM RAT · {msg(lang,'20 completed workouts','20 تمرين مكتمل')}</Text>:<Text style={styles.caption}>{msg(lang,'Gym Rat unlocks after 20 completed workouts. Rewards are server-issued.','إنجاز Gym Rat بيتفتح بعد 20 تمرين مكتمل، والمكافأة من السيرفر.')}</Text>}</View>
    {error?<Text style={styles.error}>{error}</Text>:null}
    {demoMode?<Text style={styles.caption}>{msg(lang,'Demo data is not saved.','بيانات الديمو مش بتتحفظ.')}</Text>:null}
  </ScrollView>;
}

const styles=StyleSheet.create({page:{padding:18,paddingBottom:44,gap:14},header:{gap:6},kicker:{color:C.green,fontSize:9,fontWeight:'900',letterSpacing:1.7},title:{color:C.text,fontSize:25,fontWeight:'900'},sub:{color:C.muted,fontSize:12,lineHeight:18},card:{backgroundColor:C.panel,borderWidth:1,borderColor:C.border,borderRadius:18,padding:15,gap:11},modelCard:{backgroundColor:'#0C1510',borderWidth:1,borderColor:'rgba(165,243,107,0.3)',borderRadius:20,padding:18,alignItems:'center',gap:10},modelName:{color:C.text,fontSize:17,fontWeight:'900'},actions:{flexDirection:'row',gap:6,width:'100%'},actionButton:{flex:1,borderWidth:1,borderColor:C.border,borderRadius:9,paddingVertical:8,alignItems:'center'},actionButtonOn:{borderColor:C.green,backgroundColor:'rgba(165,243,107,0.1)'},actionText:{color:C.muted,fontSize:8,fontWeight:'900'},actionTextOn:{color:C.green},level:{color:C.green,fontSize:14,fontWeight:'900'},caption:{color:C.muted,fontSize:10,lineHeight:16},track:{width:'100%',height:6,borderRadius:5,backgroundColor:'rgba(255,255,255,0.08)',overflow:'hidden'},fill:{height:6,backgroundColor:C.green},section:{color:C.text,fontSize:15,fontWeight:'900'},input:{height:44,borderWidth:1,borderColor:C.border,borderRadius:11,paddingHorizontal:12,color:C.text},button:{backgroundColor:C.green,borderRadius:11,padding:13,alignItems:'center'},buttonText:{color:'#10170C',fontSize:10,fontWeight:'900'},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},points:{color:C.green,fontSize:24,fontWeight:'900'},choice:{flex:1,padding:11,borderWidth:1,borderColor:C.border,borderRadius:10,alignItems:'center'},choiceOn:{borderColor:C.green,backgroundColor:'rgba(165,243,107,0.1)'},choiceText:{color:C.text,fontSize:10,fontWeight:'900'},rankRow:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:9,borderBottomWidth:1,borderBottomColor:C.border},rankNo:{width:34,color:C.green,fontWeight:'900'},rankName:{flex:1,color:C.text,fontSize:12,fontWeight:'800'},rankPoints:{color:C.silver,fontSize:12,fontWeight:'900'},battleRow:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:9,borderBottomWidth:1,borderBottomColor:C.border},smallAction:{paddingHorizontal:10,paddingVertical:8,borderRadius:9,borderWidth:1,borderColor:C.green},error:{color:C.red,fontSize:11}});
