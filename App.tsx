import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated, AppState, BackHandler, Image, ImageBackground, KeyboardAvoidingView, Linking, Platform,
  PanResponder, Pressable, SafeAreaView, ScrollView, Share, StatusBar, StyleSheet, Switch, Text, TextInput,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { VideoView, useVideoPlayer } from 'expo-video';
import type { Session } from '@supabase/supabase-js';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { isSupabaseConfigured, supabase } from './src/lib/supabase';
import type { Lang, Tab, Profile, Plan, ChatItem } from './src/types';
import { C } from './src/theme';
import { plans, demoWorkout, demoNutrition } from './src/data/plans';
import { copy } from './src/i18n/copy';
import { renderPlanPdfHtml } from './src/lib/planPdf';
import { getConsistencyStats } from './src/lib/consistency';
import { findCatalogExercise, getCatalogVideoUrl, getCatalogExerciseRecord, getCatalogExerciseList, getExerciseVideoUrl, getExerciseVideoSources } from './src/lib/exerciseMedia';
import { AdminToolsScreen, FoodLogScreen, PaymentsScreen, ProgressPhotosScreen, WaterTracker } from './src/screens/MemberFeatureScreens';
import { MemberExtrasScreen } from './src/screens/MemberExtrasScreen';
import { GymModelScreen } from './src/screens/GymModelScreen';
import { CommunityHubScreen } from './src/screens/CommunityHubScreen';
import { AnatomyLabScreen } from './src/screens/AnatomyLabScreen';
import { CoachPlanBuilder } from './src/screens/CoachPlanBuilder';
import { SpecialSpaceScreen } from './src/screens/SpecialSpaceScreen';




const IRONX_PIN_KEY = 'ironx.security.pin.v1';
const IRONX_SECURITY_ENABLED_KEY = 'ironx.security.enabled.v1';
const IRONX_BIOMETRIC_KEY = 'ironx.security.biometric.v1';
const IRONX_AUTOLOCK_KEY = 'ironx.security.autolock.v1';

