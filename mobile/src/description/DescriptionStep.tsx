// Optional, consented patient text. It is checked on-device first, sent only after the assessment is complete and SAFE, and
// can be read by authorized doctors. The server retains it until the patient deletes it. It never answers a safety question.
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
import { useServer } from '../server/connection';
import { descriptionSender } from './adapter';
import type { TypedDescription } from './contract';
import { MAX_DESCRIPTION } from './contract';
import { canCheckLang, canCheckTyped } from './localDetector';
import { saveDraft, screenDraft, useDescription } from './state';

// Urgent help comes first, before consent to store anything on the demo server.
const CONSENT: TKey[] = ['describe.consentUrgent', 'describe.consentStays', 'describe.consentPhrases', 'describe.consentSkip',
  'describe.consentKept', 'describe.consentDemo'];

/** `intakeId` null: there is no saved assessment a danger phrase could hold, so typing is off. */
export function DescriptionStep({ intakeId, regionId, onDone }: { intakeId: string | null; regionId: string; onDone: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const urdu = useSettings((s) => s.language) === 'ur';
  const { consent, draft, saved, uploaded, agree, type } = useDescription();
  const [problem, setProblem] = useState<TKey | null>(null);
  const [ioMessage, setIoMessage] = useState<TKey | null>(null);
  const [busy, setBusy] = useState(false);
  const api = useServer((s) => s.api);
  const role = useServer((s) => s.identity?.role);
  const language = useSettings((s) => s.language ?? 'en');
  const region = regionKeyOf(regionId);
  const offReason: TKey | null = !canCheckTyped(region) ? 'describe.offArea'
    : !canCheckLang(region, language) ? 'describe.offLanguage'
      : !intakeId ? 'describe.offNoRecord' : null;

  // every way of leaving checks the words first: skip, Back, a redirect, and the app going to the background
  useEffect(() => {
    if (!intakeId) return undefined;
    const check = () => screenDraft(intakeId, regionId);
    const sub = AppState.addEventListener('change', (state) => { if (state !== 'active') check(); });
    return () => { sub.remove(); check(); };
  }, [intakeId, regionId]);

  // Restore the patient's server copy on this screen so it can be deleted after an app restart.
  useEffect(() => {
    if (!intakeId || !api || role !== 'patient' || useDescription.getState().saved) return;
    let active = true;
    void api.patientDescription(intakeId).then((remote) => {
      if (!active || !remote.stored) return;
      const remoteConsent = { version: remote.consentVersion, agreedAt: remote.agreedAt };
      const unknown = { state: 'unknown' as const, values: [] as string[] };
      const description: TypedDescription = {
        source: 'typed-description', rawText: remote.text, language: remote.language, translation: null,
        localCheck: { status: 'unavailable' }, serverOriginalCheck: { status: 'unavailable' }, serverTranslationCheck: { status: 'unavailable' },
        hitQuestionIds: [], unmappedTopicIds: [], coverage: 'universal_and_region',
        fields: { onset: unknown, character: unknown, aggravating: unknown }, consent: remoteConsent,
      };
      useDescription.setState({ saved: description, draft: remote.text, consent: remoteConsent, uploaded: true });
    }).catch(() => { if (active) setIoMessage('describe.notSent'); });
    return () => { active = false; };
  }, [intakeId, api, role]);

  function leave() {
    if (intakeId) screenDraft(intakeId, regionId);
    onDone();
  }

  async function save() {
    const result = saveDraft(intakeId!, regionId);
    setProblem(result === 'too_long' ? 'describe.tooLong' : result === 'not_checked' ? 'describe.offArea'
      : result === 'safety_hold' ? 'describe.safetyHold' : null);
    if (result === 'saved') {
      setIoMessage(null);
    }
  }

  async function removeSaved() {
    if (!saved) return;
    if (useDescription.getState().uploaded) {
      if (!api || role !== 'patient') { setIoMessage('describe.uploadOnly'); return; }
      setBusy(true); setIoMessage(null);
      try {
        await descriptionSender.delete(api, intakeId!);
        useDescription.setState({ saved: null, draft: '', screened: '', consent: null, uploaded: false });
        setIoMessage('describe.deleted');
      } catch {
        setIoMessage('describe.deleteFailed');
      } finally { setBusy(false); }
    } else {
      useDescription.setState({ saved: null, draft: '' });
    }
  }

  if (offReason && !uploaded) {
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
        <BotBubble>{t(uploaded ? 'describe.noted' : (ioMessage ?? 'describe.savedLocal'))}</BotBubble>
        {ioMessage && ioMessage !== 'describe.notSent' ? <AppText variant="secondary" color={colors.caution}>{t(ioMessage)}</AppText> : null}
        {uploaded ? <Button variant="outline" label={t(busy ? 'describe.deleting' : 'describe.deleteSaved')} disabled={busy} onPress={() => { void removeSaved(); }} /> : null}
        <Button label={t('common.continue')} onPress={onDone} />
        {!uploaded ? <Button variant="text" label={t('describe.change')} onPress={() => useDescription.setState({ saved: null })} /> : null}
      </View>
    );
  }

  if (!consent) {
    return (
      <View style={styles.stack}>
        {ioMessage ? <AppText variant="secondary" color={ioMessage === 'describe.deleted' ? colors.text : colors.caution}>{t(ioMessage)}</AppText> : null}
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
      {ioMessage ? <AppText variant="secondary" color={ioMessage === 'describe.deleted' ? colors.text : colors.caution}>{t(ioMessage)}</AppText> : null}
      <BotBubble>{t('describe.prompt')}</BotBubble>
      {/* no maxLength: it would cut a pasted text short without saying so */}
      <TextInput
        value={draft} onChangeText={(value) => { setProblem(null); setIoMessage(null); type(value); }} multiline
        accessibilityLabel={t('describe.inputLabel')} placeholderTextColor={colors.muted}
        style={[styles.input, urdu ? styles.rtl : null, { color: colors.text, borderColor: colors.lineStrong, backgroundColor: colors.surface }]}
      />
      <AppText variant="secondary" color={over ? colors.caution : colors.muted}>
        {t('describe.count', { n: draft.length, max: MAX_DESCRIPTION })}
      </AppText>
      {over || problem ? <AppText variant="secondary" color={colors.caution}>{t(over ? 'describe.tooLong' : problem!)}</AppText> : null}
      {busy ? <AppText variant="secondary" color={colors.muted}>{t('describe.sending')}</AppText> : null}
      <Button label={t('describe.keep')} disabled={busy || over || !draft.trim()} onPress={() => { void save(); }} />
      <Button variant="text" label={t('describe.skip')} onPress={leave} />
    </View>
  );
}

/** Upload a consented description only after AutoUploadNotice confirms the complete intake reached the server. */
export function DescriptionUpload({ intakeId }: { intakeId: string | null }) {
  const { saved, uploaded } = useDescription();
  const api = useServer((s) => s.api);
  const role = useServer((s) => s.identity?.role);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const t = useT();
  const { colors } = useTheme();
  const send = async () => {
    if (!intakeId || !saved || !api || role !== 'patient' || busy) return;
    setBusy(true); setFailed(false);
    try {
      const result = await descriptionSender.send(api, intakeId, saved);
      if (result.status !== 'acknowledged') throw new Error('not acknowledged');
      useDescription.setState({ uploaded: true });
    } catch { setFailed(true); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    if (!intakeId || !saved || uploaded) return undefined;
    const timer = setTimeout(() => { void send(); }, 0);
    return () => clearTimeout(timer);
  }, [intakeId, saved, uploaded]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!saved || uploaded || !intakeId) return null;
  return <View style={styles.stack}>
    <AppText variant="secondary" color={failed ? colors.caution : colors.muted}>{t(failed ? 'describe.notSent' : 'describe.sending')}</AppText>
    {failed ? <Button variant="outline" label={t('describe.retrySend')} disabled={busy} onPress={() => { void send(); }} /> : null}
  </View>;
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  lines: { gap: 8 },
  input: { minHeight: MIN_TAP * 2, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 16, textAlignVertical: 'top' },
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
});
