import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C } from '../theme';
import { VideoView, useVideoPlayer } from 'expo-video';
const { getExerciseVideoUrl } = require('../lib/exerciseMedia') as { getExerciseVideoUrl: (exercise: { name_en?: string }) => string };
import { AnatomyModelViewport, type AnatomyStructure } from './AnatomyModelViewport';

type Layer = 'skeleton' | 'deep muscles' | 'superficial muscles';
type MuscleGuide = { functionEn: string; functionAr: string; exercises: string[]; helpers: string[] };
const GUIDES: Array<{ keys: string[]; guide: MuscleGuide }> = [
  { keys: ['pectoralis', 'chest'], guide: { functionEn: 'Moves the upper arm across the body and assists pushing.', functionAr: 'تحريك الذراع ناحية منتصف الجسم والمساعدة في حركات الدفع.', exercises: ['Push-up', 'Machine chest press', 'Dumbbell chest press'], helpers: ['Anterior deltoid', 'Triceps'] } },
  { keys: ['deltoid'], guide: { functionEn: 'Raises and guides the arm. The deltoid has anterior, lateral and posterior portions.', functionAr: 'رفع الذراع وتوجيهه، وتنقسم لأجزاء أمامي وجانبي وخلفي.', exercises: ['Lateral raise', 'Shoulder press', 'Reverse fly'], helpers: ['Trapezius', 'Rotator cuff'] } },
  { keys: ['biceps brachii'], guide: { functionEn: 'Bends the elbow and rotates the forearm so the palm faces upward.', functionAr: 'ثني الكوع وتدوير الساعد بحيث تتجه راحة اليد لأعلى.', exercises: ['Dumbbell curl', 'Cable curl', 'Hammer curl'], helpers: ['Brachialis', 'Brachioradialis'] } },
  { keys: ['triceps'], guide: { functionEn: 'Straightens the elbow. It has long, lateral and medial heads.', functionAr: 'فرد مفصل الكوع، وتتكون من ثلاثة رؤوس: طويل وجانبي وإنسي.', exercises: ['Cable pushdown', 'Overhead extension', 'Close-grip push-up'], helpers: ['Anconeus', 'Shoulder stabilizers'] } },
  { keys: ['rectus abdominis', 'transversus abdominis', 'external oblique', 'internal oblique'], guide: { functionEn: 'Brace the trunk, control spinal movement and resist unwanted rotation.', functionAr: 'تثبيت الجذع والتحكم في حركة العمود الفقري ومقاومة الدوران غير المرغوب.', exercises: ['Dead bug', 'Plank', 'Pallof press'], helpers: ['Diaphragm', 'Multifidus', 'Pelvic floor'] } },
  { keys: ['latissimus dorsi'], guide: { functionEn: 'Pulls the upper arm down and backward, as in pulldown and rowing patterns.', functionAr: 'سحب الذراع لأسفل وللخلف، زي حركات السحب والرو.', exercises: ['Lat Pulldown', 'Seated Cable Row', 'Wide-Grip Pull-Up', 'Straight-Arm Pulldown'], helpers: ['Biceps', 'Teres major', 'Rear deltoids'] } },
  { keys: ['trapezius'], guide: { functionEn: 'Moves and stabilizes the shoulder blades and assists neck posture.', functionAr: 'تحريك وتثبيت لوحي الكتف والمساعدة في وضع الرقبة.', exercises: ['Shrug', 'Face pull', 'Prone Y raise'], helpers: ['Rhomboids', 'Levator scapulae'] } },
  { keys: ['glute'], guide: { functionEn: 'Extends and stabilizes the hip and helps control single-leg movement.', functionAr: 'فرد مفصل الفخذ وتثبيت الحوض والتحكم في الحركة على رجل واحدة.', exercises: ['Glute bridge', 'Hip thrust', 'Step-up'], helpers: ['Hamstrings', 'Adductors'] } },
  { keys: ['quadriceps', 'rectus femoris', 'vastus'], guide: { functionEn: 'Straightens the knee. The quadriceps group contains four muscles.', functionAr: 'فرد الركبة، ومجموعة العضلة الرباعية بتتكون من أربع عضلات.', exercises: ['Squat', 'Leg extension', 'Split squat'], helpers: ['Gluteus maximus', 'Adductors'] } },
  { keys: ['hamstring', 'biceps femoris', 'semitendinosus', 'semimembranosus'], guide: { functionEn: 'Bends the knee and assists hip extension.', functionAr: 'ثني الركبة والمساعدة في فرد مفصل الفخذ.', exercises: ['Leg curl', 'Romanian deadlift', 'Hip hinge'], helpers: ['Gluteus maximus', 'Adductor magnus'] } },
  { keys: ['gastrocnemius', 'soleus'], guide: { functionEn: 'Points the foot downward and contributes to walking, jumping and balance.', functionAr: 'تحريك القدم لأسفل والمساعدة في المشي والقفز والاتزان.', exercises: ['Standing calf raise', 'Seated calf raise', 'Single-leg calf raise'], helpers: ['Tibialis posterior', 'Toe flexors'] } },
  { keys: ['tibialis anterior'], guide: { functionEn: 'Lifts the foot upward and helps control foot placement while walking.', functionAr: 'رفع مقدمة القدم والمساعدة في التحكم في وضع القدم أثناء المشي.', exercises: ['Tibialis raise', 'Heel walk', 'Band dorsiflexion'], helpers: ['Toe extensors', 'Calf complex'] } },
  { keys: ['brachioradialis', 'forearm'], guide: { functionEn: 'Controls wrist and finger movement and assists grip strength.', functionAr: 'التحكم في حركة الرسغ والأصابع والمساعدة في قوة القبضة.', exercises: ['Wrist curl', 'Reverse wrist curl', 'Farmer carry'], helpers: ['Biceps brachii', 'Brachialis'] } },
  { keys: ['sternocleidomastoid', 'splenius', 'scalene'], guide: { functionEn: 'Supports head posture and contributes to controlled neck movement.', functionAr: 'دعم وضع الرأس والمساعدة في حركة الرقبة بشكل متحكم فيه.', exercises: ['Gentle neck isometrics', 'Chin tuck', 'Controlled neck mobility'], helpers: ['Deep cervical stabilizers', 'Upper trapezius'] } },
];