export default function App() {
  const [lang, setLang] = useState<Lang>('en');
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<Tab>('home');
  const lastScrollY = useRef(0);
  const [compactTabBar, setCompactTabBar] = useState(false);
  const libraryBackHandlerRef = useRef<(() => boolean) | null>(null);

  const handleMainScroll = (event: any) => {
    const y = event.nativeEvent.contentOffset.y;
    const delta = y - lastScrollY.current;
    if (y < 12) setCompactTabBar(false);
    else if (delta > 5) setCompactTabBar(true);
    else if (delta < -5) setCompactTabBar(false);
    lastScrollY.current = y;
  };
  const [detail, setDetail] = useState<'messages' | 'membership' | 'profile' | 'coach' | 'security' | 'food' | 'progress' | 'payments' | 'admin' | 'extras' | 'gymModel' | 'community' | 'anatomyLab' | 'specialSpace' | null>(null);
  const [securityReady, setSecurityReady] = useState(false);
  const [securityEnabled, setSecurityEnabled] = useState(false);
  const [pinConfigured, setPinConfigured] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [autoLockEnabled, setAutoLockEnabled] = useState(true);
  const [locked, setLocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const [goodbyeVisible, setGoodbyeVisible] = useState(false);
  const initialSecurityLockDone = useRef(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authGender, setAuthGender] = useState<'male' | 'female'>('male');
  const [busy, setBusy] = useState(false);
  const [workout, setWorkout] = useState<Plan | null>(null);
  const [weeklySchedule, setWeeklySchedule] = useState<{ day_of_week: number; is_rest_day: boolean; workout_name: string }[]>(
    () => Array.from({ length: 7 }, (_, day) => ({ day_of_week: day, is_rest_day: true, workout_name: '' }))
  );
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [workoutLogs, setWorkoutLogs] = useState<{ workout_date: string; status: string; workout_name: string | null }[]>([]);
  const [workoutSaving, setWorkoutSaving] = useState(false);
  const [nutrition, setNutrition] = useState<Plan | null>(null);
  const [membership, setMembership] = useState<any | null>(null);
  const [specialAccess, setSpecialAccess] = useState(false);
  const hasFullAccess = ['coach', 'admin'].includes(profile?.role ?? '') || specialAccess || membership?.status === 'active';
  const [activationCode, setActivationCode] = useState('');
  const [aiInput, setAiInput] = useState('');
  const [aiHistory, setAiHistory] = useState<ChatItem[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [members, setMembers] = useState<Profile[]>([]);
  const [selectedMember, setSelectedMember] = useState<string | null>(null);
  const [checkin, setCheckin] = useState('');
  const [coachPlanType, setCoachPlanType] = useState<'workout' | 'nutrition'>('workout');
  const [coachPlanTitle, setCoachPlanTitle] = useState('');
  const [coachPlanSummary, setCoachPlanSummary] = useState('');
  const [coachPlanContent, setCoachPlanContent] = useState('[{\"day\":\"DAY 01\",\"exercises\":[{\"name\":\"Exercise name\",\"sets\":\"3 × 8–10\"}]}]');
  const [profileName, setProfileName] = useState('');
  const [profileGender, setProfileGender] = useState<'male' | 'female'>('male');
  const [profileAvatarPath, setProfileAvatarPath] = useState('preset:01');
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [accent, setAccent] = useState('#A5F36B');
  const [accentLoaded, setAccentLoaded] = useState(false);
  const t = copy[lang as Lang];
  const rtl = lang === 'ar';
  const currentUserId = session?.user.id ?? (demoMode ? 'demo-member' : null);
  const role = profile?.role ?? 'client';

  useEffect(() => {
    AsyncStorage.getItem('ironx.accent.v1').then(value => {
      const allowed = ['#A5F36B', '#55A8FF', '#FF626B', '#FF9B42', '#B58CFF', '#42D6C5'];
      if (value && allowed.includes(value)) setAccent(value);
    }).catch(() => {}).finally(() => setAccentLoaded(true));
  }, []);

  useEffect(() => {
    C.green = accent;
    C.green2 = accent;
    if (accentLoaded) AsyncStorage.setItem('ironx.accent.v1', accent).catch(() => {});
  }, [accent, accentLoaded]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (locked || goodbyeVisible) return true;
      if (detail) { setDetail(null); return true; }
      if (tab === 'library' && libraryBackHandlerRef.current?.()) return true;
      if (tab !== 'home') { setTab('home'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [detail, tab, locked, goodbyeVisible]);

  useEffect(() => {
    let mounted = true;
    if (!supabase) { setBooting(false); return; }
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setBooting(false);
    }).catch(() => mounted && setBooting(false));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) setSession(nextSession);
    });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let active = true;
    const loadSecurity = async () => {
      try {
        const [pin, enabled, biometric, autoLock, hardware, enrolled, types] = await Promise.all([
          SecureStore.getItemAsync(IRONX_PIN_KEY),
          SecureStore.getItemAsync(IRONX_SECURITY_ENABLED_KEY),
          SecureStore.getItemAsync(IRONX_BIOMETRIC_KEY),
          SecureStore.getItemAsync(IRONX_AUTOLOCK_KEY),
          LocalAuthentication.hasHardwareAsync(),
          LocalAuthentication.isEnrolledAsync(),
          LocalAuthentication.supportedAuthenticationTypesAsync(),
        ]);
        if (!active) return;
        setPinConfigured(Boolean(pin));
        setSecurityEnabled(enabled === 'true' && Boolean(pin));
        setBiometricEnabled(biometric === 'true' && Boolean(pin));
        setAutoLockEnabled(autoLock !== 'false');
        setBiometricAvailable(Boolean(hardware && enrolled && types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)));
      } catch {
        if (active) {
          setPinConfigured(false);
          setSecurityEnabled(false);
          setBiometricEnabled(false);
        }
      } finally {
        if (active) setSecurityReady(true);
      }
    };
    loadSecurity();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!securityReady || initialSecurityLockDone.current || !(session || demoMode)) return;
    initialSecurityLockDone.current = true;
    if (securityEnabled) setLocked(true);
  }, [securityReady, securityEnabled, session, demoMode]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' && securityReady && securityEnabled && autoLockEnabled && (session || demoMode)) {
        setLocked(true);
        setPinInput('');
      }
    });
    return () => subscription.remove();
  }, [securityReady, securityEnabled, autoLockEnabled, session, demoMode]);

  const loadMemberData = useCallback(async () => {
    if (!supabase || !session?.user.id) return;
    const uid = session.user.id;

    const [profileResultWithGender, workoutPlanResult, nutritionPlanResult, scheduleResult, logsResult, trialResult, paidMembershipResult, specialAccessResult] = await Promise.all([
      supabase.from('profiles')
        .select('id,display_name,role,avatar_path,gender')
        .eq('id', uid)
        .maybeSingle(),
      supabase.from('workout_plans')
        .select('id,title,summary,plan,created_at')
        .eq('member_id', uid)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from('nutrition_plans')
        .select('id,title,summary,daily_calories,daily_protein_g,plan,created_at')
        .eq('member_id', uid)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from('ironx_v2_workout_schedule')
        .select('day_of_week,is_rest_day,workout_name')
        .eq('user_id', uid)
        .order('day_of_week'),
      supabase.from('ironx_v2_workout_logs')
        .select('workout_date,status,workout_name')
        .eq('user_id', uid)
        .order('workout_date', { ascending: false })
        .limit(120),
      supabase.from('trial_redemptions')
        .select('id,status,starts_at,expires_at,created_at')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from('ironx_paid_memberships')
        .select('id,plan_code,status,starts_at,ends_at,created_at')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from('ironx_special_access_grants')
        .select('user_id,granted_at')
        .eq('user_id', uid)
        .maybeSingle(),
    ]);
    const profileResult = profileResultWithGender.error && ['PGRST204','42703'].includes(profileResultWithGender.error.code || '')
      ? await supabase.from('profiles').select('id,display_name,role,avatar_path').eq('id', uid).maybeSingle()
      : profileResultWithGender;

    for (const result of [profileResult, workoutPlanResult, nutritionPlanResult, scheduleResult, logsResult, trialResult]) {
      if (result.error) throw result.error;
    }
    // Paid memberships are introduced by a separate additive migration. Keep the core
    // app usable on projects where that migration has not been deployed yet.
    if (paidMembershipResult.error && !['PGRST205','42P01'].includes(paidMembershipResult.error.code || '')) {
      throw paidMembershipResult.error;
    }
    if (specialAccessResult.error && !['PGRST205','42P01'].includes(specialAccessResult.error.code || '')) {
      throw specialAccessResult.error;
    }
    setSpecialAccess(Boolean(specialAccessResult.data?.user_id));

    const p = profileResult.data;
    if (p) {
      setProfile({
        id: p.id,
        display_name: p.display_name || '',
        role: p.role,
        gender: ('gender' in p && p.gender === 'female') ? 'female' : 'male',
      } as Profile);
      setProfileGender(('gender' in p && p.gender === 'female') ? 'female' : 'male');
      setProfileName(p.display_name || '');
      setProfileAvatarPath(p.avatar_path || 'preset:01');

      if (p.avatar_path && !String(p.avatar_path).startsWith('preset:')) {
        const { data: signed } = await supabase.storage
          .from('profile-avatars')
          .createSignedUrl(p.avatar_path, 3600);
        setProfileAvatarUrl(signed?.signedUrl || null);
      } else {
        setProfileAvatarUrl(null);
      }
    }

    const paidMembership = paidMembershipResult.data;
    const trial = trialResult.data;
    setMembership(paidMembership ? {
      id: paidMembership.id,
      plan_code: paidMembership.plan_code,
      status: new Date(paidMembership.ends_at).getTime() <= Date.now() ? 'expired' : paidMembership.status,
      starts_at: paidMembership.starts_at,
      ends_at: paidMembership.ends_at,
    } : trial ? {
      id: trial.id,
      plan_code: 'TRIAL',
      status: new Date(trial.expires_at).getTime() <= Date.now() ? 'expired' : trial.status,
      starts_at: trial.starts_at,
      ends_at: trial.expires_at,
    } : null);

    setWorkoutLogs(logsResult.data || []);

    const savedSchedule = scheduleResult.data || [];
    setWeeklySchedule(Array.from({ length: 7 }, (_, day) => {
      const row = savedSchedule.find((item: any) => Number(item.day_of_week) === day);
      return row
        ? { day_of_week: day, is_rest_day: Boolean(row.is_rest_day), workout_name: row.workout_name || '' }
        : { day_of_week: day, is_rest_day: true, workout_name: '' };
    }));

    const wp = workoutPlanResult.data;
    setWorkout(wp ? {
      id: String(wp.id),
      title: wp.title || 'Workout plan',
      summary: wp.summary || '',
      plan: Array.isArray(wp.plan) ? wp.plan : [],
      created_at: wp.created_at,
    } : null);

    const np = nutritionPlanResult.data;
    setNutrition(np ? {
      id: String(np.id),
      title: np.title || 'Nutrition plan',
      summary: np.summary || '',
      daily_calories: np.daily_calories,
      daily_protein_g: np.daily_protein_g,
      plan: Array.isArray(np.plan) ? np.plan : [],
      created_at: np.created_at,
    } : null);

  }, [session?.user.id]);

  useEffect(() => { loadMemberData().catch((error) => console.error('[IRONX] loadMemberData failed:', error)); }, [loadMemberData]);

  const toggleScheduleDay = (day: number) => {
    setWeeklySchedule(current => current.map(item =>
      item.day_of_week === day ? { ...item, is_rest_day: !item.is_rest_day } : item
    ));
  };

  const saveWeeklySchedule = async () => {
    const uid = session?.user.id;
    if (!supabase || !uid || demoMode) {
      Alert.alert('IRONX', lang === 'ar' ? 'سجّل الدخول لحفظ جدولك.' : 'Sign in to save your schedule.');
      return;
    }

    setScheduleSaving(true);
    try {
      const rows = weeklySchedule.map(item => ({
        user_id: uid,
        day_of_week: item.day_of_week,
        is_rest_day: item.is_rest_day,
        workout_name: item.is_rest_day ? null : (lang === 'ar' ? 'تمرين' : 'Training'),
      }));
      const { error } = await supabase
        .from('ironx_v2_workout_schedule')
        .upsert(rows, { onConflict: 'user_id,day_of_week' });
      if (error) throw error;
      Alert.alert('IRONX', lang === 'ar' ? 'تم حفظ جدول الأسبوع.' : 'Weekly schedule saved.');
    } catch (e: any) {
      Alert.alert('Save failed', e?.message || 'Could not save your schedule.');
    } finally {
      setScheduleSaving(false);
    }
  };

  const finishWorkout = async (payload: {
    workoutName: string;
    durationMinutes: number;
    notes: string;
    sets: {
      exerciseName: string;
      exerciseOrder: number;
      setNumber: number;
      weightKg: number | null;
      reps: number;
    }[];
  }) => {
    const uid = session?.user.id;

    if (!supabase || !uid || demoMode) {
      Alert.alert(
        'IRONX',
        lang === 'ar'
          ? 'سجّل الدخول بحسابك الحقيقي لحفظ سجل التمرين.'
          : 'Sign in to save your workout history.'
      );
      return false;
    }

    setWorkoutSaving(true);
    try {
      const now = new Date();
      const workoutDate = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0'),
      ].join('-');

      const { data: result, error } = await supabase.rpc(
        'ironx_complete_workout',
        {
          p_workout_date: workoutDate,
          p_workout_name: payload.workoutName,
          p_duration_minutes: payload.durationMinutes,
          p_notes: payload.notes || null,
          p_sets: payload.sets.map(item => ({
            exerciseName: item.exerciseName,
            exerciseOrder: item.exerciseOrder,
            setNumber: item.setNumber,
            weightKg: item.weightKg,
            reps: item.reps,
          })),
        }
      );

      if (error) throw error;
      if (!result?.ok || !result?.id) {
        throw new Error('Workout completion was not confirmed.');
      }

      const data = {
        id: result.id,
        workout_date: result.workout_date,
        status: result.status,
        workout_name: result.workout_name,
      };

      setWorkoutLogs(current => [data, ...current].slice(0, 30));
      Alert.alert(
        'IRONX',
        lang === 'ar' ? 'تم حفظ التمرين بنجاح.' : 'Workout saved successfully.'
      );
      return true;
    } catch (e: any) {
      Alert.alert(
        'Save failed',
        e?.message || 'Could not save this workout.'
      );
      return false;
    } finally {
      setWorkoutSaving(false);
    }
  };

  const saveSecurityPin = async () => {
    if (!/^\d{6}$/.test(newPin)) {
      Alert.alert('IRONX Security', lang === 'ar' ? 'الـ PIN لازم يكون 6 أرقام.' : 'Your PIN must contain exactly 6 digits.');
      return;
    }
    if (newPin !== confirmPin) {
      Alert.alert('IRONX Security', lang === 'ar' ? 'الرقمان مش متطابقين.' : 'The PIN entries do not match.');
      return;
    }
    try {
      await SecureStore.setItemAsync(IRONX_PIN_KEY, newPin);
      await SecureStore.setItemAsync(IRONX_SECURITY_ENABLED_KEY, 'true');
      setPinConfigured(true);
      setSecurityEnabled(true);
      setNewPin('');
      setConfirmPin('');
      setLocked(false);
      Alert.alert('IRONX Security', lang === 'ar' ? 'تم حفظ PIN وتفعيل قفل التطبيق.' : 'PIN saved and app lock enabled.');
    } catch {
      Alert.alert('IRONX Security', lang === 'ar' ? 'تعذر حفظ PIN في التخزين الآمن.' : 'Could not save the PIN in secure storage.');
    }
  };

  const setBiometricLock = async (enabled: boolean) => {
    if (!enabled) {
      await SecureStore.setItemAsync(IRONX_BIOMETRIC_KEY, 'false');
      setBiometricEnabled(false);
      return;
    }
    if (!biometricAvailable) {
      Alert.alert('IRONX Security', lang === 'ar' ? 'الجهاز لا يحتوي على بصمة أو تعرف حيوي مُعدّ.' : 'No enrolled biometric method is available on this device.');
      return;
    }
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: lang === 'ar' ? 'تأكيد تفعيل البصمة' : 'Confirm biometric unlock',
      cancelLabel: lang === 'ar' ? 'إلغاء' : 'Cancel',
      disableDeviceFallback: true,
    });
    if (result.success) {
      await SecureStore.setItemAsync(IRONX_BIOMETRIC_KEY, 'true');
      setBiometricEnabled(true);
    }
  };

  const setAutoLock = async (enabled: boolean) => {
    await SecureStore.setItemAsync(IRONX_AUTOLOCK_KEY, enabled ? 'true' : 'false');
    setAutoLockEnabled(enabled);
  };

  const unlockWithPin = async () => {
    if (!/^\d{6}$/.test(pinInput)) {
      Alert.alert('IRONX', lang === 'ar' ? 'اكتب PIN من 6 أرقام.' : 'Enter your 6-digit PIN.');
      return;
    }
    try {
      const savedPin = await SecureStore.getItemAsync(IRONX_PIN_KEY);
      if (savedPin && savedPin === pinInput) {
        setLocked(false);
        setPinInput('');
      } else {
        setPinInput('');
        Alert.alert('IRONX', lang === 'ar' ? 'PIN غير صحيح.' : 'Incorrect PIN.');
      }
    } catch {
      Alert.alert('IRONX', lang === 'ar' ? 'تعذر التحقق من PIN.' : 'Could not verify the PIN.');
    }
  };

  const unlockWithBiometrics = useCallback(async () => {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: lang === 'ar' ? 'افتح IRONX بالبصمة' : 'Unlock IRONX with fingerprint',
      cancelLabel: lang === 'ar' ? 'استخدام PIN' : 'Use PIN',
      disableDeviceFallback: true,
      biometricsSecurityLevel: 'strong',
    });
    if (result.success) {
      setLocked(false);
      setPinInput('');
    }
  }, [lang]);

  const biometricAttemptedForLock = useRef(false);

  useEffect(() => {
    if (!locked) {
      biometricAttemptedForLock.current = false;
      return;
    }
    if (!biometricEnabled || !biometricAvailable || biometricAttemptedForLock.current) return;

    biometricAttemptedForLock.current = true;
    unlockWithBiometrics().catch(() => {});
  }, [locked, biometricEnabled, biometricAvailable, unlockWithBiometrics]);

  const disableSecurity = async () => {
    try {
      await SecureStore.deleteItemAsync(IRONX_PIN_KEY);
      await SecureStore.deleteItemAsync(IRONX_SECURITY_ENABLED_KEY);
      await SecureStore.deleteItemAsync(IRONX_BIOMETRIC_KEY);
      setPinConfigured(false);
      setSecurityEnabled(false);
      setBiometricEnabled(false);
      setLocked(false);
      setNewPin('');
      setConfirmPin('');
    } catch {
      Alert.alert('IRONX Security', lang === 'ar' ? 'تعذر إيقاف القفل.' : 'Could not disable app lock.');
    }
  };

  const signInOrUp = async () => {
    if (!supabase) {
      return { ok: false, message: lang === 'ar' ? 'خدمة تسجيل الدخول غير متاحة حاليًا.' : 'Sign-in is currently unavailable.' };
    }

    setBusy(true);
    try {
      if (authMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword
        });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
          options: { data: { display_name: authName.trim(), gender: authGender } }
        });
        if (error) throw error;

        if (!data.session) {
          return {
            ok: true,
            notice: lang === 'ar'
              ? 'تم إنشاء الحساب. راجع بريدك الإلكتروني لتأكيده قبل تسجيل الدخول.'
              : 'Account created. Check your email to confirm it before signing in.'
          };
        }
      }

      return { ok: true };
    } catch (e: any) {
      const message = String(e?.message || '').toLowerCase();
      let friendlyMessage = lang === 'ar'
        ? 'حصلت مشكلة أثناء تسجيل الدخول. حاول مرة تانية.'
        : 'Something went wrong. Please try again.';

      if (message.includes('invalid login credentials') ||
          message.includes('invalid email or password') ||
          message.includes('user not found')) {
        friendlyMessage = lang === 'ar'
          ? 'الإيميل أو كلمة المرور غير صحيحة.'
          : 'Email or password is incorrect.';
      } else if (message.includes('email not confirmed')) {
        friendlyMessage = lang === 'ar'
          ? 'أكد بريدك الإلكتروني الأول، وبعدها جرّب تسجيل الدخول.'
          : 'Please confirm your email before signing in.';
      } else if (message.includes('fetch') ||
                 message.includes('network') ||
                 message.includes('timeout')) {
        friendlyMessage = lang === 'ar'
          ? 'مفيش اتصال بالخادم. اتأكد من الإنترنت وحاول تاني.'
          : 'Could not connect. Check your internet and try again.';
      }

      return { ok: false, message: friendlyMessage };
    } finally {
      setBusy(false);
    }
  };

  const enterDemo = () => {
    setDemoMode(true);
    setProfile({ id: 'demo-member', display_name: 'IRONX Member', preferred_language: lang, role: 'client' });
    setWorkout(demoWorkout); setNutrition(demoNutrition); setMembership({ plan_code: '3ANTEL ALMA7ALA', status: 'preview', ends_at: null });
    setTab('home');
  };

  const signOut = async () => {
    try {
      if (demoMode) {
        setDemoMode(false); setProfile(null); setWorkout(null); setNutrition(null); setMembership(null);
      } else if (supabase) {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      }
      setMembership(null);
      setDetail(null); setTab('home');
      setSpecialAccess(false); setSession(null);
      setLocked(false); setGoodbyeVisible(true);
    } catch (e: any) {
      Alert.alert('Sign out failed', e?.message || 'Could not sign out. Try again.');
    }
  };

  const loadMessages = useCallback(async (memberId?: string) => {
    if (!supabase || !currentUserId || demoMode) {
      setMessages([]);
      return;
    }

    let otherUserId = memberId;

    if (role !== 'coach' && role !== 'admin') {
      const { data: assignment, error: assignmentError } = await supabase
        .from('ironx_coach_clients')
        .select('coach_id')
        .eq('client_id', currentUserId)
        .eq('is_active', true)
        .maybeSingle();

      if (assignmentError) throw assignmentError;
      otherUserId = assignment?.coach_id;
    }

    if (!otherUserId) {
      setMessages([]);
      return;
    }

    const { data, error } = await supabase
      .from('coach_messages')
      .select('id,sender_id,receiver_id,message,created_at')
      .or(`and(sender_id.eq.${currentUserId},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${currentUserId})`)
      .order('created_at', { ascending: true })
      .limit(100);

    if (error) throw error;

    setMessages((data || []).map((item: any) => ({
      ...item,
      is_mine: item.sender_id === currentUserId,
    })));
  }, [currentUserId, demoMode, role]);

  const loadMembers = useCallback(async () => {
    if (!supabase || !['coach', 'admin'].includes(role) || !currentUserId) return;

    let clientIds: string[] = [];

    if (role === 'coach') {
      const { data: assignments, error: assignmentError } = await supabase
        .from('ironx_coach_clients')
        .select('client_id')
        .eq('coach_id', currentUserId)
        .eq('is_active', true);

      if (assignmentError) throw assignmentError;
      clientIds = (assignments || []).map((item: any) => item.client_id);

      if (!clientIds.length) {
        setMembers([]);
        return;
      }
    }

    let query = supabase.from('profiles')
      .select('id,display_name,role')
      .eq('role', 'client')
      .order('display_name');

    if (role === 'coach') query = query.in('id', clientIds);

    const { data, error } = await query;
    if (error) throw error;

    setMembers((data || []).map((m: any) => ({
      id: m.id,
      display_name: m.display_name || 'Member',
      role: m.role,
    })) as Profile[]);
  }, [currentUserId, role]);

  useEffect(() => {
    if (detail !== 'profile' || !supabase || !profileAvatarPath || profileAvatarPath.startsWith('preset:')) return;
    let active = true;
    supabase.storage.from('profile-avatars').createSignedUrl(profileAvatarPath, 3600)
      .then(({ data }) => { if (active) setProfileAvatarUrl(data?.signedUrl || null); });
    return () => { active = false; };
  }, [detail, profileAvatarPath]);

  useEffect(() => { if (detail === 'messages') loadMessages().catch(() => {}); }, [detail, loadMessages]);
  useEffect(() => { if (detail === 'coach' && selectedMember) loadMessages(selectedMember).catch(() => {}); }, [detail, selectedMember, loadMessages]);
  useEffect(() => { if (detail === 'coach') loadMembers().catch(() => {}); }, [detail, loadMembers]);

  const sendCoachMessage = async () => {
    const body = messageInput.trim().slice(0, 2000);
    if (!body) return;

    if (!supabase || !currentUserId || demoMode) {
      Alert.alert('Connect Supabase', t.notConfigured);
      return;
    }

    const isCoach = role === 'coach' || role === 'admin';
    let receiverId = isCoach ? selectedMember : null;

    if (isCoach && !receiverId) {
      Alert.alert('Select member', t.chooseMember);
      return;
    }

    setBusy(true);
    try {
      if (!isCoach) {
        const { data: assignment, error: assignmentError } = await supabase
          .from('ironx_coach_clients')
          .select('coach_id')
          .eq('client_id', currentUserId)
          .eq('is_active', true)
          .maybeSingle();

        if (assignmentError) throw assignmentError;
        if (!assignment?.coach_id) {
          throw new Error('No coach is assigned to this account yet.');
        }
        receiverId = assignment.coach_id;
      }

      const { error } = await supabase.from('coach_messages').insert({
        sender_id: currentUserId,
        receiver_id: receiverId,
        message: body,
      });

      if (error) throw error;

      setMessageInput('');
      await loadMessages(receiverId || undefined);
    } catch (e: any) {
      Alert.alert('Message not sent', e?.message || 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const askAI = async () => {
    const message = aiInput.trim();
    if (!message) return;
    if (!supabase || !session || demoMode) {
      setAiHistory((old) => [...old, { role: 'user', text: message }, { role: 'model', text: 'AI preview is connected to the screen, but live answers require a signed-in account, the Supabase ai-coach Edge Function, and a server-side GEMINI_API_KEY.' }]);
      setAiInput(''); return;
    }
    setAiHistory((old) => [...old, { role: 'user', text: message }]); setAiInput(''); setBusy(true);
    try {
      const history = aiHistory.map((item) => ({ role: item.role, text: item.text }));
      const { data, error } = await supabase.functions.invoke('ai-coach', { body: { message, history } });
      if (error) throw error;
      if (!data?.answer) throw new Error(data?.error || 'No answer returned.');
      setAiHistory((old) => [...old, { role: 'model', text: data.answer }]);
    } catch (e: any) { setAiHistory((old) => [...old, { role: 'model', text: e?.message || 'AI is unavailable. Check the Edge Function setup.' }]); }
    finally { setBusy(false); }
  };

  const redeemCode = async () => {
    if (!activationCode.trim()) { Alert.alert('Code required', 'Enter the code your coach provided.'); return; }
    if (!supabase || !session || demoMode) { Alert.alert('Preview mode', 'Connect a real account and Supabase project to redeem a code.'); return; }
    setBusy(true);
    try {
      const submittedCode = activationCode.trim();
      const isSpecialCode = /^IXS-[0-9A-F]{24}$/i.test(submittedCode);
      const isPaidCode = /^IX-[0-9A-F]{24}$/i.test(submittedCode);
      const { data, error } = isSpecialCode
        ? await supabase.rpc('ironx_redeem_special_access_code', { p_code: submittedCode })
        : isPaidCode
          ? await supabase.rpc('ironx_redeem_paid_activation_code', { p_code: submittedCode })
          : await supabase.rpc('redeem_ironx_trial_code', { p_code: submittedCode });
      if (error?.code === 'PGRST202' && isPaidCode) throw new Error(lang === 'ar' ? 'نظام تفعيل الباقات المدفوعة لسه محتاج Migration قاعدة البيانات.' : 'Paid activation requires the pending database migration.');
      if (error?.code === 'PGRST202' && isSpecialCode) throw new Error(lang === 'ar' ? 'ميزة الوصول الكامل لسه محتاجة تحديث قاعدة البيانات.' : 'Special full access needs the pending database migration.');
      if (error) throw error;
      if (!data?.ok) {
        Alert.alert('Activation failed', data?.message || 'Check the code and try again.');
        return;
      }
      setActivationCode('');
      await loadMemberData();
      // Membership activated or special full-access grant refreshed.
      if (isSpecialCode) {
        Alert.alert(lang === 'ar' ? 'تم فتح IRONX بالكامل' : 'IRONX fully unlocked', lang === 'ar' ? 'كل المميزات المقفولة اتفتحت، ومعاها المساحة الشخصية الحصرية.' : 'All locked app features and your exclusive Personal Space are now unlocked.');
      } else {
        Alert.alert('Membership activated', `${data?.plan_code || 'TRIAL'} · ${data?.duration_days || 0} days.`);
      }
    } catch (e: any) { Alert.alert('Activation failed', e?.message || 'Check the code and try again.'); }
    finally { setBusy(false); }
  };

  const chooseProfilePhoto = async () => {
    if (!supabase || !session || demoMode) {
      Alert.alert('Supabase', lang === 'ar' ? 'اربط حسابك الحقيقي الأول عشان تحفظ صورة الحساب.' : 'Connect your account before saving a profile photo.');
      return;
    }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission needed', 'Allow photo library access to choose a profile image.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
    if (result.canceled || !result.assets?.[0]) return;
    try {
      const asset = result.assets[0];
      const response = await fetch(asset.uri);
      const bytes = await response.arrayBuffer();
      const ext = (asset.mimeType || 'image/jpeg').includes('png') ? 'png' : 'jpg';
      const path = `${session.user.id}/avatar-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('profile-avatars').upload(path, bytes, { contentType: ext === 'png' ? 'image/png' : 'image/jpeg', upsert: true });
      if (error) throw error;
      setProfileAvatarPath(path);
      const { data } = await supabase.storage.from('profile-avatars').createSignedUrl(path, 3600);
      setProfileAvatarUrl(data?.signedUrl || asset.uri);
    } catch (e: any) { Alert.alert('Avatar upload failed', e?.message || 'Try again.'); }
  };

  const saveProfile = async () => {
    if (!supabase || !session || demoMode) {
      Alert.alert('Preview mode', t.notConfigured);
      return;
    }

    setBusy(true);
    try {
      let { error } = await supabase.from('profiles')
        .update({ display_name: profileName.trim(), avatar_path: profileAvatarPath, gender: profileGender })
        .eq('id', session.user.id);
      if (error && ['PGRST204','42703'].includes(error.code || '')) {
        const fallback = await supabase.from('profiles')
          .update({ display_name: profileName.trim(), avatar_path: profileAvatarPath })
          .eq('id', session.user.id);
        error = fallback.error;
      }
      if (error) throw error;

      await loadMemberData();
      Alert.alert('Saved', 'Your profile has been updated.');
    } catch (e: any) {
      Alert.alert('Could not save', e?.message || 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const saveCoachPlan = async () => {
    if (!supabase || !currentUserId || demoMode || !selectedMember) {
      Alert.alert('Select a member', 'Choose a member and use a connected coach account.');
      return;
    }
    if (!coachPlanTitle.trim()) {
      Alert.alert('Plan title required', 'Add a title before assigning the plan.');
      return;
    }

    setBusy(true);
    try {
      const items = JSON.parse(coachPlanContent);
      if (!Array.isArray(items) || items.length === 0) {
        throw new Error('Plan content must be a non-empty JSON array.');
      }

      if (coachPlanType === 'workout') {
        const normalized = items.map((day: any, index: number) => {
          if (!day || typeof day !== 'object' || Array.isArray(day)) {
            throw new Error(`Invalid workout day at position ${index + 1}.`);
          }
          if (!Array.isArray(day.exercises) || day.exercises.length === 0) {
            throw new Error(`Add at least one exercise to day ${index + 1}.`);
          }
          return {
            ...day,
            day: String(day.day || `DAY ${String(index + 1).padStart(2, '0')}`),
            exercises: day.exercises.map((exercise: any) => {
              const name = String(exercise?.name || '').trim();
              if (!name) throw new Error('Every exercise needs a name.');
              return { ...exercise, name, sets: String(exercise.sets || '') };
            }),
          };
        });

        const { error } = await supabase.from('workout_plans').insert({
          member_id: selectedMember,
          coach_id: currentUserId,
          title: coachPlanTitle.trim(),
          summary: coachPlanSummary.trim(),
          plan: normalized,
          is_active: true,
        });
        if (error) throw error;
      } else {
        const normalized = items.map((meal: any, index: number) => {
          if (!meal || typeof meal !== 'object' || Array.isArray(meal)) {
            throw new Error(`Invalid nutrition item at position ${index + 1}.`);
          }
          return {
            ...meal,
            meal: String(meal.meal || `MEAL ${String(index + 1).padStart(2, '0')}`),
            name: String(meal.name || meal.title || 'Meal'),
            note: String(meal.note || meal.notes || ''),
          };
        });

        const { error } = await supabase.from('nutrition_plans').insert({
          member_id: selectedMember,
          coach_id: currentUserId,
          title: coachPlanTitle.trim(),
          summary: coachPlanSummary.trim(),
          daily_calories: null,
          daily_protein_g: null,
          plan: normalized,
          is_active: true,
        });
        if (error) throw error;
      }

      setCoachPlanTitle('');
      setCoachPlanSummary('');
      Alert.alert('Plan assigned', 'The plan has been saved to the member account.');
    } catch (e: any) {
      Alert.alert('Could not assign plan', e?.message || 'Check coach permissions and try again.');
    } finally {
      setBusy(false);
    }
  };

  const saveCheckin = async () => {
    const targetMemberId = (role === 'coach' || role === 'admin')
      ? selectedMember : currentUserId;

    if (!supabase || !currentUserId || demoMode || !targetMemberId) {
      Alert.alert('Select a member', 'Sign in and select a member first.');
      return;
    }
    if (!checkin.trim()) {
      Alert.alert('Add a note', 'Write a short progress note first.');
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.from('progress_checkins').insert({
        member_id: targetMemberId,
        created_by: currentUserId,
        note: checkin.trim(),
      });
      if (error) throw error;

      setCheckin('');
      Alert.alert('Saved', 'Your check-in has been recorded.');
    } catch (e: any) {
      Alert.alert('Could not save', e?.message || 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const exportPlan = async (plan: Plan | null, title: string) => {
    if (!plan) { Alert.alert('No plan', t.noPlan); return; }
    try {
      const kind = /nutrition/i.test(title) ? 'nutrition' : 'workout';
      const html = renderPlanPdfHtml(plan, kind, lang, accent);
      const file = await Print.printToFileAsync({ html, width: 595, height: 842, margins: { left: 34, right: 34, top: 38, bottom: 38 } });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: 'Share IRONX plan' });
      else Alert.alert('PDF created', file.uri);
    } catch (e: any) { Alert.alert('PDF export failed', e?.message || 'Could not create the PDF.'); }
  };

  const openWhatsApp = async (message: string) => {
    const url = `https://wa.me/201112492372?text=${encodeURIComponent(message)}`;
    try { await Linking.openURL(url); } catch { Alert.alert('WhatsApp', 'Could not open WhatsApp on this device.'); }
  };

  const isSignedIn = Boolean(session || demoMode);
  if (booting || !securityReady) return <View style={s.loading}><ActivityIndicator color={C.green} size="large" /><Text style={s.muted}>IRONX · Initializing</Text></View>;
  if (goodbyeVisible) return <WelcomeGoodbyeScreen lang={lang} mode="goodbye" onContinue={() => setGoodbyeVisible(false)} />;
  if (!isSignedIn) {
    return <AuthScreen lang={lang} setLang={setLang} authMode={authMode} setAuthMode={setAuthMode} authName={authName} setAuthName={setAuthName} authEmail={authEmail} setAuthEmail={setAuthEmail} authPassword={authPassword} setAuthPassword={setAuthPassword} authGender={authGender} setAuthGender={setAuthGender} onSubmit={signInOrUp} onDemo={enterDemo} busy={busy} />;
  }

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} translucent={false} />
      <View style={s.appHeader}>
        <View style={s.brandRow}><View style={s.brandMark}><Text style={s.brandMarkText}>X</Text></View><View><Text style={s.brand}>IRON<Text style={{ color: C.green }}>X</Text></Text><Text style={s.brandSub}>COACHING SYSTEM</Text></View></View>
        <Pressable onPress={() => setLang(lang === 'en' ? 'ar' : 'en')} style={s.langButton}><Text style={s.langButtonText}>{lang === 'en' ? 'عربي' : 'EN'}</Text></Pressable>
      </View>
      {detail ? (
        <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" onScroll={handleMainScroll} scrollEventThrottle={16}>
          <Pressable onPress={() => setDetail(null)} style={s.backButton}><Text style={s.backText}>‹  {t.back}</Text></Pressable>
          {detail === 'membership' && <MembershipScreen lang={lang} membership={membership} specialAccess={specialAccess} memberName={profile?.display_name || 'IRONX Member'} memberId={currentUserId} code={activationCode} setCode={setActivationCode} onRedeem={redeemCode} onWhatsApp={openWhatsApp} busy={busy} />}
          {detail === 'profile' && <ProfileScreen lang={lang} name={profileName} setName={setProfileName} gender={profileGender} setGender={setProfileGender} avatarPath={profileAvatarPath} avatarUrl={profileAvatarUrl} setAvatarPath={(value: string) => { setProfileAvatarPath(value); setProfileAvatarUrl(null); }} choosePhoto={chooseProfilePhoto} accent={accent} setAccent={setAccent} save={saveProfile} signOut={signOut} busy={busy} />}
          {detail === 'messages' && <MessagesScreen lang={lang} role={role} messages={messages} input={messageInput} setInput={setMessageInput} send={sendCoachMessage} busy={busy} />}
          {detail === 'coach' && <CoachScreen supabase={supabase} userId={currentUserId} lang={lang} members={members} selectedMember={selectedMember} setSelectedMember={(id: string) => { setSelectedMember(id); loadMessages(id).catch(() => {}); }} messages={messages} input={messageInput} setInput={setMessageInput} send={sendCoachMessage} checkin={checkin} setCheckin={setCheckin} saveCheckin={saveCheckin} planType={coachPlanType} setPlanType={(type: 'workout' | 'nutrition') => { setCoachPlanType(type); setCoachPlanContent(type === 'workout' ? '[{\"day\":\"DAY 01\",\"exercises\":[{\"name\":\"Exercise name\",\"sets\":\"3 × 8–10\"}]}]' : '[{\"meal\":\"MEAL 01\",\"name\":\"Meal name\",\"note\":\"Meal notes\"}]'); }} planTitle={coachPlanTitle} setPlanTitle={setCoachPlanTitle} planSummary={coachPlanSummary} setPlanSummary={setCoachPlanSummary} planContent={coachPlanContent} setPlanContent={setCoachPlanContent} savePlan={saveCoachPlan} busy={busy} />}
          {detail === 'security' && <SecurityScreen lang={lang} pinConfigured={pinConfigured} securityEnabled={securityEnabled} biometricAvailable={biometricAvailable} biometricEnabled={biometricEnabled} autoLockEnabled={autoLockEnabled} newPin={newPin} setNewPin={setNewPin} confirmPin={confirmPin} setConfirmPin={setConfirmPin} savePin={saveSecurityPin} setBiometric={setBiometricLock} setAutoLock={setAutoLock} disableSecurity={disableSecurity} />}
          {detail === 'food' && <FoodLogScreen supabase={supabase} userId={currentUserId} lang={lang} demoMode={demoMode} role={role} />}
          {detail === 'extras' && <MemberExtrasScreen lang={lang} userId={currentUserId} supabase={supabase} demoMode={demoMode} />}
          {detail === 'gymModel' && <GymModelScreen supabase={supabase} userId={currentUserId} name={profile?.display_name || 'Member'} gender={profile?.gender || 'male'} lang={lang} demoMode={demoMode} />}
          {detail === 'anatomyLab' && <AnatomyLabScreen lang={lang} />}
          {detail === 'specialSpace' && specialAccess && <SpecialSpaceScreen supabase={supabase} userId={currentUserId} lang={lang} demoMode={demoMode} />}
          {detail === 'community' && <CommunityHubScreen lang={lang} userId={currentUserId} role={role} name={profile?.display_name || 'IRONX Member'} supabase={supabase} demoMode={demoMode} />}
          {detail === 'progress' && (hasFullAccess ? <ProgressPhotosScreen supabase={supabase} userId={currentUserId} lang={lang} demoMode={demoMode} role={role} /> : <FeatureLockedScreen lang={lang} onOpenMembership={() => setDetail('membership')} />)}
          {detail === 'payments' && <PaymentsScreen supabase={supabase} userId={currentUserId} lang={lang} demoMode={demoMode} role={role} />}
          {detail === 'admin' && <AdminToolsScreen supabase={supabase} userId={currentUserId} lang={lang} demoMode={demoMode} role={role} />}
        </ScrollView>
      ) : (
        <>
          <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" onScroll={handleMainScroll} scrollEventThrottle={16}>
            {tab === 'home' && <HomeScreen lang={lang} name={profile?.display_name || 'Member'} workout={workout} nutrition={nutrition} membership={membership} specialAccess={specialAccess} weeklySchedule={weeklySchedule} workoutLogs={workoutLogs} go={setTab} openDetail={setDetail} />}
            {tab === 'training' && <PlanScreen lang={lang} title={t.trainingCard} plan={workout} empty={t.noPlan} exportPlan={() => exportPlan(workout, 'Training plan')} schedule={weeklySchedule} onToggleScheduleDay={toggleScheduleDay} onSaveSchedule={saveWeeklySchedule} scheduleSaving={scheduleSaving} onFinishWorkout={finishWorkout} workoutSaving={workoutSaving} />}
            {tab === 'library' && <LibraryScreen lang={lang} userId={currentUserId} demoMode={demoMode} onBackHandlerReady={(handler: () => boolean) => { libraryBackHandlerRef.current = handler; }} />}
            {tab === 'nutrition' && <NutritionScreen lang={lang} plan={nutrition} empty={t.noPlan} exportPlan={() => exportPlan(nutrition, 'Nutrition plan')} supabase={supabase} userId={currentUserId} demoMode={demoMode} />}
            {tab === 'ai' && (hasFullAccess ? <AIScreen lang={lang} history={aiHistory} input={aiInput} setInput={setAiInput} send={askAI} busy={busy} /> : <FeatureLockedScreen lang={lang} onOpenMembership={() => setDetail('membership')} />)}
            {tab === 'more' && <MoreScreen lang={lang} role={role} specialAccess={specialAccess} openDetail={setDetail} signOut={signOut} />}
          </ScrollView>
          <FloatingTabBar lang={lang} tab={tab} setTab={setTab} labels={t} compact={compactTabBar} />
        </>
      )}
      {locked && securityEnabled && <LockScreen lang={lang} pinInput={pinInput} setPinInput={setPinInput} unlockWithPin={unlockWithPin} unlockWithBiometrics={unlockWithBiometrics} biometricAvailable={biometricAvailable} biometricEnabled={biometricEnabled} />}
      {demoMode && <View style={s.demoRibbon}><Text style={s.demoRibbonText}>PREVIEW MODE · CLOUD DATA IS OFF</Text></View>}
    </SafeAreaView>
  );
}

function FloatingTabBar({ lang, tab, setTab, labels, compact }: any) {
  const rtl = lang === 'ar';
  const tabs: Tab[] = ['home', 'training', 'library', 'nutrition', 'ai', 'more'];

  const icons: Record<Tab, string> = {
    home: '⌂',
    training: '↗',
    library: '▤',
    nutrition: '◈',
    ai: '✳',
    more: '•••',
  };

  const visualIndex = rtl ? tabs.length - 1 - tabs.indexOf(tab) : tabs.indexOf(tab);
  const [barWidth, setBarWidth] = useState(0);
  const [lensActive, setLensActive] = useState(false);
  const [previewTab, setPreviewTab] = useState<Tab>(tab);

  const activePosition = useRef(new Animated.Value(visualIndex)).current;
  const compactProgress = useRef(new Animated.Value(compact ? 1 : 0)).current;

  const lensActiveRef = useRef(false);
  const lensStartPageX = useRef(0);
  const lensStartVisual = useRef(visualIndex);
  const previewTabRef = useRef<Tab>(tab);
  const itemWidthRef = useRef(0);

  const lensGestureRef = useRef(false);
  const tabsRef = useRef(tabs);
  const rtlRef = useRef(rtl);
  const setTabRef = useRef(setTab);

  tabsRef.current = tabs;
  rtlRef.current = rtl;
  setTabRef.current = setTab;

  const beginLens = (key: Tab, event: any) => {
    lensGestureRef.current = true;
    const index = tabs.indexOf(key);
    const visual = rtl ? tabs.length - 1 - index : index;

    lensActiveRef.current = true;
    lensStartPageX.current = event?.nativeEvent?.pageX ?? 0;
    lensStartVisual.current = visual;
    previewTabRef.current = key;

    setPreviewTab(key);
    setLensActive(true);
    activePosition.setValue(visual);
  };

  const finishLens = () => {
    if (!lensActiveRef.current) return;

    const selected = previewTabRef.current;
    lensActiveRef.current = false;
    setLensActive(false);
    setTabRef.current(selected);
  };

  const moveLens = (pageX: number) => {
    if (!lensActiveRef.current || itemWidthRef.current <= 0) return;

    const deltaX = pageX - lensStartPageX.current;
    const movement = Math.round(deltaX / itemWidthRef.current);
    const visual = Math.max(
      0,
      Math.min(tabsRef.current.length - 1, lensStartVisual.current + movement)
    );

    const index = rtlRef.current
      ? tabsRef.current.length - 1 - visual
      : visual;
    const nextTab = tabsRef.current[index];

    activePosition.setValue(visual);

    if (nextTab !== previewTabRef.current) {
      previewTabRef.current = nextTab;
      setPreviewTab(nextTab);
      setTabRef.current(nextTab);
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: () => lensActiveRef.current,
      onPanResponderTerminationRequest: () => false,

      onPanResponderGrant: () => {},

      onPanResponderMove: (_, gesture) => {
        if (!lensActiveRef.current || itemWidthRef.current <= 0) return;

        const deltaX = gesture.moveX - lensStartPageX.current;
        const movement = Math.round(deltaX / itemWidthRef.current);

        const visual = Math.max(
          0,
          Math.min(tabsRef.current.length - 1, lensStartVisual.current + movement)
        );

        const index = rtlRef.current
          ? tabsRef.current.length - 1 - visual
          : visual;

        const nextTab = tabsRef.current[index];

        activePosition.setValue(visual);

        if (nextTab !== previewTabRef.current) {
          previewTabRef.current = nextTab;
          setPreviewTab(nextTab);
          setTabRef.current(nextTab);
        }
      },

      onPanResponderRelease: finishLens,
      onPanResponderTerminate: finishLens,
    })
  ).current;

  useEffect(() => {
    if (lensActiveRef.current) return;

    Animated.spring(activePosition, {
      toValue: visualIndex,
      speed: 18,
      bounciness: 7,
      useNativeDriver: false,
    }).start();
  }, [visualIndex, activePosition]);

  useEffect(() => {
    Animated.spring(compactProgress, {
      toValue: compact ? 1 : 0,
      speed: 20,
      bounciness: 5,
      useNativeDriver: false,
    }).start();
  }, [compact, compactProgress]);

  useEffect(() => {
    if (!lensActive) setPreviewTab(tab);
  }, [tab, lensActive]);

  const height = compactProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [76, 56],
  });

  const labelOpacity = compactProgress.interpolate({
    inputRange: [0, 0.65, 1],
    outputRange: [1, 0, 0],
  });

  const labelHeight = compactProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [13, 0],
  });

  const itemWidth = Math.max(0, (barWidth - 14) / tabs.length);
  itemWidthRef.current = itemWidth;

  const capsuleX = activePosition.interpolate({
    inputRange: [0, tabs.length - 1],
    outputRange: [0, itemWidth * (tabs.length - 1)],
  });

  const displayedTab = lensActive ? previewTab : tab;
  const displayedIndex = rtl
    ? tabs.length - 1 - tabs.indexOf(displayedTab)
    : tabs.indexOf(displayedTab);

  return (
    <Animated.View
      style={{
        height,
        marginHorizontal: 14,
        marginBottom: 9,
        borderRadius: 27,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(220,245,226,0.24)',
        backgroundColor: 'rgba(13,19,15,0.72)',
        shadowColor: '#A5F36B',
        shadowOpacity: 0.16,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 5 },
        elevation: 12,
      }}
    >
      <BlurView
        intensity={85}
        tint="dark"
        style={StyleSheet.absoluteFillObject}
      />

      <View
        pointerEvents="none"
        style={{
          ...StyleSheet.absoluteFillObject,
          borderTopWidth: 1,
          borderTopColor: 'rgba(255,255,255,0.20)',
          backgroundColor: 'rgba(255,255,255,0.025)',
        }}
      />

      <View
        {...panResponder.panHandlers}
        onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
        style={{
          flex: 1,
          flexDirection: rtl ? 'row-reverse' : 'row',
          alignItems: 'center',
          paddingHorizontal: 7,
          paddingVertical: 5,
        }}
      >
        {itemWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 7,
              top: 5,
              bottom: 5,
              width: itemWidth,
              borderRadius: 21,
              backgroundColor: lensActive
                ? 'rgba(165,243,107,0.25)'
                : 'rgba(165,243,107,0.15)',
              borderWidth: 1,
              borderColor: 'rgba(190,255,160,0.58)',
              shadowColor: '#A5F36B',
              shadowOpacity: lensActive ? 0.48 : 0.28,
              shadowRadius: lensActive ? 18 : 12,
              shadowOffset: { width: 0, height: 0 },
              elevation: 4,
              transform: [
                { translateX: capsuleX },
                { scaleX: lensActive ? 1.12 : 1 },
                { scaleY: lensActive ? 1.08 : 1 },
              ],
            }}
          />
        )}

        {tabs.map((key) => {
          const active = displayedTab === key;
          const itemVisualIndex = rtl
            ? tabs.length - 1 - tabs.indexOf(key)
            : tabs.indexOf(key);
          const distance = Math.abs(itemVisualIndex - displayedIndex);
          const iconScale = lensActive
            ? distance === 0 ? 1.32 : distance === 1 ? 1.08 : 1
            : 1;

          return (
            <Pressable
              key={key}
              delayLongPress={220}
              onTouchStart={() => {
                lensGestureRef.current = false;
              }}
              onLongPress={(event) => beginLens(key, event)}
              onTouchMove={(event) => {
                if (lensActiveRef.current) {
                  moveLens(event.nativeEvent.pageX);
                }
              }}
              onTouchEnd={finishLens}
              onPress={() => {
                if (lensGestureRef.current) {
                  lensGestureRef.current = false;
                  if (lensActiveRef.current) finishLens();
                  return;
                }
                setTab(key);
              }}
              style={{
                flex: 1,
                height: '100%',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 21,
                gap: 2,
              }}
            >
              <Text
                style={{
                  color: active ? C.green : '#A0AAA3',
                  fontSize: compact ? 21 : 20,
                  fontWeight: '800',
                  transform: [{ scale: iconScale }],
                }}
              >
                {icons[key]}
              </Text>

              <Animated.Text
                numberOfLines={1}
                style={{
                  color: active ? '#F2F4F2' : '#A0AAA3',
                  fontSize: 9,
                  fontWeight: active ? '800' : '600',
                  opacity: labelOpacity,
                  height: labelHeight,
                  overflow: 'hidden',
                }}
              >
                {labels[key]}
              </Animated.Text>
            </Pressable>
          );
        })}
      </View>
    </Animated.View>
  );
}

