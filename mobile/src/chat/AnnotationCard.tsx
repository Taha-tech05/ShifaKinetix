// A doctor's 3D annotation in a conversation (Taha's decision, 2026-12-05): the pinned structures by name, the doctor's note (the
// reply text itself) and "View in 3D". Shown to the patient and to the doctor who sent it. Only names and the note: no level, score,
// percentage, condition or diagnosis word is ever drawn here (CLAUDE.md section 3). Presentation only.
import { Ionicons } from '@expo/vector-icons';
import { lazy, Suspense, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../components/AppText';
import { prettyId } from '../doctor/assessment';
import { formatMeshLabel } from '../screens/model3d/meshNameUtils';
import { useT } from '../store/settings';
import { enterDown } from '../ui/motion';
import { MIN_TOUCH } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';
import type { Annotation } from './annotation';

// The 3D viewer (three.js) loads only when the card's "View in 3D" is pressed: a chat that only shows the card never pays for it.
const Annotation3DModal = lazy(() => import('./Annotation3DModal').then((m) => ({ default: m.Annotation3DModal })));

/** Readable name of a pinned structure: the mesh name as the 3D body labels it ("Supraspinatus Muscle (Left)"), else prettyId. */
export function annotationName(id: string): string {
  const label = formatMeshLabel(id).replace(/Uscle/, 'Muscle'); // typo in the source model: "Scapular_part_of_deltoid_uscle"
  return label.trim() ? label : prettyId(id);
}

interface Props {
  annotation: Annotation;
  /** The doctor's note: the reply text. */
  note: string;
  /** True on the doctor's side (the sender): the header reads "3D annotation sent". */
  mine?: boolean;
  /** The preview in the doctor's annotate bar: no "View in 3D" (the body is already on screen). */
  noViewer?: boolean;
  testID?: string;
}

export function AnnotationCard({ annotation, note, mine = false, noViewer = false, testID = 'annotation-card' }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const names = annotation.structureIds.map(annotationName);
  const title = t(mine ? 'uxAnnotate.cardTitleSent' : 'uxAnnotate.cardTitle');
  return (
    <Animated.View entering={enterDown(reduceMotion)} testID={testID}
      style={[styles.row, mine ? styles.rowMine : null]}>
      <View style={[styles.card, { backgroundColor: colors.sheetSurface, borderColor: colors.line }]}>
        <View style={styles.header} accessible accessibilityRole="header" accessibilityLabel={title}>
          <Ionicons name="body-outline" size={18} color={colors.accentText} />
          <AppText variant="bodyStrong" color={colors.text} style={styles.flex}>{title}</AppText>
        </View>
        <View style={styles.chips} accessible accessibilityLabel={t('uxAnnotate.structuresLabel', { names: names.join(', ') })}>
          {names.map((n, i) => (
            <View key={`${annotation.structureIds[i]}`} style={[styles.chip, { backgroundColor: colors.involvedTint, borderColor: colors.involved }]}>
              <AppText variant="secondary" color={colors.involved} style={styles.bold}>{n}</AppText>
            </View>
          ))}
        </View>
        <AppText variant="body" color={colors.text}>{note}</AppText>
        {noViewer ? null : (
          <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={t('uxAnnotate.viewIn3d')} hitSlop={4}
            testID={`${testID}-view`} style={[styles.view, { borderColor: colors.accentFill, backgroundColor: colors.accentTint }]}>
            <Ionicons name="cube-outline" size={18} color={colors.accentText} />
            <AppText variant="secondary" color={colors.accentText} style={styles.bold}>{t('uxAnnotate.viewIn3d')}</AppText>
          </Pressable>
        )}
      </View>
      {open ? (
        <Suspense fallback={null}>
          <Annotation3DModal annotation={annotation} names={names} onClose={() => setOpen(false)} />
        </Suspense>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'flex-start' },
  rowMine: { justifyContent: 'flex-end' },
  card: { maxWidth: '92%', flexShrink: 1, gap: 10, padding: 14, borderRadius: 20, borderWidth: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flexShrink: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 28, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 999, borderWidth: 1 },
  view: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: MIN_TOUCH, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1 },
  bold: { fontWeight: '700' },
});