function getGuide(name: string): MuscleGuide | null {
  const value = name.toLowerCase();
  return GUIDES.find(({ keys }) => keys.some((key) => value.includes(key)))?.guide ?? null;
}
function ExerciseVideoPlayer({ url }: { url: string }) {
  const player = useVideoPlayer(url);
  return <VideoView player={player} style={s.video} nativeControls contentFit="contain" />;
}

function ExerciseVideoCard({ name, ar }: { name: string; ar: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const url = getExerciseVideoUrl({ name_en: name });

  return (
    <View style={s.exerciseItem}>
      <Text style={s.exerciseName}>{name}</Text>
      {url ? (
        <>
          <Pressable
            onPress={() => setExpanded((value) => !value)}
            style={s.videoToggle}
          >
            <Text style={s.videoToggleText}>
              {expanded
                ? (ar ? 'إخفاء الفيديو' : 'Hide video')
                : (ar ? 'تشغيل الفيديو' : 'Play video')}
            </Text>
          </Pressable>
          {expanded ? <ExerciseVideoPlayer url={url} /> : null}
        </>
      ) : (
        <Text style={s.videoMissing}>
          {ar ? 'الفيديو غير متاح حاليًا لهذا التمرين' : 'Video not available for this exercise yet'}
        </Text>
      )}
    </View>
  );
}

function structureKey(part: AnatomyStructure | null) {
  return part ? `${part.fma || part.name}:${part.side || 'midline'}:${part.name}` : '';
}

export function AnatomyLabScreen({ lang }: { lang: 'ar' | 'en' }) {
  const ar = lang === 'ar';
  const [selected, setSelected] = useState<AnatomyStructure | null>(null);
  const [visibleLayers, setVisibleLayers] = useState<Layer[]>(['skeleton', 'superficial muscles']);
  const [xray, setXray] = useState(false);
  const [view, setView] = useState<'front' | 'back'>('front');
  const guide = useMemo(() => selected ? getGuide(selected.group || selected.name) : null, [selected]);
  const label = (en: string, arabic: string) => ar ? arabic : en;
  const toggleLayer = (layer: Layer) => setVisibleLayers((current) => current.includes(layer) ? current.filter((item) => item !== layer) : [...current, layer]);

  return <ScrollView contentContainerStyle={s.page}>
    <View style={s.header}>
      <Text style={s.kicker}>IRONX / ANATOMY LAB</Text>
      <Text style={s.title}>{label('Human Anatomy Explorer', 'معمل التشريح البشري')}</Text>
      <Text style={s.sub}>{label('A detailed anatomical reference with 634 individually named structures: superficial and deep muscles, tendons, cartilage and bones.', 'مرجع تشريحي تفصيلي فيه 634 تركيب منفصل بالاسم: عضلات سطحية وعميقة وأوتار وغضاريف وعظام.')}</Text>
    </View>

    <View style={s.viewerCard}>
      <View style={s.viewerTop}><Text style={s.viewerTitle}>{label('FULL-BODY E CORCHÉ MODEL', 'مجسم تشريحي كامل')}</Text><View style={s.live}><View style={s.dot}/><Text style={s.liveText}>3D</Text></View></View>
      <AnatomyModelViewport height={440} selectedKey={structureKey(selected)} visibleLayers={visibleLayers} xray={xray} view={view} onSelect={setSelected}/>
      <View style={s.viewControls}>
        <Pressable style={[s.control, view === 'front' && s.controlOn]} onPress={() => setView('front')}><Text style={[s.controlText, view === 'front' && s.controlTextOn]}>{label('FRONT', 'أمام')}</Text></Pressable>
        <Pressable style={[s.control, view === 'back' && s.controlOn]} onPress={() => setView('back')}><Text style={[s.controlText, view === 'back' && s.controlTextOn]}>{label('BACK', 'خلف')}</Text></Pressable>
        <Pressable style={[s.control, xray && s.controlOn]} onPress={() => { setXray((value) => !value); setVisibleLayers((current) => current.includes('deep muscles') ? current : [...current, 'deep muscles']); }}><Text style={[s.controlText, xray && s.controlTextOn]}>{label('X-RAY', 'أشعة')}</Text></Pressable>
      </View>
      <Text style={s.hint}>{label('Drag to rotate · pinch to zoom · tap any muscle, tendon or bone', 'اسحب للتدوير · قرّب بإصبعين · اضغط على أي عضلة أو وتر أو عظمة')}</Text>
    </View>

    <View style={s.card}>
      <Text style={s.section}>{label('ANATOMY LAYERS', 'طبقات التشريح')}</Text>
      <View style={s.chips}>
        <Pressable onPress={() => toggleLayer('superficial muscles')} style={[s.chip, visibleLayers.includes('superficial muscles') && s.chipOn]}><Text style={[s.chipText, visibleLayers.includes('superficial muscles') && s.chipTextOn]}>{label('Surface muscles', 'العضلات السطحية')}</Text></Pressable>
        <Pressable onPress={() => toggleLayer('deep muscles')} style={[s.chip, visibleLayers.includes('deep muscles') && s.chipOn]}><Text style={[s.chipText, visibleLayers.includes('deep muscles') && s.chipTextOn]}>{label('Deep muscles', 'العضلات العميقة')}</Text></Pressable>
        <Pressable onPress={() => toggleLayer('skeleton')} style={[s.chip, visibleLayers.includes('skeleton') && s.chipOn]}><Text style={[s.chipText, visibleLayers.includes('skeleton') && s.chipTextOn]}>{label('Skeleton', 'الهيكل العظمي')}</Text></Pressable>
      </View>
      <Text style={s.hint}>{label('Switch layers independently. X-ray fades the surface muscles to reveal deeper anatomy.', 'بدّل كل طبقة لوحدها. وضع الأشعة بيخفف ظهور العضلات السطحية عشان يوضح الطبقات الأعمق.')}</Text>
    </View>

    <View style={s.card}>
      <Text style={s.kicker}>{label('SELECTED STRUCTURE', 'التركيب المحدد')}</Text>
      <Text style={s.section}>{selected ? selected.name : label('Tap a structure in the model', 'اضغط على تركيب في المجسم')}</Text>
      {selected ? <>
        <Text style={s.meta}>{[selected.layer, selected.side, selected.tissue, selected.fma].filter(Boolean).join(' · ')}</Text>
        {selected.group ? <Text style={s.body}>{label('Muscle group: ', 'المجموعة العضلية: ')}{selected.group}</Text> : null}
        {guide ? <>
          <Text style={s.label}>{label('Function', 'الوظيفة')}</Text><Text style={s.body}>{label(guide.functionEn, guide.functionAr)}</Text>
          <Text style={s.label}>{label('Related exercises & videos', 'التمارين والفيديوهات')}</Text><View style={s.exerciseList}>{guide.exercises.map((exercise) => <ExerciseVideoCard key={exercise} name={exercise} ar={ar} />)}</View>
          <Text style={s.label}>{label('Supporting muscles', 'عضلات مساعدة')}</Text><Text style={s.body}>{guide.helpers.join(' · ')}</Text>
        </> : <Text style={s.body}>{label('This is a named anatomical structure in the reference model.', 'ده تركيب تشريحي مسجل بالاسم داخل المجسم المرجعي.')}</Text>}
        <Text style={s.meta}>{label('Source dataset: ', 'مصدر البيانات: ')}{selected.source || 'Écorché'}</Text>
      </> : <Text style={s.body}>{label('Select any individual mesh to inspect its anatomical name, side, layer and related movement information.', 'اختار أي جزء منفصل عشان تشوف اسمه التشريحي والناحية والطبقة والتمارين المرتبطة بيه.')}</Text>}
    </View>

    <Text style={s.credit}>Écorché (github.com/Charleeh/ecorche), CC BY-SA 4.0. Based on BodyParts3D, © The Database Center for Life Science, CC BY 4.0, and Z-Anatomy by Gauthier Kervyn, CC BY-SA 4.0.</Text>
    <Text style={s.disclaimer}>{label('Educational reference only. One adult reference model; not a diagnostic tool or a substitute for professional anatomy instruction.', 'مرجع تعليمي فقط، مبني على نموذج تشريحي مرجعي لبالغ، وليس أداة تشخيص أو بديلًا عن تعليم متخصص.')}</Text>
  </ScrollView>;
}

const s = StyleSheet.create({
  page: { padding: 16, paddingBottom: 44, gap: 13 }, header: { gap: 6 }, kicker: { color: C.green, fontSize: 9, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: C.text, fontSize: 24, fontWeight: '900' }, sub: { color: C.muted, fontSize: 12, lineHeight: 19 },
  viewerCard: { backgroundColor: '#080e0b', borderColor: C.border, borderWidth: 1, borderRadius: 20, padding: 10, gap: 10 },
  viewerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, viewerTitle: { color: C.silver, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 5 }, dot: { width: 6, height: 6, borderRadius: 5, backgroundColor: C.green }, liveText: { color: C.green, fontSize: 9, fontWeight: '900' },
  viewControls: { flexDirection: 'row', gap: 8 }, control: { flex: 1, borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingVertical: 9, alignItems: 'center' }, controlOn: { borderColor: C.green, backgroundColor: 'rgba(165,243,107,.1)' }, controlText: { color: C.silver, fontSize: 9, fontWeight: '900' }, controlTextOn: { color: C.green },
  hint: { color: C.muted, fontSize: 9, lineHeight: 15, textAlign: 'center' }, card: { backgroundColor: C.panel, borderColor: C.border, borderWidth: 1, borderRadius: 17, padding: 14, gap: 10 },
  section: { color: C.text, fontSize: 16, fontWeight: '900' }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { borderWidth: 1, borderColor: C.border, borderRadius: 30, paddingVertical: 9, paddingHorizontal: 12 }, chipOn: { borderColor: C.green, backgroundColor: 'rgba(165,243,107,.12)' }, chipText: { color: C.muted, fontSize: 10, fontWeight: '800' }, chipTextOn: { color: C.green },
  meta: { color: C.green, fontSize: 10, fontWeight: '800' }, body: { color: C.text, fontSize: 12, lineHeight: 19 }, label: { color: C.silver, fontSize: 11, fontWeight: '900', marginTop: 4 }, tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, tag: { color: C.green, backgroundColor: 'rgba(165,243,107,.09)', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 9, fontSize: 10 },
  exerciseList: { gap: 12 },
  exerciseItem: { gap: 7, padding: 10, borderRadius: 12, backgroundColor: '#080e0b', borderWidth: 1, borderColor: C.border },
  exerciseName: { color: C.text, fontSize: 12, fontWeight: '800' },
  video: { width: '100%', height: 190, backgroundColor: '#000', borderRadius: 9 },
  videoToggle: { alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: 'rgba(165,243,107,.10)', borderWidth: 1, borderColor: C.green },
  videoToggleText: { color: C.green, fontSize: 11, fontWeight: '800' },
  videoMissing: { color: C.muted, fontSize: 10, paddingVertical: 8 },
  credit: { color: C.muted, fontSize: 8, lineHeight: 12 }, disclaimer: { color: C.muted, fontSize: 9, lineHeight: 14 },
});