function LibraryScreen({ lang, userId, demoMode, onBackHandlerReady }: any) {
  const rtl = lang === 'ar';
  const [exercises, setExercises] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [muscle, setMuscle] = useState('all');
  const [selectedName, setSelectedName] = useState('');
  const [favorites, setFavorites] = useState<Set<string>>(new Set());

  const backToLibrary = useCallback(() => {
    if (!selectedName) return false;
    setSelectedName('');
    return true;
  }, [selectedName]);
  useEffect(() => { onBackHandlerReady?.(backToLibrary); }, [backToLibrary, onBackHandlerReady]);

  useEffect(() => {
    let mounted = true;

    async function loadExercises() {
      if (!supabase) {
        if (mounted) {
          setExercises(getCatalogExerciseList());
          setError('');
          setLoading(false);
        }
        return;
      }

      try {
        const { data, error } = await supabase
          .from('ironx_exercise_library')
          .select('id,name_en,name_ar,muscle_group,equipment,difficulty,video_url,thumbnail_url,secondary_muscles,breathing_en,breathing_ar,safety_notes_en,safety_notes_ar,alternatives')
          .eq('is_active', true)
          .order('name_en');

        if (error) throw error;
        if (mounted) setExercises(data || []);
      } catch (e: any) {
        if (mounted) {
          const localCatalog = getCatalogExerciseList();
          setExercises(localCatalog);
          setError(localCatalog.length ? '' : (e?.message || 'Could not load exercises.'));
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadExercises();
    if (supabase && userId && !demoMode) {
      supabase.from('ironx_exercise_favorites').select('exercise_id').eq('user_id', userId)
        .then(({ data, error }) => { if (!error && mounted) setFavorites(new Set((data || []).map((row: any) => row.exercise_id))); });
    }
    return () => { mounted = false; };
  }, [rtl, userId, demoMode]);

  const toggleFavorite = async (exerciseId: string) => {
    if (!supabase || !userId || demoMode) { Alert.alert('Preview mode', 'Sign in with Supabase to save exercise favorites.'); return; }
    const wasSaved = favorites.has(exerciseId);
    setFavorites(previous => { const next = new Set(previous); wasSaved ? next.delete(exerciseId) : next.add(exerciseId); return next; });
    const result = wasSaved
      ? await supabase.from('ironx_exercise_favorites').delete().eq('user_id', userId).eq('exercise_id', exerciseId)
      : await supabase.from('ironx_exercise_favorites').insert({ user_id: userId, exercise_id: exerciseId });
    if (result.error) { setFavorites(previous => { const next = new Set(previous); wasSaved ? next.add(exerciseId) : next.delete(exerciseId); return next; }); Alert.alert('Favorite failed', result.error.message); }
  };

  const normalizeValue = (value: any) =>
    String(value || '').trim().toLowerCase();

  const muscleNames: Record<string, string> = {
    abductors: 'Abductors', abs: 'Abs', adductors: 'Adductors',
    back: 'Back', biceps: 'Biceps', calves: 'Calves',
    chest: 'Chest', forearm: 'Forearm', glutes: 'Glutes',
    hamstrings: 'Hamstrings', hipflexors: 'Hip Flexors',
    itband: 'IT Band', lats: 'Lats', legs: 'Legs',
    lowerback: 'Lower Back', neck: 'Neck', obliques: 'Obliques',
    palmar: 'Palmar', plantar: 'Plantar', quads: 'Quads',
    shoulders: 'Shoulders', traps: 'Traps', triceps: 'Triceps',
    upperback: 'Upper Back'
  };

  const muscleNamesAr: Record<string, string> = {
    abductors: 'العضلات المُبعِدة', abs: 'البطن',
    adductors: 'العضلات المُقرِّبة', back: 'الظهر',
    biceps: 'البايسبس', calves: 'السمانة',
    chest: 'الصدر', forearm: 'الساعد', glutes: 'المؤخرة',
    hamstrings: 'خلفية الفخذ', hipflexors: 'مثنيات الورك',
    itband: 'الشريط الحرقفي الظنبوبي', lats: 'عضلات الظهر الجانبية',
    legs: 'الأرجل', lowerback: 'أسفل الظهر', neck: 'الرقبة',
    obliques: 'عضلات البطن الجانبية', palmar: 'راحة اليد',
    plantar: 'باطن القدم', quads: 'أمامية الفخذ',
    shoulders: 'الأكتاف', traps: 'الترابيس',
    triceps: 'الترايسبس', upperback: 'أعلى الظهر'
  };

  const equipmentNames: Record<string, string> = {
    ball: 'Ball', barbell: 'Barbell', bodyweight: 'Bodyweight',
    cable: 'Cable', dipbars: 'Dip Bars', dumbbell: 'Dumbbell',
    ezbar: 'EZ Bar', lacrosse: 'Lacrosse Ball',
    machine: 'Machine', plate: 'Weight Plate',
    pullupbar: 'Pull-up Bar', roller: 'Foam Roller',
    bench: 'Bench'
  };

  const equipmentNamesAr: Record<string, string> = {
    ball: 'كرة', barbell: 'بار حديد',
    bodyweight: 'وزن الجسم', cable: 'كابل',
    dipbars: 'متوازي', dumbbell: 'دمبل',
    ezbar: 'بار EZ', lacrosse: 'كرة تدليك',
    machine: 'جهاز', plate: 'قرص أوزان',
    pullupbar: 'عقلة', roller: 'رول فوم',
    bench: 'بنش'
  };

  const difficultyNamesAr: Record<string, string> = {
    beginner: 'مبتدئ',
    intermediate: 'متوسط',
    advanced: 'متقدم'
  };

  const displayMuscle = (value: string) => {
    const key = normalizeValue(value).replace(/[^a-z]/g, '');
    return rtl ? (muscleNamesAr[key] || value) : (muscleNames[key] || value);
  };

  const displayEquipment = (value: string) =>
    String(value || '').split(',').map(part => {
      const key = normalizeValue(part).replace(/[^a-z]/g, '');
      return rtl
        ? (equipmentNamesAr[key] || part.trim())
        : (equipmentNames[key] || part.trim());
    }).join(' + ');

  const displayDifficulty = (value: string) => {
    const key = normalizeValue(value);
    return rtl
      ? (difficultyNamesAr[key] || value || 'مبتدئ')
      : (key ? key.charAt(0).toUpperCase() + key.slice(1) : 'Beginner');
  };

  const muscles = Array.from(new Set(
    exercises.map(item => normalizeValue(item.muscle_group)).filter(Boolean)
  )).sort();

  const filtered = exercises.filter(item => {
    const term = search.trim().toLowerCase();
    const matchesSearch =
      !term ||
      String(item.name_en || '').toLowerCase().includes(term) ||
      String(item.name_ar || '').toLowerCase().includes(term);

    const matchesMuscle =
      muscle === 'all' || normalizeValue(item.muscle_group) === muscle;

    return matchesSearch && matchesMuscle;
  });

  if (selectedName) {
    return (
      <View style={{ gap: 14 }}>
        <Pressable onPress={() => setSelectedName('')} style={s.backButton}>
          <Text style={s.backText}>{rtl ? '‹ رجوع للمكتبة' : '‹ BACK TO LIBRARY'}</Text>
        </Pressable>
        <ExerciseGuide lang={lang} name={selectedName} />
      </View>
    );
  }

  return (
    <View style={{ gap: 16 }}>
      <View style={{ gap: 5 }}>
        <Text style={s.cardKicker}>IRONX KNOWLEDGE BASE</Text>
        <Text style={s.bigCardTitle}>{rtl ? 'مكتبة التمارين' : 'Exercise Library'}</Text>
        <Text style={s.cardDescription}>
          {rtl ? 'اتعلم الحركة الصح قبل ما تبدأ.' : 'Learn the movement before you train.'}
        </Text>
      </View>

      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder={rtl ? 'ابحث عن تمرين...' : 'Search exercises...'}
        placeholderTextColor={C.muted}
        style={s.fieldInput}
        autoCapitalize="none"
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}>
        {['all', ...muscles].map((item: string) => {
          const active = muscle === item;
          return (
            <Pressable key={item} onPress={() => setMuscle(item)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: active ? C.green : C.border,
                backgroundColor: active ? 'rgba(165,243,107,0.12)' : C.panel,
              }}>
              <Text style={{ color: active ? C.green : C.silver, fontSize: 10, fontWeight: '800' }}>
                {item === 'all' ? (rtl ? 'الكل' : 'ALL') : displayMuscle(item)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading ? (
        <ActivityIndicator color={C.green} size="large" />
      ) : error ? (
        <GlassCard>
          <Text style={s.cardDescription}>{error}</Text>
        </GlassCard>
      ) : filtered.length === 0 ? (
        <GlassCard>
          <Text style={s.cardTitle}>{rtl ? 'مفيش نتائج' : 'No exercises found'}</Text>
          <Text style={s.cardDescription}>
            {rtl ? 'جرّب كلمة بحث تانية.' : 'Try another search.'}
          </Text>
        </GlassCard>
      ) : (
        filtered.map((item: any, index: number) => (
          <Pressable key={`${item.name_en}-${index}`}
            onPress={() => setSelectedName(item.name_en)}
            style={({ pressed }) => ({
              backgroundColor: C.panel,
              borderColor: C.border,
              borderWidth: 1,
              borderRadius: 17,
              padding: 15,
              flexDirection: rtl ? 'row-reverse' : 'row',
              alignItems: 'center',
              gap: 12,
              opacity: pressed ? 0.75 : 1,
            })}>
            <View style={s.roundIcon}>
              <Text style={s.roundIconText}>↗</Text>
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <Text style={s.cardTitle}>{rtl ? (item.name_ar || item.name_en) : item.name_en}</Text>
              <Text style={s.muted}>
                {[
                  displayMuscle(item.muscle_group),
                  displayEquipment(item.equipment),
                  displayDifficulty(item.difficulty)
                ].filter(Boolean).join(' · ')}
              </Text>
              <Text style={{ color: C.green, fontSize: 9, fontWeight: '800' }}>
                {getExerciseVideoUrl(item)
                  ? (rtl ? 'فيديو متاح' : 'VIDEO AVAILABLE')
                  : (rtl ? 'شرح التمرين' : 'EXERCISE GUIDE')}
              </Text>
            </View>
            <Pressable onPress={() => toggleFavorite(String(item.id))} hitSlop={10} style={{ padding: 5 }}><Text style={{ color: favorites.has(String(item.id)) ? C.green : C.muted, fontSize: 18 }}>{favorites.has(String(item.id)) ? '★' : '☆'}</Text></Pressable>
            <Text style={{ color: C.green, fontSize: 20 }}>›</Text>
          </Pressable>
        ))
      )}

      {!loading && !error && (
        <Text style={s.muted}>
          {filtered.length} {rtl ? 'تمرين' : 'EXERCISES'}
        </Text>
      )}
    </View>
  );
}

const authErrorStyle = { color: '#FF6673', fontSize: 12, lineHeight: 18, marginTop: -8, textAlign: 'left' as const };
const authSuccessStyle = { color: '#65D9A0', fontSize: 12, lineHeight: 18, marginTop: 10, textAlign: 'center' as const };

function AuthScreen(props: any) {
  const { lang, setLang, authMode, setAuthMode, authName, setAuthName, authEmail, setAuthEmail, authPassword, setAuthPassword, authGender, setAuthGender, onSubmit, onDemo, busy } = props;
  const rtl = lang === 'ar'; const t = copy[lang as Lang];
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [formMessage, setFormMessage] = useState<{ text: string; type: 'error' | 'success' }>({ text: '', type: 'error' });

  const clearFieldError = (field: 'name' | 'email' | 'password') => {
    setFieldErrors(previous => ({ ...previous, [field]: undefined }));
    setFormMessage({ text: '', type: 'error' });
  };

  const handleSubmit = async () => {
    const errors: { name?: string; email?: string; password?: string } = {};
    if (authMode === 'signup' && !authName.trim()) errors.name = rtl ? 'اكتب اسمك.' : 'Please enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authEmail.trim())) errors.email = rtl ? 'اكتب بريد إلكتروني صحيح.' : 'Enter a valid email address.';
    if (authPassword.length < 8) errors.password = rtl ? 'كلمة المرور لازم تكون 8 أحرف على الأقل.' : 'Password must be at least 8 characters.';
    setFieldErrors(errors);
    setFormMessage({ text: '', type: 'error' });
    if (Object.keys(errors).length) return;
    const result = await onSubmit();
    if (!result?.ok) {
      setFormMessage({ text: result?.message || (rtl ? 'حصلت مشكلة. حاول تاني.' : 'Something went wrong. Please try again.'), type: 'error' });
    } else if (result.notice) {
      setFormMessage({ text: result.notice, type: 'success' });
    }
  };

  return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content" backgroundColor={C.bg} translucent={false} /><ImageBackground source={require('./assets/ironx-equations-background.png')} resizeMode="cover" style={s.authBackground}>
    <View style={s.authOverlay} />
    <View style={[s.authTop, { flexDirection: rtl ? 'row-reverse' : 'row' }]}><View style={s.brandRow}><View style={s.brandMark}><Text style={s.brandMarkText}>X</Text></View><View><Text style={s.brand}>IRON<Text style={{ color: C.green }}>X</Text></Text><Text style={s.brandSub}>COACHING SYSTEM</Text></View></View><Pressable onPress={() => setLang(lang === 'en' ? 'ar' : 'en')} style={s.langButton}><Text style={s.langButtonText}>{lang === 'en' ? 'عربي' : 'EN'}</Text></Pressable></View>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.authContent}>
      <View style={s.eyebrow}><View style={s.greenDot} /><Text style={s.eyebrowText}>PERFORMANCE · BUILT WITH PURPOSE</Text></View>
      <Text style={[s.heroTitle, rtl && s.rtlText]}>{t.welcome.toUpperCase()}</Text><Text style={[s.heroSubtitle, rtl && s.rtlText]}>{t.subtitle}</Text>
      <GlassCard style={s.authCard}>
        <View style={s.authSwitch}><Pressable onPress={() => setAuthMode('login')} style={[s.authSwitchItem, authMode === 'login' && s.authSwitchActive]}><Text style={[s.authSwitchText, authMode === 'login' && s.authSwitchTextActive]}>{t.signIn}</Text></Pressable><Pressable onPress={() => setAuthMode('signup')} style={[s.authSwitchItem, authMode === 'signup' && s.authSwitchActive]}><Text style={[s.authSwitchText, authMode === 'signup' && s.authSwitchTextActive]}>{t.create}</Text></Pressable></View>
        {authMode === 'signup' && <>
          <Field label={t.name} value={authName} onChangeText={(value: string) => { setAuthName(value); clearFieldError('name'); }} placeholder="Abdelrahman" autoCapitalize="words" />
          {!!fieldErrors.name && <Text style={authErrorStyle}>{fieldErrors.name}</Text>}
          <Text style={s.fieldLabel}>{rtl ? 'نوع الشخصية' : 'AVATAR TYPE'}</Text>
          <View style={s.langOptions}>
            <Pressable onPress={() => setAuthGender('male')} style={[s.planTypeButton, authGender === 'male' && s.planTypeActive]}><Text style={[s.secondaryButtonText, authGender === 'male' && { color: C.green }]}>{rtl ? 'ولد' : 'MALE'}</Text></Pressable>
            <Pressable onPress={() => setAuthGender('female')} style={[s.planTypeButton, authGender === 'female' && s.planTypeActive]}><Text style={[s.secondaryButtonText, authGender === 'female' && { color: C.green }]}>{rtl ? 'بنت' : 'FEMALE'}</Text></Pressable>
          </View>
        </>}
        <Field label={t.email} value={authEmail} onChangeText={(value: string) => { setAuthEmail(value); clearFieldError('email'); }} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
        {!!fieldErrors.email && <Text style={authErrorStyle}>{fieldErrors.email}</Text>}
        <Field label={t.password} value={authPassword} onChangeText={(value: string) => { setAuthPassword(value); clearFieldError('password'); }} placeholder="At least 8 characters" secureTextEntry />
        {!!fieldErrors.password && <Text style={authErrorStyle}>{fieldErrors.password}</Text>}
        <PrimaryButton title={busy ? 'PLEASE WAIT…' : authMode === 'login' ? t.login : t.signup} onPress={handleSubmit} disabled={busy} />
        {!!formMessage.text && <Text style={formMessage.type === 'success' ? authSuccessStyle : authErrorStyle}>{formMessage.text}</Text>}
        <Pressable onPress={onDemo} style={s.demoButton}><Text style={s.demoButtonText}>{t.demo} ↗</Text></Pressable>
        {!isSupabaseConfigured && <Text style={s.configNote}>{t.notConfigured}</Text>}
      </GlassCard>
      <Text style={s.authFoot}>DISCIPLINE IS A SYSTEM. NOT A MOOD.</Text>
    </KeyboardAvoidingView>
  </ImageBackground></SafeAreaView>;
}

function HomeScreen({ lang, name, workout, nutrition, membership, specialAccess, weeklySchedule, workoutLogs, go, openDetail }: any) {
  const t = copy[lang as Lang];
  const rtl = lang === 'ar';
  const today = new Date().getDay();
  const dayNames = lang === 'ar'
    ? ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
    : ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

  const todayPlan = weeklySchedule?.find((item: any) => item.day_of_week === today);
  const consistency = getConsistencyStats(
    workoutLogs || [],
    weeklySchedule || [],
    new Date(),
  );
  const weeklyCompletion = consistency.plannedThisWeek > 0
    ? Math.round((consistency.completedThisWeek / consistency.plannedThisWeek) * 100)
    : 0;

  const todayTitle = !todayPlan || todayPlan.is_rest_day
    ? (lang === 'ar' ? 'يوم راحة' : 'REST DAY')
    : (todayPlan.workout_name || (lang === 'ar' ? 'تمرين اليوم' : "TODAY'S WORKOUT"));

  return <View style={{ gap: 16 }}>
    <ImageBackground
      source={require('./assets/ironx-equations-background.png')}
      imageStyle={{ opacity: 0.13, borderRadius: 24 }}
      style={[s.homeHero, { padding: 22 }]}
    >
      <View style={s.heroBadge}>
        <View style={s.greenDot} />
        <Text style={s.heroBadgeText}>IRONX / MEMBER DASHBOARD</Text>
      </View>

      <Text style={[s.homeHello, rtl && s.rtlText]}>
        {lang === 'ar' ? `أهلاً ${name}` : `WELCOME BACK, ${name.toUpperCase()}`}
      </Text>
      <Text style={[s.homeBig, rtl && s.rtlText]}>
        {lang === 'ar' ? 'خطوتك الجاية تبدأ النهارده.' : 'BUILD YOUR NEXT LEVEL.'}
      </Text>
      <Text style={[s.homeSub, rtl && s.rtlText]}>
        {lang === 'ar' ? 'خطتك، جدولك، ونشاطك في مكان واحد.' : 'Your plan. Your schedule. Your progress.'}
      </Text>

      <View style={s.heroDivider} />
      <View style={s.heroStats}>
        <View>
          <Text style={s.statValue}>{specialAccess ? 'SPECIAL' : membership?.status === 'active' ? 'ACTIVE' : membership?.status === 'preview' ? 'PREVIEW' : '—'}</Text>
          <Text style={s.statLabel}>{lang === 'ar' ? 'العضوية' : 'MEMBERSHIP'}</Text>
        </View>
        <View style={s.statDivider} />
        <View>
          <Text style={s.statValue}>{workout ? '01' : '—'}</Text>
          <Text style={s.statLabel}>{lang === 'ar' ? 'خطة التمرين' : 'TRAINING PLAN'}</Text>
        </View>
        <View style={s.statDivider} />
        <View>
          <Text style={s.statValue}>{consistency.completedThisWeek}</Text>
          <Text style={s.statLabel}>{lang === 'ar' ? 'تمارين مكتملة' : 'COMPLETED'}</Text>
        </View>
      </View>
    </ImageBackground>

    <GlassCard style={s.consistencyCard}>
      <View style={s.rowBetween}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={s.cardKicker}>IRONX / CONSISTENCY</Text>
          <Text style={[s.cardTitle, rtl && s.rtlText]}>
            {rtl ? 'سلسلة الالتزام' : 'CONSISTENCY STREAK'}
          </Text>
          <Text style={[s.cardDescription, rtl && s.rtlText]}>
            {rtl
              ? 'بنحسب أيام التمرين المخططة فقط. أيام الراحة جزء من الخطة ومش بتكسر السلسلة.'
              : 'Only planned training days count. Rest days are part of the plan and never break your streak.'}
          </Text>
        </View>
        <View style={s.streakCircle}>
          <Text style={s.streakNumber}>{consistency.streak}</Text>
          <Text style={s.streakLabel}>{rtl ? 'جلسات' : 'SESSIONS'}</Text>
        </View>
      </View>
      <View style={s.weekProgressRow}>
        <Text style={s.weekProgressLabel}>
          {consistency.plannedThisWeek === 0
            ? (rtl ? 'مفيش جلسات تمرين مخططة لحد دلوقتي هذا الأسبوع.' : 'No planned training sessions yet this week.')
            : (rtl
              ? `${consistency.completedThisWeek} من ${consistency.plannedThisWeek} جلسات مخططة هذا الأسبوع`
              : `${consistency.completedThisWeek} of ${consistency.plannedThisWeek} planned sessions this week`)}
        </Text>
        <Text style={s.weekProgressValue}>{weeklyCompletion}%</Text>
      </View>
      <View style={s.progressTrack}>
        <View style={[s.progressFill, { width: `${weeklyCompletion}%` }]} />
      </View>
    </GlassCard>

    <View style={{ gap: 10 }}>
      <SectionTitle
        title={lang === 'ar' ? 'تمرين النهارده' : "TODAY'S SESSION"}
        subtitle={lang === 'ar' ? 'حسب جدولك الأسبوعي' : 'Based on your weekly schedule'}
      />
      <GlassCard>
        <View style={s.rowBetween}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={s.cardKicker}>{dayNames[today]}</Text>
            <Text style={[s.cardTitle, rtl && s.rtlText]}>{todayTitle}</Text>
            <Text style={[s.cardDescription, rtl && s.rtlText]}>
              {todayPlan?.is_rest_day
                ? (lang === 'ar' ? 'استشفاء وراحة جزء من الخطة.' : 'Recovery is part of the plan.')
                : (lang === 'ar' ? 'راجع تفاصيل جلستك في خطة التمرين.' : 'Check your training plan for today’s details.')}
            </Text>
          </View>
          <View style={s.roundIcon}>
            <Text style={s.roundIconText}>{todayPlan?.is_rest_day ? '◌' : '↗'}</Text>
          </View>
        </View>
        <PrimaryButton title={lang === 'ar' ? 'افتح خطة التمرين' : 'OPEN TRAINING PLAN'} onPress={() => go('training')} />
      </GlassCard>
    </View>

    <View style={{ gap: 10 }}>
      <SectionTitle
        title={lang === 'ar' ? 'جدول الأسبوع' : 'WEEKLY SCHEDULE'}
        subtitle={lang === 'ar' ? 'نظرة سريعة على أيامك' : 'Your training and recovery days'}
      />
      <GlassCard>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 5 }}>
          {(weeklySchedule || []).map((item: any) => {
            const isToday = item.day_of_week === today;
            return (
              <View key={item.day_of_week} style={{
                flex: 1, minHeight: 72, borderRadius: 12, paddingVertical: 10,
                alignItems: 'center', justifyContent: 'center',
                backgroundColor: isToday ? `${C.green}22` : 'rgba(255,255,255,0.035)',
                borderWidth: 1, borderColor: isToday ? C.green : C.border,
              }}>
                <Text style={{ color: isToday ? C.green : C.muted, fontSize: 10, fontWeight: '800' }}>
                  {dayNames[item.day_of_week]}
                </Text>
                <Text style={{ color: C.text, fontSize: 16, marginTop: 7, fontWeight: '800' }}>
                  {item.is_rest_day ? '·' : '●'}
                </Text>
                <Text style={{ color: C.muted, fontSize: 8, marginTop: 3 }}>
                  {item.is_rest_day ? (lang === 'ar' ? 'راحة' : 'REST') : (lang === 'ar' ? 'تمرين' : 'TRAIN')}
                </Text>
              </View>
            );
          })}
        </View>
      </GlassCard>
    </View>

    <View style={{ gap: 10 }}>
      <SectionTitle
        title={lang === 'ar' ? 'نظامك التدريبي' : 'YOUR SYSTEM'}
        subtitle={lang === 'ar' ? 'خططك الحالية' : 'Your assigned plans'}
      />
      <View style={s.twoCards}>
        <QuickCard icon="↗" title={t.trainingCard} subtitle={workout?.title || t.noPlan} onPress={() => go('training')} />
        <QuickCard icon="◈" title={t.foodCard} subtitle={nutrition?.title || t.noPlan} onPress={() => go('nutrition')} />
      </View>
    </View>

    <GlassCard>
      <View style={s.rowBetween}>
        <View style={{ flex: 1 }}>
          <Text style={s.cardKicker}>COACHING / CONNECTION</Text>
          <Text style={[s.cardTitle, rtl && s.rtlText]}>{t.coachCard}</Text>
          <Text style={[s.cardDescription, rtl && s.rtlText]}>
            {lang === 'ar' ? 'تابع خطتك وتواصل مع الكوتش من مكان واحد.' : 'Keep your plan and coach in sync.'}
          </Text>
        </View>
        <View style={s.roundIcon}><Text style={s.roundIconText}>↗</Text></View>
      </View>
      <PrimaryButton title={t.messages} onPress={() => openDetail('messages')} />
    </GlassCard>

    <View style={s.quickLinks}>
      <SecondaryButton title={t.membership} onPress={() => openDetail('membership')} />
        <SecondaryButton title={t.profile} onPress={() => openDetail('profile')} />
      </View>
    </View>;
}

function PlanScreen({
  lang, title, plan, empty, exportPlan, schedule,
  onToggleScheduleDay, onSaveSchedule, scheduleSaving,
  onFinishWorkout, workoutSaving
}: any) {
  const rtl = lang === 'ar';
  const [activeDay, setActiveDay] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [entries, setEntries] = useState<Record<string, { weight: string; reps: string }[]>>({});
  const [openGuide, setOpenGuide] = useState<string | null>(null);

  const dayNames = lang === 'ar'
    ? ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
    : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const startWorkout = (index: number) => {
    setEntries({});
    setActiveDay(index);
    setStartedAt(Date.now());
  };

  const updateEntry = (
    key: string,
    setIndex: number,
    field: 'weight' | 'reps',
    value: string
  ) => {
    setEntries(current => {
      const rows = [...(current[key] || [])];
      const previous = rows[setIndex] || { weight: '', reps: '' };
      rows[setIndex] = { ...previous, [field]: value };
      return { ...current, [key]: rows };
    });
  };

  const finish = async (day: any, index: number) => {
    if (startedAt === null) return;

    const durationMinutes = Math.max(1, Math.round((Date.now() - startedAt) / 60000));

    const details = (day.exercises || []).map((exercise: any, j: number) => {
      const key = `${index}-${j}`;
      return {
        exercise: exercise.name,
        planned: exercise.sets,
        sets: entries[key] || [],
      };
    });

    let invalidSet = false;

    const setRows = details.flatMap((item: any, exerciseOrder: number) =>
      item.sets.flatMap((set: any, setIndex: number) => {
        const weightText = String(set.weight || '').trim();
        const repsText = String(set.reps || '').trim();

        if (!weightText && !repsText) return [];

        const reps = Number(repsText);
        const weight = weightText ? Number(weightText) : null;

        if (
          !Number.isInteger(reps) ||
          reps < 1 ||
          (weight !== null && (!Number.isFinite(weight) || weight < 0))
        ) {
          invalidSet = true;
          return [];
        }

        return [{
          exerciseName: item.exercise,
          exerciseOrder,
          setNumber: setIndex + 1,
          weightKg: weight,
          reps,
        }];
      })
    );

    if (invalidSet) {
      Alert.alert(
        'IRONX',
        rtl
          ? 'راجع الوزن والتكرارات. التكرارات لازم تكون رقمًا صحيحًا أكبر من صفر.'
          : 'Check weight and reps. Reps must be a whole number greater than zero.'
      );
      return;
    }

    const saved = await onFinishWorkout({
      workoutName: day.day || `Session ${index + 1}`,
      durationMinutes,
      notes: JSON.stringify(details),
      sets: setRows,
    });

    if (saved) {
      setActiveDay(null);
      setStartedAt(null);
      setEntries({});
    }
  };

  return (
    <View style={{ gap: 16 }}>
      <PageHeader
        kicker="IRONX / TRAINING"
        title={title}
        subtitle={lang === 'ar' ? 'نفّذ الخطة كما هي، وسجّل تقدمك باستمرار.' : 'Execute the plan. Track the work. Build consistency.'}
        rtl={rtl}
      />

      <GlassCard>
        <Text style={s.cardKicker}>IRONX / WEEKLY SCHEDULE</Text>
        <Text style={s.cardTitle}>{lang === 'ar' ? 'جدول الأسبوع' : 'Your weekly schedule'}</Text>
        <Text style={s.cardDescription}>{lang === 'ar' ? 'اختار لكل يوم تمرين أو راحة.' : 'Choose a training day or a rest day for each day.'}</Text>

        {schedule.map((item: any) => (
          <Pressable
            key={item.day_of_week}
            onPress={() => onToggleScheduleDay(item.day_of_week)}
            style={{
              minHeight: 48,
              paddingHorizontal: 13,
              marginTop: 8,
              borderRadius: 13,
              borderWidth: 1,
              borderColor: item.is_rest_day ? C.border : 'rgba(165,243,107,0.38)',
              backgroundColor: item.is_rest_day ? 'rgba(255,255,255,0.025)' : 'rgba(165,243,107,0.09)',
              flexDirection: rtl ? 'row-reverse' : 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={s.exerciseName}>{dayNames[item.day_of_week]}</Text>
            <Text style={{ color: item.is_rest_day ? C.muted : C.green, fontWeight: '800', fontSize: 12 }}>
              {item.is_rest_day ? (lang === 'ar' ? 'راحة' : 'REST') : (lang === 'ar' ? 'تمرين' : 'TRAINING')}
            </Text>
          </Pressable>
        ))}

        <View style={{ marginTop: 12 }}>
          <PrimaryButton
            title={scheduleSaving ? (lang === 'ar' ? 'جاري الحفظ...' : 'SAVING...') : (lang === 'ar' ? 'حفظ جدول الأسبوع' : 'SAVE WEEKLY SCHEDULE')}
            onPress={onSaveSchedule}
          />
        </View>
      </GlassCard>

      {plan ? (
        <>
          <GlassCard>
            <Text style={s.cardKicker}>CURRENT PLAN</Text>
            <Text style={s.bigCardTitle}>{plan.title}</Text>
            <Text style={s.cardDescription}>{plan.summary}</Text>
          </GlassCard>

          {(plan.plan || []).map((day: any, i: number) => {
            const isActive = activeDay === i;

            return (
              <GlassCard key={i}>
                <View style={s.rowBetween}>
                  <Text style={s.cardKicker}>{day.day || `SESSION ${String(i + 1).padStart(2, '0')}`}</Text>
                  <Text style={s.smallBadge}>{String(i + 1).padStart(2, '0')}</Text>
                </View>

                {(day.exercises || []).map((exercise: any, j: number) => {
                  const key = `${i}-${j}`;
                  const plannedSets = Math.min(8, Math.max(1, parseInt(String(exercise.sets || '').match(/^\s*(\d+)/)?.[1] || '3', 10)));

                  return (
                    <View key={j} style={{ marginTop: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: C.border }}>
                      <View style={s.exerciseRow}>
                        <View style={s.exerciseNum}>
                          <Text style={s.exerciseNumText}>{String(j + 1).padStart(2, '0')}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={s.exerciseName}>{exercise.name}</Text>
                          <Text style={s.exerciseMeta}>{exercise.sets}</Text>
                        </View>
                      </View>

                      <Pressable
                        onPress={() => setOpenGuide(openGuide === key ? null : key)}
                        style={{ marginTop: 9, alignSelf: rtl ? 'flex-end' : 'flex-start', paddingVertical: 7, paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: C.border }}
                      >
                        <Text style={{ color: C.green, fontSize: 11, fontWeight: '800' }}>
                          {openGuide === key
                            ? (rtl ? 'إخفاء الشرح ▲' : 'HIDE GUIDE ▲')
                            : (rtl ? 'طريقة الأداء ▼' : 'HOW TO PERFORM ▼')}
                        </Text>
                      </Pressable>

                      {openGuide === key && <ExerciseGuide lang={lang} name={exercise.name} />}

                      {isActive && Array.from({ length: plannedSets }, (_, setIndex) => {
                        const value = entries[key]?.[setIndex] || { weight: '', reps: '' };

                        return (
                          <View key={setIndex} style={{ marginTop: 9, flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={{ color: C.muted, width: 45, fontSize: 12 }}>
                              {lang === 'ar' ? `مجموعة ${setIndex + 1}` : `SET ${setIndex + 1}`}
                            </Text>
                            <TextInput
                              value={value.weight}
                              onChangeText={v => updateEntry(key, setIndex, 'weight', v)}
                              placeholder={lang === 'ar' ? 'الوزن' : 'Weight'}
                              placeholderTextColor={C.muted}
                              keyboardType="decimal-pad"
                              style={[s.composerInput, { flex: 1, minHeight: 42, textAlign: 'center' }]}
                            />
                            <TextInput
                              value={value.reps}
                              onChangeText={v => updateEntry(key, setIndex, 'reps', v)}
                              placeholder={lang === 'ar' ? 'التكرارات' : 'Reps'}
                              placeholderTextColor={C.muted}
                              keyboardType="number-pad"
                              style={[s.composerInput, { flex: 1, minHeight: 42, textAlign: 'center' }]}
                            />
                          </View>
                        );
                      })}
                    </View>
                  );
                })}

                <View style={{ marginTop: 14 }}>
                  {!isActive ? (
                    <PrimaryButton
                      title={lang === 'ar' ? 'ابدأ التمرين' : 'START WORKOUT'}
                      onPress={() => startWorkout(i)}
                    />
                  ) : (
                    <>
                      <Text style={[s.helperText, { marginBottom: 10 }]}>
                        {lang === 'ar' ? 'سجّل الوزن والتكرارات لكل مجموعة.' : 'Record weight and reps for each set.'}
                      </Text>
                      <PrimaryButton
                        title={workoutSaving ? (lang === 'ar' ? 'جاري الحفظ...' : 'SAVING...') : (lang === 'ar' ? 'إنهاء وحفظ التمرين' : 'FINISH & SAVE WORKOUT')}
                        onPress={() => finish(day, i)}
                      />
                    </>
                  )}
                </View>
              </GlassCard>
            );
          })}

          <PrimaryButton title={copy[lang as Lang].export} onPress={exportPlan} />
        </>
      ) : (
        <>
        <EmptyState
          title={empty}
          subtitle={lang === 'ar' ? 'لما الكوتش يضيف الخطة هتظهر هنا.' : 'Your coach-assigned plan will appear here when it is ready.'}
        />
        <GlassCard>
          <Text style={s.cardKicker}>IRONX / EXERCISE PREVIEW</Text>
          <Text style={s.cardTitle}>Incline Dumbbell Press</Text>
          <Text style={s.cardDescription}>
            {lang === 'ar' ? 'تجربة دليل التمرين والعضلات المستهدفة.' : 'Preview the exercise guide and target muscles.'}
          </Text>
          <ExerciseGuide lang={lang} name="Dumbbell Lateral Raise" />
        </GlassCard>
        </>
      )}
    </View>
  );
}



function ExerciseGuide({ lang, name }: any) {
  const rtl = lang === 'ar';
  const [exercise, setExercise] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [videoError, setVideoError] = useState('');

  useEffect(() => {
    let mounted = true;

    const normalizeExerciseName = (value: any) =>
      String(value || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF]/g, '');

    async function load() {
      setLoading(true);
      setExercise(null);
      if (!supabase) {
        if (mounted) {
          setExercise(getCatalogExerciseRecord(name));
          setLoading(false);
        }
        return;
      }
      try {
        // Exercise names in coach plans are not always identical to library labels.
        // Fetch the small active library and resolve English/Arabic names locally.
        const { data, error } = await supabase
          .from('ironx_exercise_library')
          .select('*')
          .eq('is_active', true)
          .limit(250);

        if (error) throw error;

        const wanted = normalizeExerciseName(name);
        const rows = data || [];
        const exact = rows.find((row: any) =>
          normalizeExerciseName(row.name_en) === wanted ||
          normalizeExerciseName(row.name_ar) === wanted
        );
        const close = !exact && wanted.length >= 5
          ? rows.find((row: any) => {
              const english = normalizeExerciseName(row.name_en);
              const arabic = normalizeExerciseName(row.name_ar);
              return english.includes(wanted) || wanted.includes(english) ||
                arabic.includes(wanted) || wanted.includes(arabic);
            })
          : null;
        const catalogMatch = findCatalogExercise(name);
        const matched = exact || close;

        if (mounted) {
          if (matched) {
            setExercise({
              ...matched,
              video_url: matched.video_url || getCatalogVideoUrl(catalogMatch),
            });
          } else if (catalogMatch) {
            setExercise(getCatalogExerciseRecord(name));
          } else {
            setExercise(null);
          }
        }
      } catch (error) {
        console.error('Exercise guide:', error);
        if (mounted) setExercise(getCatalogExerciseRecord(name));
      } finally {
        if (mounted) setLoading(false);
      }
    }

    load();
    return () => { mounted = false; };
  }, [name]);

  const player = useVideoPlayer(null, player => { player.loop = true; });
  const videoSources = getExerciseVideoSources(exercise);
  const videoUrl = videoSources[0] || getExerciseVideoUrl(exercise);

  useEffect(() => {
    let mounted = true;
    setVideoError('');
    if (!videoSources.length) return () => { mounted = false; };

    const loadSource = async (index: number): Promise<void> => {
      const source = String(videoSources[index] || '').trim();
      if (!/^https?:\/\//i.test(source)) {
        if (index + 1 < videoSources.length) return loadSource(index + 1);
        if (mounted) setVideoError('invalid');
        return;
      }
      try {
        await player.replaceAsync(source);
        if (mounted) player.play();
      } catch (error) {
        console.error(`Exercise video source ${index + 1} failed:`, error);
        if (index + 1 < videoSources.length) return loadSource(index + 1);
        if (mounted) setVideoError('unavailable');
      }
    };

    void loadSource(0);
    return () => {
      mounted = false;
      try { player.pause(); } catch { /* player may already be released */ }
    };
  }, [videoUrl, player, videoSources.join('|')]);

  return (
    <View style={{
      marginTop: 10,
      padding: 14,
      borderRadius: 15,
      backgroundColor: 'rgba(165,243,107,0.045)',
      borderWidth: 1,
      borderColor: 'rgba(165,243,107,0.2)',
      gap: 12
    }}>
      <Text style={s.cardKicker}>IRONX / EXERCISE GUIDE</Text>
      <Text style={s.cardTitle}>
        {exercise ? (rtl ? exercise.name_ar : exercise.name_en) : name}
      </Text>

      {loading ? (
        <ActivityIndicator color={C.green} />
      ) : !exercise ? (
        <Text style={s.cardDescription}>
          {rtl ? 'معلومات التمرين غير متاحة حاليًا.' : 'Exercise information is not available yet.'}
        </Text>
      ) : (
        <>
          <View style={{
            padding: 12,
            borderRadius: 12,
            backgroundColor: C.panel2,
            gap: 7
          }}>
            <Text style={{ color: C.green, fontWeight: '800', fontSize: 12 }}>
              {rtl ? 'العضلة المستهدفة' : 'TARGET MUSCLE'}
            </Text>
            <Text style={s.cardDescription}>{exercise.muscle_group}</Text>
            {Array.isArray(exercise.secondary_muscles) && exercise.secondary_muscles.length > 0 ? <><Text style={{ color: C.green, fontWeight: '800', fontSize: 12 }}>{rtl ? 'العضلات المساعدة' : 'SECONDARY MUSCLES'}</Text><Text style={s.cardDescription}>{exercise.secondary_muscles.join(' · ')}</Text></> : null}

            <Text style={{ color: C.green, fontWeight: '800', fontSize: 12 }}>
              {rtl ? 'المعدات' : 'EQUIPMENT'}
            </Text>
            <Text style={s.cardDescription}>{exercise.equipment || '-'}</Text>

            <Text style={{ color: C.green, fontWeight: '800', fontSize: 12 }}>
              {rtl ? 'مستوى الصعوبة' : 'DIFFICULTY'}
            </Text>
            <Text style={s.cardDescription}>{exercise.difficulty || 'beginner'}</Text>
          </View>

          <Text style={{ color: C.green, fontSize: 12, fontWeight: '800' }}>
            {rtl ? 'طريقة الأداء' : 'INSTRUCTIONS'}
          </Text>
          <Text style={s.cardDescription}>
            {(rtl ? exercise.instructions_ar : exercise.instructions_en) || '-'}
          </Text>

          {(rtl ? exercise.breathing_ar : exercise.breathing_en) ? <><Text style={{ color: C.green, fontSize: 12, fontWeight: '800' }}>{rtl ? 'التنفس' : 'BREATHING'}</Text><Text style={s.cardDescription}>{rtl ? exercise.breathing_ar : exercise.breathing_en}</Text></> : null}
          {(rtl ? exercise.safety_notes_ar : exercise.safety_notes_en) ? <><Text style={{ color: C.green, fontSize: 12, fontWeight: '800' }}>{rtl ? 'ملاحظات السلامة' : 'SAFETY NOTES'}</Text><Text style={s.cardDescription}>{rtl ? exercise.safety_notes_ar : exercise.safety_notes_en}</Text></> : null}
          {Array.isArray(exercise.alternatives) && exercise.alternatives.length > 0 ? <><Text style={{ color: C.green, fontSize: 12, fontWeight: '800' }}>{rtl ? 'بدائل التمرين' : 'ALTERNATIVES'}</Text><Text style={s.cardDescription}>{exercise.alternatives.join(' · ')}</Text></> : null}

          {(rtl ? exercise.mistakes_ar : exercise.mistakes_en) ? (
            <>
              <Text style={{ color: C.green, fontSize: 12, fontWeight: '800' }}>
                {rtl ? 'أخطاء شائعة' : 'COMMON MISTAKES'}
              </Text>
              <Text style={s.cardDescription}>
                {rtl ? exercise.mistakes_ar : exercise.mistakes_en}
              </Text>
            </>
          ) : null}

          <View style={{
            padding: 12,
            borderRadius: 12,
            backgroundColor: C.panel2,
            gap: 9
          }}>
            <Text style={{ color: C.green, fontWeight: '800', fontSize: 12 }}>
              {rtl ? 'فيديو التمرين' : 'EXERCISE VIDEO'}
            </Text>
            {videoUrl ? (
              videoError ? (
                <View style={{ minHeight: 112, justifyContent: 'center', gap: 9 }}>
                  <Text style={s.cardDescription}>
                    {rtl
                      ? (videoError === 'invalid' ? 'رابط الفيديو غير صالح.' : 'الفيديو مش متاح حاليًا. راجع الاتصال وحاول تاني.')
                      : (videoError === 'invalid' ? 'The video URL is invalid.' : 'The video could not be loaded. Check the connection and retry.')}
                  </Text>
                  <Pressable
                    onPress={() => {
                      setVideoError('');
                      const retry = async () => {
                        for (const source of videoSources) {
                          try { await player.replaceAsync(source); player.play(); return; }
                          catch (error) { console.error('Exercise video retry:', error); }
                        }
                        setVideoError('unavailable');
                      };
                      void retry();
                    }}
                    style={{ alignSelf: 'flex-start', borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }}
                  >
                    <Text style={{ color: C.green, fontSize: 10, fontWeight: '800' }}>
                      {rtl ? 'إعادة المحاولة' : 'RETRY VIDEO'}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <VideoView
                  player={player}
                  nativeControls
                  contentFit="contain"
                  style={{ width: '100%', height: 210 }}
                />
              )
            ) : (
              <Text style={s.cardDescription}>
                {rtl ? 'مفيش فيديو مرفق للتمرين ده حاليًا.' : 'No video is linked to this exercise yet.'}
              </Text>
            )}
          </View>
        </>
      )}

      <Text style={s.helperText}>
        {rtl
          ? 'استخدم وزنًا تقدر تتحكم فيه، واطلب مراجعة وضعيتك من مدرب مؤهل.'
          : 'Use a load you can control and have a qualified coach check your form.'}
      </Text>
    </View>
  );
}

function NutritionScreen({ lang, plan, empty, exportPlan, supabase, userId, demoMode }: any) {
  const rtl = lang === 'ar';
  return <View style={{ gap: 16 }}><PageHeader kicker="IRONX / NUTRITION" title={copy[lang as Lang].nutrition} subtitle={lang === 'ar' ? 'التغذية جزء من الخطة، مش عقاب ولا حرمان.' : 'Fuel the work with a plan you can actually follow.'} rtl={rtl} />
    <WaterTracker supabase={supabase} userId={userId} lang={lang} demoMode={demoMode} targetLiters={plan?.water_liters} />
    {plan ? <><GlassCard><Text style={s.cardKicker}>CURRENT NUTRITION PLAN</Text><Text style={s.bigCardTitle}>{plan.title}</Text><Text style={s.cardDescription}>{plan.summary}</Text>{(plan.daily_calories || plan.daily_protein_g) ? <View style={s.nutritionStats}>{plan.daily_calories ? <Metric label="DAILY ENERGY" value={String(plan.daily_calories)} unit="kcal" /> : null}{plan.daily_protein_g ? <Metric label="PROTEIN" value={String(plan.daily_protein_g)} unit="g" /> : null}</View> : <Text style={s.helperText}>Personal targets are set by your coach. No generic calorie target is assigned in this preview.</Text>}</GlassCard>{(plan.plan || []).map((meal: any, i: number) => <GlassCard key={i}><Text style={s.cardKicker}>{meal.meal || `MEAL ${String(i + 1).padStart(2, '0')}`}</Text><Text style={s.cardTitle}>{meal.name || meal.title || 'Meal'}</Text>{Array.isArray(meal.foods) && meal.foods.length ? meal.foods.map((food: any, j: number) => <View key={`${food.id || food.name}-${j}`} style={s.rowBetween}><Text style={s.cardDescription}>{food.name} · {food.quantity || '—'}</Text><Text style={s.helperText}>{food.calories ?? '—'} kcal · P {food.protein_g ?? '—'}g · {food.nutrition_basis || 'per 100 g estimate'}</Text></View>) : <Text style={s.cardDescription}>{meal.note || meal.description || ''}</Text>}</GlassCard>)}<PrimaryButton title={copy[lang as Lang].export} onPress={exportPlan} /></> : <EmptyState title={empty} subtitle={lang === 'ar' ? 'خطة التغذية هتظهر هنا لما تتضاف لحسابك.' : 'Your coach-assigned nutrition plan will appear here when it is ready.'} />}
    <Text style={s.helperText}>{lang === 'ar' ? 'التطبيق للتثقيف والتنظيم، مش بديل عن طبيب أو أخصائي تغذية.' : 'Nutrition guidance in this app is educational and does not replace qualified medical care.'}</Text>
  </View>;
}

function AIScreen({ lang, history, input, setInput, send, busy }: any) {
  const rtl = lang === 'ar';
  return <View style={{ gap: 16, flex: 1 }}><PageHeader kicker="IRONX / INTELLIGENCE" title={copy[lang as Lang].ai} subtitle={lang === 'ar' ? 'اسأل عن التدريب والتغذية والاستشفاء الآمن.' : 'Practical guidance for training, food and recovery.'} rtl={rtl} />
    <GlassCard><View style={s.aiHeader}><View style={s.aiIcon}><Text style={s.aiIconText}>✳</Text></View><View style={{ flex: 1 }}><Text style={s.cardTitle}>IRONX COACH AI</Text><Text style={s.cardDescription}>GENERAL GUIDANCE · NOT MEDICAL CARE</Text></View><View style={s.onlineDot} /></View><Text style={s.helperText}>{lang === 'ar' ? 'المساعد مش بيشخّص إصابات أو يحدد علاج. لو عندك ألم أو مشكلة صحية، كلم ولي أمرك ومختص مؤهل.' : 'The assistant cannot diagnose injuries or provide treatment. For pain or health concerns, talk with a parent/guardian and a qualified professional.'}</Text><Text style={s.helperText}>{lang === 'ar' ? 'الرسالة وبعض بيانات خطتك وسجل أكلك ممكن تتبعت لمزوّدي الذكاء الاصطناعي المفعّلين على السيرفر عشان يجهّز الرد. متبعتش بيانات شخصية حساسة.' : 'Your message and relevant plan or food-log details may be processed by the AI providers configured on the server. Do not include sensitive personal information.'}</Text></GlassCard>
    <View style={s.chatList}>{history.length === 0 ? <View style={s.aiEmpty}><Text style={s.aiEmptyIcon}>✳</Text><Text style={s.cardTitle}>{copy[lang as Lang].ask}</Text><Text style={s.cardDescription}>{lang === 'ar' ? 'ابدأ بسؤال بسيط عن التمرين أو التغذية.' : 'Start with a simple question about training or nutrition.'}</Text><View style={s.promptRow}><Pressable onPress={() => setInput(lang === 'ar' ? 'إزاي أنظم أيام الراحة؟' : 'How should I plan rest days?')} style={s.promptChip}><Text style={s.promptText}>{lang === 'ar' ? 'أيام الراحة' : 'Rest days'}</Text></Pressable><Pressable onPress={() => setInput(lang === 'ar' ? 'إيه مصادر البروتين الاقتصادية؟' : 'What are affordable protein foods?')} style={s.promptChip}><Text style={s.promptText}>{lang === 'ar' ? 'مصادر البروتين' : 'Protein foods'}</Text></Pressable></View></View> : history.map((item: ChatItem, i: number) => <View key={i} style={[s.chatBubble, item.role === 'user' ? s.userBubble : s.aiBubble]}><Text style={s.chatRole}>{item.role === 'user' ? (lang === 'ar' ? 'أنت' : 'YOU') : 'IRONX AI'}</Text><Text style={s.chatText}>{item.text}</Text></View>)}</View>
    <View style={s.composer}><TextInput value={input} onChangeText={setInput} placeholder={copy[lang as Lang].messagePlaceholder} placeholderTextColor={C.muted} style={[s.composerInput, rtl && s.rtlText]} multiline maxLength={1500} /><Pressable onPress={send} disabled={busy || !input.trim()} style={[s.sendButton, (busy || !input.trim()) && { opacity: 0.45 }]}><Text style={s.sendButtonText}>{busy ? '…' : '↑'}</Text></Pressable></View>
  </View>;
}

function WelcomeGoodbyeScreen({ lang, mode, onContinue }: any) {
  const ar = lang === 'ar';
  const goodbye = mode === 'goodbye';
  return <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 18 }}>
    <View style={s.brandMark}><Text style={s.brandMarkText}>X</Text></View>
    <Text style={[s.brand, { fontSize: 34 }]}>IRON<Text style={{ color: C.green }}>X</Text></Text>
    <Text style={{ color: C.text, fontSize: 23, fontWeight: '900', textAlign: 'center' }}>{goodbye ? (ar ? 'نشوفك على خير' : 'See you next time') : (ar ? 'أهلاً بيك في IRONX' : 'WELCOME TO IRONX')}</Text>
    <Text style={{ color: C.muted, fontSize: 14, textAlign: 'center', lineHeight: 22 }}>{goodbye ? (ar ? 'تم تسجيل خروجك بأمان.' : 'You have been signed out securely.') : (ar ? 'نظام تدريبك. كل حاجة في مكان واحد.' : 'Your training system. Everything in one place.')}</Text>
    <Pressable onPress={onContinue} style={[s.primaryButton, { width: '100%', marginTop: 12 }]}><Text style={s.primaryButtonText}>{goodbye ? (ar ? 'العودة لتسجيل الدخول' : 'CONTINUE') : (ar ? 'ابدأ' : 'GET STARTED')}</Text><Text style={s.primaryButtonArrow}>↗</Text></Pressable>
  </View>;
}

function LockScreen({ lang, pinInput, setPinInput, unlockWithPin, unlockWithBiometrics, biometricAvailable, biometricEnabled }: any) {
  const ar = lang === 'ar';
  return (
    <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 999, elevation: 30, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 }}>
      <View style={s.brandMark}><Text style={s.brandMarkText}>X</Text></View>
      <Text style={{ color: C.text, fontSize: 25, fontWeight: '900' }}>IRON<Text style={{ color: C.green }}>X</Text></Text>
      <Text style={{ color: C.text, fontSize: 19, fontWeight: '800' }}>{ar ? 'التطبيق مقفول' : 'APP LOCKED'}</Text>
      {biometricEnabled && biometricAvailable && (
        <Pressable onPress={unlockWithBiometrics} style={[s.secondaryButton, { width: 190, minHeight: 36, alignSelf: 'center' }]}>
          <Text style={s.secondaryButtonText}>{ar ? 'إعادة المحاولة بالبصمة' : 'TRY FINGERPRINT'}</Text>
        </Pressable>
      )}
      <Text style={{ color: C.muted, textAlign: 'center' }}>{ar ? 'أو افتح باستخدام PIN' : 'OR UNLOCK USING PIN'}</Text>
      <TextInput value={pinInput} onChangeText={(v: string) => setPinInput(v.replace(/\D/g, '').slice(0, 6))} placeholder={ar ? 'PIN من 6 أرقام' : '6-digit PIN'} placeholderTextColor={C.muted} keyboardType="number-pad" secureTextEntry maxLength={6} style={[s.fieldInput, { width: '100%', textAlign: 'center', letterSpacing: 8 }]} />
      <Pressable onPress={unlockWithPin} style={[s.secondaryButton, { width: 130, minHeight: 34, alignSelf: 'center' }]}>
        <Text style={s.secondaryButtonText}>{ar ? 'فتح بـ PIN' : 'USE PIN'}</Text>
      </Pressable>
    </View>
  );
}

function SecurityScreen({ lang, pinConfigured, securityEnabled, biometricAvailable, biometricEnabled, autoLockEnabled, newPin, setNewPin, confirmPin, setConfirmPin, savePin, setBiometric, setAutoLock, disableSecurity }: any) {
  const ar = lang === 'ar';
  return <View style={{ gap: 16 }}>
    <PageHeader kicker="IRONX / SECURITY" title={ar ? 'الأمان وقفل التطبيق' : 'Security & App Lock'} subtitle={ar ? 'القفل محلي على جهازك ولا يسجل خروجك من حسابك.' : 'The lock stays on this device and does not sign you out.'} rtl={ar} />
    <GlassCard>
      <Text style={s.cardTitle}>{ar ? 'رمز PIN' : 'Security PIN'}</Text>
      <Text style={s.cardDescription}>{ar ? 'أنشئ رمزًا من 6 أرقام. يُحفظ في التخزين الآمن بالجهاز.' : 'Create a 6-digit PIN. It is stored in the device secure storage.'}</Text>
      <Field label={ar ? 'PIN الجديد' : 'New PIN'} value={newPin} onChangeText={(v: string) => setNewPin(v.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" keyboardType="number-pad" secureTextEntry maxLength={6} />
      <Field label={ar ? 'تأكيد PIN' : 'Confirm PIN'} value={confirmPin} onChangeText={(v: string) => setConfirmPin(v.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" keyboardType="number-pad" secureTextEntry maxLength={6} />
      <PrimaryButton title={pinConfigured ? (ar ? 'تحديث PIN وتفعيل القفل' : 'UPDATE PIN & ENABLE LOCK') : (ar ? 'حفظ PIN وتفعيل القفل' : 'SAVE PIN & ENABLE LOCK')} onPress={savePin} />
      <View style={{ height: 8 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={s.cardDescription}>{ar ? 'حالة القفل' : 'App lock status'}</Text><Text style={{ color: securityEnabled ? C.green : C.muted, fontWeight: '800' }}>{securityEnabled ? (ar ? 'مفعّل' : 'ENABLED') : (ar ? 'متوقف' : 'OFF')}</Text></View>
    </GlassCard>
    <GlassCard>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><View style={{ flex: 1 }}><Text style={s.cardTitle}>{ar ? 'البصمة أو التعرف الحيوي' : 'Biometric unlock'}</Text><Text style={s.cardDescription}>{biometricAvailable ? (ar ? 'استخدم وسيلة التحقق الحيوي المسجلة على جهازك.' : 'Use a biometric method enrolled on this device.') : (ar ? 'لا توجد بصمة أو وسيلة تحقق حيوي مُعدة على الجهاز.' : 'No biometric method is enrolled on this device.')}</Text></View><Switch value={biometricEnabled} onValueChange={setBiometric} disabled={!biometricAvailable || !pinConfigured} trackColor={{ true: C.green2, false: C.border }} thumbColor={biometricEnabled ? C.green : C.silver} /></View>
      <View style={{ height: 14 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><View style={{ flex: 1 }}><Text style={s.cardTitle}>{ar ? 'القفل التلقائي' : 'Auto-lock'}</Text><Text style={s.cardDescription}>{ar ? 'اقفل التطبيق عند الانتقال للخلفية.' : 'Lock the app when it moves to the background.'}</Text></View><Switch value={autoLockEnabled} onValueChange={setAutoLock} disabled={!securityEnabled} trackColor={{ true: C.green2, false: C.border }} thumbColor={autoLockEnabled ? C.green : C.silver} /></View>
    </GlassCard>
    {securityEnabled && <SecondaryButton title={ar ? 'إيقاف قفل التطبيق' : 'DISABLE APP LOCK'} onPress={disableSecurity} />}
    <Text style={s.helperText}>{ar ? 'مهم: لو نسيت PIN، لا توجد استعادة سحابية للرمز. حافظ على وسيلة فتح جهازك.' : 'Important: There is no cloud recovery for a forgotten PIN. Keep your device unlock method available.'}</Text>
  </View>;
}

function MoreScreen({ lang, role, specialAccess, openDetail, signOut }: any) {
  const t = copy[lang as Lang];
  return <View style={{ gap: 16 }}><PageHeader kicker="IRONX / CONTROL" title={t.more} subtitle={lang === 'ar' ? 'كل أدوات عضويتك في مكان واحد.' : 'Your membership tools and account controls.'} rtl={lang === 'ar'} />
    <GlassCard><MenuRow icon="✧" title={lang === 'ar' ? 'المجتمع والمكافآت' : 'Community & rewards'} description={lang === 'ar' ? 'التحديات والإحالات والتواصل' : 'Challenges, referrals and support'} onPress={() => openDetail('community')} /><Divider /><MenuRow icon="▦" title={lang === 'ar' ? 'Gym Model' : 'Gym Model'} description={lang === 'ar' ? 'شخصية 3D والنقاط والترتيب والتحديات' : '3D companion, points, ranking and challenges'} onPress={() => openDetail('gymModel')} /><Divider /><MenuRow icon="⬡" title={lang === 'ar' ? 'IRONX Anatomy Lab' : 'IRONX Anatomy Lab'} description={lang === 'ar' ? 'مجسم تشريحي 3D واختيار العضلات والتمارين' : 'Interactive 3D anatomy, muscles and exercises'} onPress={() => openDetail('anatomyLab')} /><Divider /><MenuRow icon="✦" title={lang === 'ar' ? 'أدواتك اليومية' : 'Daily tools'} description={lang === 'ar' ? 'قائمة مهام واقتباسات وشرح التطبيق' : 'To-do list, daily quotes and app guide'} onPress={() => openDetail('extras')} /><Divider />{specialAccess && <><Divider /><MenuRow icon="♡" title={lang === 'ar' ? 'مساحتي الخاصة' : 'Personal Space'} description={lang === 'ar' ? 'ملاحظاتك ومهامك ورسائل الكوتش' : 'Your notes, tasks and scheduled coach messages'} onPress={() => openDetail('specialSpace')} /></>}<Divider /><MenuRow icon="◈" title={t.membership} description={lang === 'ar' ? 'الباقة وكود التفعيل' : 'Plan details and activation code'} onPress={() => openDetail('membership')} /><Divider /><MenuRow icon="▤" title={lang === 'ar' ? 'سجل الأكل' : 'Food log'} description={lang === 'ar' ? 'سجل الوجبات والماكروز' : 'Track meals and macros'} onPress={() => openDetail('food')} /><Divider /><MenuRow icon="▧" title={lang === 'ar' ? 'صور التقدم' : 'Progress photos'} description={lang === 'ar' ? 'صور خاصة لمتابعة التقدم' : 'Private progress tracking'} onPress={() => openDetail('progress')} /><Divider /><MenuRow icon="＄" title={lang === 'ar' ? 'المدفوعات' : 'Payments'} description={lang === 'ar' ? 'إرسال ومراجعة المدفوعات' : 'Submit and track payments'} onPress={() => openDetail('payments')} /><Divider /><MenuRow icon="↗" title={t.messages} description={lang === 'ar' ? 'تواصل مع الكوتش' : 'Your coaching conversation'} onPress={() => openDetail('messages')} /><Divider /><MenuRow icon="◎" title={t.profile} description={lang === 'ar' ? 'الاسم واللغة والحساب' : 'Name, language and account'} onPress={() => openDetail('profile')} /><Divider /><MenuRow icon="⌑" title={lang === 'ar' ? 'الأمان وقفل التطبيق' : 'Security & app lock'} description={lang === 'ar' ? 'PIN والبصمة والقفل التلقائي' : 'PIN, biometrics and auto-lock'} onPress={() => openDetail('security')} />{['coach', 'admin'].includes(role) && <><Divider /><MenuRow icon="⌘" title={t.coachDashboard} description={lang === 'ar' ? 'إدارة الأعضاء والخطط' : 'Manage members and plans'} onPress={() => openDetail('coach')} /></>}{role === 'admin' && <><Divider /><MenuRow icon="⚙" title="Admin control" description="Activation codes and payment overview" onPress={() => openDetail('admin')} /></>}</GlassCard>
    <GlassCard><Text style={s.cardKicker}>PAYMENT / CONTACT</Text><Text style={s.cardTitle}>WhatsApp coaching desk</Text><Text style={s.cardDescription}>01112492372</Text><PrimaryButton title={t.contact} onPress={() => Linking.openURL('https://wa.me/201112492372?text=' + encodeURIComponent('Hi IRONX, I need help with my membership.'))} /><View style={{ height: 10 }} /><Text style={s.cardTitle}>InstaPay contact</Text><Text style={s.cardDescription}>01004876868</Text><SecondaryButton title={lang === 'ar' ? 'مشاركة رقم InstaPay' : 'Share InstaPay number'} onPress={() => Share.share({ message: 'IRONX InstaPay contact: 01004876868' })} /></GlassCard>
    <Pressable onPress={signOut} style={s.signOutButton}><Text style={s.signOutText}>{t.signOut}</Text></Pressable>
    <Text style={s.helperText}>IRONX APP · BUILD 1.0.0 · PRIVACY-FIRST BY DESIGN</Text>
  </View>;
}

function FeatureLockedScreen({ lang, onOpenMembership }: { lang: Lang; onOpenMembership: () => void }) {
  const ar = lang === 'ar';
  return <View style={{ gap: 16 }}><PageHeader kicker="IRONX / MEMBER ACCESS" title={ar ? 'الميزة دي ضمن العضوية' : 'Membership feature'} subtitle={ar ? 'الميزة دي متاحة للحسابات ذات العضوية النشطة. باقي الأدوات الأساسية تفضل متاحة مجانًا.' : 'This feature is included with an active membership. Core app tools remain free.'} rtl={ar} /><GlassCard><Text style={s.cardTitle}>{ar ? 'افتح الميزة' : 'Unlock this feature'}</Text><Text style={s.cardDescription}>{ar ? 'راجع الباقات أو فعّل كود العضوية من صفحة العضوية.' : 'Review the plans or redeem your membership code.'}</Text><PrimaryButton title={ar ? 'عرض العضوية والباقات' : 'VIEW MEMBERSHIP'} onPress={onOpenMembership} /></GlassCard></View>;
}

function MembershipScreen({ lang, membership, specialAccess, memberName, memberId, code, setCode, onRedeem, onWhatsApp, busy }: any) {
  const rtl = lang === 'ar'; const t = copy[lang as Lang];
  return <View style={{ gap: 16 }}><PageHeader kicker="IRONX / MEMBERSHIP" title={t.membership} subtitle={lang === 'ar' ? 'اختار مستوى الدعم المناسب ليك.' : 'Choose the level of support that fits your training.'} rtl={rtl} />
    <GlassCard style={s.memberCard}><View style={s.rowBetween}><View><Text style={s.cardKicker}>DIGITAL MEMBER CARD</Text><Text style={s.memberCardName}>{memberName || 'IRONX Member'}</Text></View><View style={s.brandMark}><Text style={s.brandMarkText}>X</Text></View></View><View style={s.memberCardLine} /><View style={s.rowBetween}><View><Text style={s.memberCardMeta}>MEMBER ID</Text><Text style={s.memberCardId}>{memberId ? String(memberId).slice(0, 8).toUpperCase() : 'PREVIEW'}</Text></View><View><Text style={s.memberCardMeta}>STATUS</Text><Text style={s.memberCardId}>{specialAccess ? 'SPECIAL ACCESS' : String(membership?.status || 'PENDING').toUpperCase()}</Text></View></View><SecondaryButton title={lang === 'ar' ? 'مشاركة بيانات العضوية' : 'Share membership details'} onPress={() => Share.share({ message: `IRONX digital membership\nName: ${memberName || 'IRONX Member'}\nMember ID: ${memberId || 'PREVIEW'}\nPlan: ${membership?.plan_code || 'Not activated'}\nStatus: ${membership?.status || 'pending'}` })} /></GlassCard>
    {membership && <GlassCard><Text style={s.cardKicker}>CURRENT STATUS</Text><View style={s.rowBetween}><Text style={s.bigCardTitle}>{membership.plan_code || 'Membership'}</Text><Text style={s.smallBadge}>{String(membership.status || 'pending').toUpperCase()}</Text></View><Text style={s.cardDescription}>{membership.ends_at ? `Ends ${new Date(membership.ends_at).toLocaleDateString()}` : 'Your account membership status.'}</Text></GlassCard>}
    <SectionTitle title={t.packages} subtitle="01 / 03" />
    {plans.map((p, i) => <GlassCard key={p.code} style={i === 1 ? s.featuredPlan : undefined}><View style={s.rowBetween}><Text style={s.cardKicker}>SYSTEM / {String(i + 1).padStart(2, '0')}</Text>{i === 1 && <Text style={s.smallBadge}>POPULAR</Text>}</View><Text style={s.planName}>{rtl ? p.ar : p.en}</Text><Text style={s.planCode}>{p.code}</Text><Text style={s.planPrice}>{p.price}</Text><Text style={s.cardDescription}>{rtl ? p.descriptionAr : p.description}</Text><PrimaryButton title={`${t.contact} · ${p.price}`} onPress={() => onWhatsApp(`Hi IRONX, I'm interested in the ${p.code} plan (${p.price}). Please confirm the current plan details and payment steps.`)} /></GlassCard>)}
    <GlassCard><Text style={s.cardKicker}>ACTIVATION</Text><Text style={s.cardTitle}>{t.activate}</Text><Text style={s.cardDescription}>{lang === 'ar' ? 'اكتب كود العضوية أو كود الوصول الكامل IXS. كل كود استخدام واحد.' : 'Enter a membership code or special full-access code (IXS). Each code is single-use.'}</Text><Field label={t.code} value={code} onChangeText={setCode} placeholder="IX-… / IXS-…" autoCapitalize="characters" /><PrimaryButton title={busy ? 'PLEASE WAIT…' : t.redeem} onPress={onRedeem} disabled={busy} /></GlassCard>
    <Text style={s.helperText}>Payments are confirmed by the coaching team. The app does not process card payments.</Text>
  </View>;
}

function ProfileScreen({ lang, name, setName, gender, setGender, avatarPath, avatarUrl, setAvatarPath, choosePhoto, accent, setAccent, save, signOut, busy }: any) {
  const t = copy[lang as Lang]; const ar = lang === 'ar';
  const presets = [require('./assets/avatars/avatar-01.png'), require('./assets/avatars/avatar-02.png'), require('./assets/avatars/avatar-03.png'), require('./assets/avatars/avatar-04.png'), require('./assets/avatars/avatar-05.png'), require('./assets/avatars/avatar-06.png')];
  const colors = ['#A5F36B', '#55A8FF', '#FF626B', '#FF9B42', '#B58CFF', '#42D6C5'];
  const presetIndex = /^preset:[1-6]$/.test(avatarPath || '') ? Number(avatarPath.split(':')[1]) - 1 : -1;
  const source = avatarUrl ? { uri: avatarUrl } : presetIndex >= 0 ? presets[presetIndex] : null;
  return <View style={{ gap: 16 }}><PageHeader kicker="IRONX / IDENTITY" title={t.profile} subtitle={ar ? 'غيّر اسمك وصورة حسابك.' : 'Update your display name and profile image.'} rtl={ar} /><GlassCard>
    <View style={{ alignItems: 'center', gap: 12 }}><View style={[s.profileAvatar, { overflow: 'hidden', borderColor: accent }]}>{source ? <Image source={source} style={{ width: 92, height: 92 }} /> : <Text style={s.profileAvatarText}>{(name || 'I').slice(0, 1).toUpperCase()}</Text>}</View><Text style={s.cardKicker}>{ar ? 'صورة الحساب' : 'PROFILE PHOTO'}</Text></View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginVertical: 12 }}>{presets.map((img: any, i: number) => <Pressable key={i} onPress={() => setAvatarPath(`preset:${i + 1}`)} style={{ borderWidth: avatarPath === `preset:${i + 1}` ? 2 : 1, borderColor: avatarPath === `preset:${i + 1}` ? accent : C.border, borderRadius: 40, padding: 3 }}><Image source={img} style={{ width: 48, height: 48, borderRadius: 24 }} /></Pressable>)}</View>
    <SecondaryButton title={ar ? 'اختيار صورة من الجهاز' : 'CHOOSE PHOTO FROM DEVICE'} onPress={choosePhoto} />
    <Field label={t.name} value={name} onChangeText={setName} placeholder="Your name" maxLength={60} />
    <Text style={s.fieldLabel}>{ar ? 'نوع الشخصية' : 'AVATAR TYPE'}</Text><View style={s.langOptions}><Pressable onPress={() => setGender('male')} style={[s.planTypeButton, gender === 'male' && s.planTypeActive]}><Text style={[s.secondaryButtonText, gender === 'male' && { color: C.green }]}>{ar ? 'ولد' : 'MALE'}</Text></Pressable><Pressable onPress={() => setGender('female')} style={[s.planTypeButton, gender === 'female' && s.planTypeActive]}><Text style={[s.secondaryButtonText, gender === 'female' && { color: C.green }]}>{ar ? 'بنت' : 'FEMALE'}</Text></Pressable></View>
    <PrimaryButton title={busy ? 'SAVING…' : t.save} onPress={save} disabled={busy || !name.trim()} />
  </GlassCard><GlassCard><Text style={s.cardTitle}>{ar ? 'لون التطبيق' : 'APP ACCENT COLOR'}</Text><Text style={s.cardDescription}>{ar ? 'اختار اللون اللي يظهر في الأزرار والعناصر الرئيسية.' : 'Choose the accent used by buttons and highlights.'}</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 14 }}>{colors.map(color => <Pressable key={color} onPress={() => setAccent(color)} accessibilityRole="button" accessibilityLabel={`Accent ${color}`} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: color, borderWidth: accent === color ? 4 : 1, borderColor: accent === color ? C.text : C.border }} />)}</View></GlassCard><GlassCard><Text style={s.cardTitle}>{t.language}</Text><Text style={s.cardDescription}>{ar ? 'استخدم زر اللغة في أعلى التطبيق للتبديل.' : 'Use the language toggle in the app header to switch languages.'}</Text></GlassCard><Pressable onPress={signOut} style={s.signOutButton}><Text style={s.signOutText}>{t.signOut}</Text></Pressable></View>;
}

function MessagesScreen({ lang, role, messages, input, setInput, send, busy }: any) {
  const rtl = lang === 'ar';
  return <View style={{ gap: 16 }}><PageHeader kicker="IRONX / COACH LINK" title={copy[lang as Lang].messages} subtitle={lang === 'ar' ? 'رسائلك مع الكوتش محفوظة في حسابك.' : 'Keep coaching conversations connected to your account.'} rtl={rtl} /><View style={s.messagesList}>{messages.length === 0 ? <EmptyState title={copy[lang as Lang].emptyMessages} subtitle={lang === 'ar' ? 'اكتب أول رسالة للكوتش من الأسفل.' : 'Send your first message below.'} /> : messages.map((m: any) => <View key={m.id} style={[s.chatBubble, m.is_mine ? s.userBubble : s.aiBubble]}><Text style={s.chatRole}>{m.is_mine ? (lang === 'ar' ? 'أنت' : 'YOU') : 'COACH'}</Text><Text style={s.chatText}>{m.message}</Text><Text style={s.messageDate}>{new Date(m.created_at).toLocaleString()}</Text></View>)}</View><View style={s.composer}><TextInput value={input} onChangeText={setInput} placeholder={copy[lang as Lang].sendMessage} placeholderTextColor={C.muted} style={[s.composerInput, rtl && s.rtlText]} multiline maxLength={4000} /><Pressable onPress={send} disabled={busy || !input.trim()} style={s.sendButton}><Text style={s.sendButtonText}>{busy ? '…' : '↑'}</Text></Pressable></View><Text style={s.helperText}>Messages are private to the member and coaching team under the database access policies.</Text></View>;
}

function CoachScreen({ supabase, userId, lang, members, selectedMember, setSelectedMember, messages, input, setInput, send, checkin, setCheckin, saveCheckin, planType, setPlanType, planTitle, setPlanTitle, planSummary, setPlanSummary, planContent, setPlanContent, savePlan, busy }: any) {
  const [specialCode, setSpecialCode] = useState('');
  const [specialMessage, setSpecialMessage] = useState('');
  const [visibleAt, setVisibleAt] = useState(new Date(Date.now() + 60 * 60 * 1000).toISOString());
  const [specialBusy, setSpecialBusy] = useState(false);
  const createSpecialCode = async () => {
    if (!supabase || !userId) return;
    setSpecialBusy(true);
    try { const { data, error } = await supabase.rpc('ironx_create_special_access_code'); if (error) throw error; const row = Array.isArray(data) ? data[0] : data; if (!row?.code) throw new Error('No code returned.'); setSpecialCode(row.code); Alert.alert(lang === 'ar' ? 'الكود اتعمل' : 'Special code created', lang === 'ar' ? 'الكود استخدام واحد ومش بينتهي. انسخه وابعته للشخص المقصود.' : 'One-time, non-expiring code. Copy it and share it only with the intended person.'); }
    catch (e: any) { Alert.alert('IRONX', e?.message || 'Could not create special code.'); } finally { setSpecialBusy(false); }
  };
  const scheduleSpecialMessage = async () => {
    if (!supabase || !userId || !selectedMember) return Alert.alert('IRONX', lang === 'ar' ? 'اختار العميلة الأول.' : 'Select a member first.');
    if (!specialMessage.trim()) return Alert.alert('IRONX', lang === 'ar' ? 'اكتب الرسالة الأول.' : 'Write a message first.');
    const date = new Date(visibleAt); if (Number.isNaN(date.getTime())) return Alert.alert('IRONX', lang === 'ar' ? 'صيغة التاريخ غير صحيحة.' : 'Invalid date/time.');
    setSpecialBusy(true); try { const { error } = await supabase.from('ironx_special_messages').insert({ member_id: selectedMember, sender_id: userId, body: specialMessage.trim().slice(0,2000), visible_at: date.toISOString() }); if (error) throw error; setSpecialMessage(''); Alert.alert('IRONX', lang === 'ar' ? 'الرسالة اتجدولت.' : 'Message scheduled.'); } catch (e: any) { Alert.alert('IRONX', e?.message || 'Could not schedule message.'); } finally { setSpecialBusy(false); }
  };
  const rtl = lang === 'ar';
  return <View style={{ gap: 16 }}><PageHeader kicker="IRONX / COACH CONTROL" title={copy[lang as Lang].coachDashboard} subtitle={lang === 'ar' ? 'قائمة الأعضاء والمتابعة.' : 'Member list, plans, messages and check-ins.'} rtl={rtl} />
  <GlassCard><Text style={s.cardTitle}>{lang === 'ar' ? 'كود IRONX الكامل' : 'Special full-access code'}</Text><Text style={s.cardDescription}>{lang === 'ar' ? 'ينشئ كود استخدام واحد بدون تاريخ انتهاء. يفتح كل مميزات التطبيق والمساحة الشخصية.' : 'Creates a single-use, non-expiring code that unlocks all app features and Personal Space.'}</Text><PrimaryButton title={specialBusy ? '…' : (lang === 'ar' ? 'إنشاء كود خاص' : 'GENERATE SPECIAL CODE')} onPress={createSpecialCode} disabled={specialBusy} />{specialCode ? <><Text selectable style={[s.cardTitle,{color:C.green}]}>{specialCode}</Text><SecondaryButton title={lang === 'ar' ? 'مشاركة الكود' : 'SHARE CODE'} onPress={() => Share.share({message:`IRONX Special Full Access: ${specialCode}`})} /></> : null}</GlassCard>
  <GlassCard><Text style={s.cardTitle}>{lang === 'ar' ? 'رسالة مجدولة' : 'Schedule a coach message'}</Text><Text style={s.cardDescription}>{lang === 'ar' ? 'الرسالة تظهر في المساحة الشخصية للعميلة في الموعد المحدد، حتى لو أنت Offline.' : 'The message appears in the member’s Personal Space at the chosen time, even when you are offline.'}</Text><Field label={lang === 'ar' ? 'الرسالة' : 'Message'} value={specialMessage} onChangeText={setSpecialMessage} placeholder={lang === 'ar' ? 'اكتب رسالة...' : 'Write a message...'} multiline /><Field label={lang === 'ar' ? 'موعد الظهور (ISO)' : 'Visible at (ISO date/time)'} value={visibleAt} onChangeText={setVisibleAt} placeholder="2026-12-21T10:00:00+02:00" /><PrimaryButton title={specialBusy ? '…' : (lang === 'ar' ? 'جدولة الرسالة' : 'SCHEDULE MESSAGE')} onPress={scheduleSpecialMessage} disabled={specialBusy || !selectedMember || !specialMessage.trim()} /></GlassCard>
  <GlassCard><Text style={s.cardKicker}>{copy[lang as Lang].memberList}</Text>{members.length === 0 ? <Text style={s.cardDescription}>{copy[lang as Lang].noMembers}</Text> : members.map((m: Profile) => <Pressable key={m.id} onPress={() => setSelectedMember(m.id)} style={[s.memberRow, selectedMember === m.id && s.memberRowSelected]}><View style={s.memberAvatar}><Text style={s.memberAvatarText}>{(m.display_name || 'M').slice(0, 1).toUpperCase()}</Text></View><View style={{ flex: 1 }}><Text style={s.exerciseName}>{m.display_name || 'Member'}</Text><Text style={s.exerciseMeta}>{m.phone || m.id.slice(0, 8)}</Text></View><Text style={s.exerciseArrow}>{selectedMember === m.id ? '✓' : '›'}</Text></Pressable>)}</GlassCard>
    {selectedMember && <><GlassCard><Text style={s.cardTitle}>Assign a plan</Text><Text style={s.cardDescription}>Choose exercises or foods from the searchable catalogue, arrange the plan, then assign it directly to this member.</Text><View style={s.langOptions}><Pressable onPress={() => setPlanType('workout')} style={[s.planTypeButton, planType === 'workout' && s.planTypeActive]}><Text style={[s.secondaryButtonText, planType === 'workout' && { color: C.green }]}>Training</Text></Pressable><Pressable onPress={() => setPlanType('nutrition')} style={[s.planTypeButton, planType === 'nutrition' && s.planTypeActive]}><Text style={[s.secondaryButtonText, planType === 'nutrition' && { color: C.green }]}>Nutrition</Text></Pressable></View><Field label="Plan title" value={planTitle} onChangeText={setPlanTitle} placeholder="e.g. Upper / Lower split" /><Field label="Summary" value={planSummary} onChangeText={setPlanSummary} placeholder="Main goal and instructions" multiline /><CoachPlanBuilder type={planType} value={planContent} onChange={setPlanContent} lang={lang as 'ar'|'en'} /><PrimaryButton title={busy ? 'SAVING…' : 'ASSIGN PLAN'} onPress={savePlan} disabled={busy} /></GlassCard><GlassCard><Text style={s.cardTitle}>Member conversation</Text>{messages.map((m: any) => <View key={m.id} style={s.messageLine}><Text style={s.chatRole}>{m.is_mine ? 'COACH' : 'MEMBER'}</Text><Text style={s.chatText}>{m.message}</Text></View>)}<View style={s.composer}><TextInput value={input} onChangeText={setInput} placeholder="Reply to member…" placeholderTextColor={C.muted} style={s.composerInput} multiline /><Pressable onPress={send} disabled={busy || !input.trim()} style={s.sendButton}><Text style={s.sendButtonText}>↑</Text></Pressable></View></GlassCard><GlassCard><Text style={s.cardTitle}>Progress check-in</Text><Field label={copy[lang as Lang].checkin} value={checkin} onChangeText={setCheckin} placeholder="Training, recovery, questions…" multiline /><PrimaryButton title={copy[lang as Lang].saveCheckin} onPress={saveCheckin} disabled={busy} /></GlassCard></>}
    {!selectedMember && <EmptyState title={copy[lang as Lang].chooseMember} subtitle="Coach access is controlled by the profile role in Supabase." />}
  </View>;
}

function PageHeader({ kicker, title, subtitle, rtl }: any) { return <View style={{ gap: 8, marginBottom: 4 }}><Text style={[s.cardKicker, rtl && { textAlign: 'right' }]}>{kicker}</Text><Text style={[s.pageTitle, rtl && s.rtlText]}>{title}</Text><Text style={[s.pageSubtitle, rtl && s.rtlText]}>{subtitle}</Text></View>; }
function SectionTitle({ title, subtitle }: any) { return <View style={s.rowBetween}><Text style={s.sectionTitle}>{title}</Text><Text style={s.sectionSubtitle}>{subtitle}</Text></View>; }
function GlassCard({ children, style }: any) {
  return (
    <View style={[s.glassCard, style]}>
      <BlurView intensity={18} tint="dark" pointerEvents="none" style={StyleSheet.absoluteFillObject} />
      <View pointerEvents="none" style={s.glassCardSheen} />
      {children}
    </View>
  );
}
function Field({ label, ...props }: any) { return <View style={s.fieldWrap}><Text style={s.fieldLabel}>{label}</Text><TextInput {...props} placeholderTextColor={C.muted} style={[s.fieldInput, props.multiline && { minHeight: 88, textAlignVertical: 'top' }]} /></View>; }
function PrimaryButton({ title, onPress, disabled }: any) { return <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [s.primaryButton, { backgroundColor: C.green }, (pressed || disabled) && { opacity: 0.72 }]}><Text style={s.primaryButtonText}>{title}</Text><Text style={s.primaryButtonArrow}>↗</Text></Pressable>; }
function SecondaryButton({ title, onPress }: any) { return <Pressable onPress={onPress} style={s.secondaryButton}><Text style={s.secondaryButtonText}>{title}</Text></Pressable>; }
function QuickCard({ icon, title, subtitle, onPress }: any) { return <Pressable onPress={onPress} style={({ pressed }) => [s.quickCard, pressed && { opacity: 0.8 }]}><View style={s.quickIcon}><Text style={s.quickIconText}>{icon}</Text></View><Text style={s.quickTitle}>{title}</Text><Text style={s.quickSubtitle} numberOfLines={2}>{subtitle}</Text><Text style={s.quickArrow}>OPEN ↗</Text></Pressable>; }
function EmptyState({ title, subtitle }: any) { return <GlassCard style={s.emptyState}><View style={s.emptyMark}><Text style={s.emptyMarkText}>X</Text></View><Text style={s.cardTitle}>{title}</Text><Text style={s.cardDescription}>{subtitle}</Text></GlassCard>; }
function Metric({ label, value, unit }: any) { return <View style={s.metric}><Text style={s.metricLabel}>{label}</Text><Text style={s.metricValue}>{value}<Text style={s.metricUnit}> {unit}</Text></Text></View>; }
function MenuRow({ icon, title, description, onPress }: any) { return <Pressable onPress={onPress} style={s.menuRow}><View style={s.menuIcon}><Text style={s.menuIconText}>{icon}</Text></View><View style={{ flex: 1 }}><Text style={s.cardTitle}>{title}</Text><Text style={s.cardDescription}>{description}</Text></View><Text style={s.exerciseArrow}>›</Text></Pressable>; }
function Divider() { return <View style={s.divider} />; }
function escapeHtml(value: string) { return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch)); }

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg }, loading: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 14 },
  appHeader: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: C.border },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 }, brandMark: { width: 36, height: 36, borderWidth: 1.5, borderColor: C.green, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(165,243,107,0.07)', transform: [{ rotate: '-7deg' }] },
  brandMarkText: { color: C.green, fontWeight: '900', fontSize: 23, transform: [{ rotate: '7deg' }] }, brand: { color: C.text, fontWeight: '900', fontSize: 21, letterSpacing: 2.2 }, brandSub: { color: C.muted, fontSize: 7, letterSpacing: 2.4, marginTop: 1 },
  langButton: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: C.border, backgroundColor: 'rgba(255,255,255,0.035)' }, langButtonText: { color: C.text, fontWeight: '700', fontSize: 12 },
  page: { padding: 18, paddingBottom: 118, gap: 18 }, tabBar: { flexDirection: 'row', backgroundColor: '#0C0F0D', borderTopColor: C.border, borderTopWidth: 1, paddingTop: 8, paddingBottom: Platform.OS === 'ios' ? 22 : 10, paddingHorizontal: 5 }, tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 7, borderRadius: 12 }, tabItemActive: { backgroundColor: 'rgba(165,243,107,0.07)' }, tabIcon: { fontSize: 20, color: C.muted, fontWeight: '700' }, tabLabel: { fontSize: 10, color: C.muted, fontWeight: '600' },
  homeHero: { borderRadius: 22, overflow: 'hidden', backgroundColor: '#121814', padding: 20, borderWidth: 1, borderColor: 'rgba(165,243,107,0.22)', minHeight: 300, justifyContent: 'center' }, heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 20 }, greenDot: { width: 6, height: 6, borderRadius: 4, backgroundColor: C.green }, heroBadgeText: { color: C.silver, fontSize: 9, letterSpacing: 2, fontWeight: '700' }, homeHello: { color: C.green, fontSize: 10, letterSpacing: 1.8, fontWeight: '800', marginBottom: 10 }, homeBig: { color: C.text, fontSize: 32, lineHeight: 35, fontWeight: '900', letterSpacing: -0.9 }, homeSub: { color: '#B4BEB7', fontSize: 12, marginTop: 12, lineHeight: 18 }, heroDivider: { height: 1, backgroundColor: 'rgba(220,235,225,0.16)', marginTop: 22, marginBottom: 15 }, heroStats: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, statValue: { color: C.text, fontSize: 14, fontWeight: '900', letterSpacing: 1 }, statLabel: { color: C.muted, fontSize: 8, letterSpacing: 1.2, marginTop: 5 }, statDivider: { height: 28, width: 1, backgroundColor: C.border },
  sectionTitle: { color: C.text, fontWeight: '900', fontSize: 15, letterSpacing: 1 }, sectionSubtitle: { color: C.green, fontWeight: '700', fontSize: 9, letterSpacing: 1.4 }, twoCards: { flexDirection: 'row', gap: 12 }, quickCard: { flex: 1, minHeight: 158, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: C.border, backgroundColor: C.panel }, quickIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: 'rgba(165,243,107,0.1)', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }, quickIconText: { color: C.green, fontSize: 20, fontWeight: '800' }, quickTitle: { color: C.text, fontSize: 13, fontWeight: '800', marginBottom: 5 }, quickSubtitle: { color: C.muted, fontSize: 10, lineHeight: 15, flex: 1 }, quickArrow: { color: C.green, fontSize: 8, letterSpacing: 1.4, fontWeight: '900', marginTop: 13 },
  glassCard: { borderRadius: 20, borderWidth: 1, borderColor: 'rgba(220,240,226,0.16)', backgroundColor: 'rgba(17,23,19,0.76)', padding: 17, gap: 10, overflow: 'hidden' }, glassCardSheen: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: 'rgba(255,255,255,0.12)' }, consistencyCard: { borderColor: 'rgba(165,243,107,0.28)', backgroundColor: 'rgba(17,25,19,0.96)' }, streakCircle: { width: 78, height: 78, borderRadius: 26, borderWidth: 1, borderColor: 'rgba(165,243,107,0.42)', backgroundColor: 'rgba(165,243,107,0.09)', alignItems: 'center', justifyContent: 'center', marginStart: 10 }, streakNumber: { color: C.green, fontSize: 29, lineHeight: 32, fontWeight: '900' }, streakLabel: { color: C.muted, fontSize: 7, fontWeight: '900', letterSpacing: 1 }, weekProgressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 5 }, weekProgressLabel: { color: C.silver, fontSize: 9, flex: 1 }, weekProgressValue: { color: C.green, fontSize: 10, fontWeight: '900' }, progressTrack: { height: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.07)', overflow: 'hidden' }, progressFill: { height: 6, borderRadius: 8, backgroundColor: C.green }, featuredPlan: { borderColor: 'rgba(165,243,107,0.45)', backgroundColor: 'rgba(23,31,24,0.97)' }, cardKicker: { color: C.green, fontSize: 9, letterSpacing: 1.8, fontWeight: '900' }, cardTitle: { color: C.text, fontSize: 15, fontWeight: '800' }, bigCardTitle: { color: C.text, fontSize: 22, fontWeight: '900', letterSpacing: -0.5 }, cardDescription: { color: C.muted, fontSize: 12, lineHeight: 18 }, rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, roundIcon: { width: 44, height: 44, borderRadius: 16, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.04)' }, roundIconText: { color: C.green, fontSize: 22, fontWeight: '800' }, quote: { paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center' }, quoteMark: { color: C.green, fontSize: 32, fontWeight: '900', height: 24 }, quoteText: { color: C.silver, fontWeight: '900', fontSize: 12, letterSpacing: 1.5, textAlign: 'center' }, quoteSub: { color: C.muted, fontSize: 8, letterSpacing: 1.7, marginTop: 8 }, quickLinks: { flexDirection: 'row', gap: 10 },
  pageTitle: { color: C.text, fontSize: 29, fontWeight: '900', letterSpacing: -0.8 }, pageSubtitle: { color: C.muted, fontSize: 12, lineHeight: 19 }, rtlText: { textAlign: 'right', writingDirection: 'rtl' }, backButton: { alignSelf: 'flex-start', paddingVertical: 7, paddingHorizontal: 11, borderRadius: 10, backgroundColor: C.panel2, borderWidth: 1, borderColor: C.border }, backText: { color: C.green, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  exerciseRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: C.border }, exerciseNum: { width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(165,243,107,0.08)', alignItems: 'center', justifyContent: 'center' }, exerciseNumText: { color: C.green, fontSize: 10, fontWeight: '900' }, exerciseName: { color: C.text, fontSize: 12, fontWeight: '800' }, exerciseMeta: { color: C.muted, fontSize: 10, marginTop: 4 }, exerciseArrow: { color: C.green, fontSize: 20 }, smallBadge: { color: C.green, fontSize: 8, letterSpacing: 1, fontWeight: '900', borderColor: 'rgba(165,243,107,0.28)', borderWidth: 1, borderRadius: 6, overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 4 },
  emptyState: { alignItems: 'center', paddingVertical: 34 }, emptyMark: { width: 48, height: 48, borderRadius: 16, borderWidth: 1, borderColor: C.green2, alignItems: 'center', justifyContent: 'center', marginBottom: 6 }, emptyMarkText: { color: C.green, fontSize: 28, fontWeight: '900' }, helperText: { color: C.muted, fontSize: 10, lineHeight: 16 }, nutritionStats: { flexDirection: 'row', gap: 10, marginTop: 12 }, metric: { flex: 1, padding: 12, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.035)' }, metricLabel: { color: C.muted, fontSize: 8, letterSpacing: 1.3 }, metricValue: { color: C.text, fontSize: 20, fontWeight: '900', marginTop: 6 }, metricUnit: { color: C.green, fontSize: 10 },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 }, aiIcon: { width: 44, height: 44, borderRadius: 15, backgroundColor: 'rgba(165,243,107,0.12)', alignItems: 'center', justifyContent: 'center' }, aiIconText: { color: C.green, fontSize: 25 }, onlineDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.green }, chatList: { gap: 10 }, aiEmpty: { alignItems: 'center', paddingVertical: 20, gap: 10 }, aiEmptyIcon: { color: C.green, fontSize: 34 }, promptRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 4 }, promptChip: { borderWidth: 1, borderColor: C.border, borderRadius: 30, paddingVertical: 8, paddingHorizontal: 12 }, promptText: { color: C.silver, fontSize: 10 }, chatBubble: { maxWidth: '92%', borderWidth: 1, borderColor: C.border, borderRadius: 15, padding: 12, gap: 5 }, userBubble: { alignSelf: 'flex-end', backgroundColor: 'rgba(165,243,107,0.09)', borderColor: 'rgba(165,243,107,0.22)' }, aiBubble: { alignSelf: 'flex-start', backgroundColor: C.panel }, chatRole: { color: C.green, fontSize: 8, fontWeight: '900', letterSpacing: 1.3 }, chatText: { color: C.text, fontSize: 12, lineHeight: 18 }, composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, borderRadius: 17, borderWidth: 1, borderColor: C.border, backgroundColor: '#111512', padding: 7 }, composerInput: { flex: 1, minHeight: 42, maxHeight: 120, color: C.text, fontSize: 12, paddingHorizontal: 9, paddingTop: 10, paddingBottom: 8 }, sendButton: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: C.green }, sendButtonText: { color: '#0A1008', fontSize: 22, fontWeight: '900' },
  fieldWrap: { gap: 7, marginTop: 3 }, fieldLabel: { color: C.silver, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 }, fieldInput: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: C.border, backgroundColor: 'rgba(0,0,0,0.22)', color: C.text, paddingHorizontal: 12, paddingVertical: 11, fontSize: 12 }, primaryButton: { minHeight: 48, borderRadius: 13, backgroundColor: C.green, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }, primaryButtonText: { color: '#10170C', fontSize: 10, fontWeight: '900', letterSpacing: 1.1 }, primaryButtonArrow: { color: '#10170C', fontSize: 18, fontWeight: '900' }, secondaryButton: { flex: 1, minHeight: 43, borderRadius: 12, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 }, secondaryButtonText: { color: C.text, fontSize: 11, fontWeight: '800' },
  memberCard: { backgroundColor: 'rgba(24,31,26,0.96)', borderColor: 'rgba(165,243,107,0.28)' }, memberCardName: { color: C.text, fontSize: 19, fontWeight: '900', marginTop: 7 }, memberCardLine: { height: 1, backgroundColor: 'rgba(165,243,107,0.25)', marginVertical: 8 }, memberCardMeta: { color: C.muted, fontSize: 8, letterSpacing: 1.5, fontWeight: '800' }, memberCardId: { color: C.silver, fontSize: 11, fontWeight: '900', marginTop: 5 }, planTypeButton: { flex: 1, minHeight: 42, borderRadius: 12, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' }, planTypeActive: { borderColor: 'rgba(165,243,107,0.42)', backgroundColor: 'rgba(165,243,107,0.08)' }, planName: { color: C.text, fontSize: 24, fontWeight: '900', letterSpacing: -0.5 }, planCode: { color: C.green, fontSize: 9, fontWeight: '900', letterSpacing: 2 }, planPrice: { color: C.silver, fontSize: 19, fontWeight: '900', marginTop: 2 }, signOutButton: { alignItems: 'center', padding: 15, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,140,140,0.24)' }, signOutText: { color: C.red, fontWeight: '800', fontSize: 11 }, langOptions: { flexDirection: 'row', gap: 10 }, menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 }, menuIcon: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, borderColor: C.border, alignItems: 'center', justifyContent: 'center' }, menuIconText: { color: C.green, fontSize: 18 }, divider: { height: 1, backgroundColor: C.border }, memberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border, paddingHorizontal: 7, borderRadius: 10 }, memberRowSelected: { backgroundColor: 'rgba(165,243,107,0.08)' }, memberAvatar: { width: 34, height: 34, borderRadius: 12, backgroundColor: 'rgba(165,243,107,0.12)', alignItems: 'center', justifyContent: 'center' }, memberAvatarText: { color: C.green, fontWeight: '900' }, messageLine: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border, gap: 4 }, messageDate: { color: C.muted, fontSize: 8, marginTop: 3 }, messagesList: { gap: 10, minHeight: 130 }, profileAvatar: { width: 62, height: 62, borderRadius: 22, backgroundColor: 'rgba(165,243,107,0.12)', borderWidth: 1, borderColor: 'rgba(165,243,107,0.3)', alignItems: 'center', justifyContent: 'center', marginBottom: 5 }, profileAvatarText: { color: C.green, fontSize: 28, fontWeight: '900' },
  demoRibbon: { position: 'absolute', top: Platform.OS === 'ios' ? 50 : 4, alignSelf: 'center', backgroundColor: 'rgba(165,243,107,0.14)', borderWidth: 1, borderColor: 'rgba(165,243,107,0.25)', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 }, demoRibbonText: { color: C.green, fontSize: 7, letterSpacing: 1, fontWeight: '900' },
  authBackground: { flex: 1, backgroundColor: C.bg }, authOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(4,7,5,0.82)' }, authTop: { paddingHorizontal: 20, paddingTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, authContent: { flex: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 22, gap: 14 }, eyebrow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }, eyebrowText: { color: C.silver, fontSize: 8, fontWeight: '800', letterSpacing: 1.7 }, heroTitle: { color: C.text, fontSize: 38, lineHeight: 39, fontWeight: '900', letterSpacing: -1.2, maxWidth: 340 }, heroSubtitle: { color: C.silver, fontSize: 13, marginBottom: 5 }, authCard: { backgroundColor: 'rgba(11,15,12,0.92)', borderColor: 'rgba(210,230,215,0.2)', padding: 16, gap: 13 }, authSwitch: { flexDirection: 'row', backgroundColor: '#080B09', borderRadius: 12, padding: 4, gap: 4 }, authSwitchItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 9 }, authSwitchActive: { backgroundColor: '#202820' }, authSwitchText: { color: C.muted, fontSize: 11, fontWeight: '700' }, authSwitchTextActive: { color: C.green }, demoButton: { alignItems: 'center', padding: 9 }, demoButtonText: { color: C.silver, fontSize: 11, fontWeight: '800' }, configNote: { color: C.muted, fontSize: 9, lineHeight: 14 }, authFoot: { color: C.muted, fontSize: 8, letterSpacing: 2, textAlign: 'center', marginTop: 2 }, muted: { color: C.muted, fontSize: 11 },
});
