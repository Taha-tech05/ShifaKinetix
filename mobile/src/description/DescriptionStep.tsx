// "Describe your pain in your own words": consent, then the box, then what happened to the words. Optional, with a skip at
// every stage (this is not a safety question). The patient is never told that anything was sent or that no danger was found.
// Draft, awaiting clinician review.
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import type { TKey } from '../i18n';
import { regionKeyOf } from '../regions/registry';
import { useSettings, useT } from '../store/settings';
import { MIN_TAP } from '../theme';
import { BotBubble, UserBubble } from '../ui/chat';
import { useTheme } from '../ui/ThemeProvider';
import { MAX_DESCRIPTION } from './contract';
import { canCheckTyped } from './localDetector';
import { saveDraft, screenDraft, useDescription } from './state';

// urgent help comes first: it is read before anyone agrees to type
const CONSENT: TKey[] = ['describe.consentUrgent', 'describe.consentStays', 'describe.consentPhrases', 'describe.consentSkip',
  'describe.consentKept', 'describe.consentDemo'];

/** `intakeId` null: there is no saved assessment a danger phrase could hold, so typing is off. */
export function DescriptionStep({ intakeId, regionId, onDone }: { intakeId: string | null; regionId: string; onDone: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const urdu = useSettings((s) => s.language) === 'ur';
  const { consent, draft, saved, agree, type } = useDescription();
  const [problem, setProblem] = useState<TKey | null>(null);
  const offReason: TKey | null = !canCheckTyped(regionKeyOf(regionId)) ? 'describe.offArea' : !intakeId ? 'describe.offNoRecord' : null;

  // every way of leaving checks the words first: skip, Back, a redirect, and the app going to the background
  useEffect(() => {
    if (!intakeId) return undefined;
    const check = () => screenDraft(intakeId, regionId);
    const sub = AppState.addEventListener('change', (state) => { if (state !== 'active') check(); });
    return () => { sub.remove(); check(); };
  }, [intakeId, regionId]);

  function leave() {
    if (intakeId) screenDraft(intakeId, regionId);
    onDone();
  }

  function save() {
    const result = saveDraft(intakeId!, regionId);
    setProblem(result === 'too_long' ? 'describe.tooLong' : result === 'not_checked' ? 'describe.offArea' : null);
  }

  if (offReason) {
    return (
      <View style={styles.stack}>
        <BotBubble>{t(offReason)}</BotBubble>
        <Button label={t('common.continue')} onPress={onDone} />
      </View>
    );
  }

  if (saved) {
    return (
      <View style={styles.stack}>
        <UserBubble text={saved.rawText} />
        <BotBubble>{t('describe.noted')}</BotBubble>
        <Button label={t('common.continue')} onPress={onDone} />
        <Button variant="text" label={t('describe.change')} onPress={() => useDescription.setState({ saved: null })} />
      </View>
    );
  }

  if (!consent) {
    return (
      <View style={styles.stack}>
        <BotBubble label={t('describe.consentTitle')}>
          <View style={styles.lines}>
            {CONSENT.map((key) => <AppText key={key} color={colors.text}>{t(key)}</AppText>)}
          </View>
        </BotBubble>
        <Button label={t('describe.agree')} onPress={agree} />
        <Button variant="outline" label={t('describe.decline')} onPress={onDone} />
      </View>
    );
  }

  const over = draft.length > MAX_DESCRIPTION;
  return (
    <View style={styles.stack}>
      <BotBubble>{t('describe.prompt')}</BotBubble>
      {/* no maxLength: it would cut a pasted text short without saying so */}
      <TextInput
        value={draft} onChangeText={(value) => { setProblem(null); type(value); }} multiline
        accessibilityLabel={t('describe.inputLabel')} placeholderTextColor={colors.muted}
        style={[styles.input, urdu ? styles.rtl : null, { color: colors.text, borderColor: colors.lineStrong, backgroundColor: colors.surface }]}
      />
      <AppText variant="secondary" color={over ? colors.caution : colors.muted}>
        {t('describe.count', { n: draft.length, max: MAX_DESCRIPTION })}
      </AppText>
      {over || problem ? <AppText variant="secondary" color={colors.caution}>{t(over ? 'describe.tooLong' : problem!)}</AppText> : null}
      <Button label={t('describe.keep')} disabled={over || !draft.trim()} onPress={save} />
      <Button variant="text" label={t('describe.skip')} onPress={leave} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  lines: { gap: 8 },
  input: { minHeight: MIN_TAP * 2, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 16, textAlignVertical: 'top' },
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
});
