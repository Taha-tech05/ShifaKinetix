// The doctor list, shown inside the conversation after the patient chooses a doctor. Everyone is shown the same list, in the
// order given: nothing is matched, ranked, sorted or filtered. Nothing here is ever needed for emergency help.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { RadioCard } from '../../components/RadioCard';
import { useT } from '../../store/settings';
import { BotBubble } from '../../ui/chat';
import type { DemoDoctor, DoctorDirectory, SendResult } from '../contract';
import { doctorDirectory } from './adapter';

interface Props {
  /** The assessment the server has confirmed. Null: there is none, so nothing can be sent. Undefined: still looking. */
  intakeId: string | null | undefined;
  /** After a danger sign: say that choosing must never be waited for. */
  urgent?: boolean;
  /** Called only after the server acknowledged the choice. */
  onAcknowledged?: () => void;
  directory?: DoctorDirectory;
}

const ANY = 'any';

export function DoctorList({ intakeId, urgent = false, onAcknowledged, directory = doctorDirectory }: Props) {
  const t = useT();
  const [doctors, setDoctors] = useState<DemoDoctor[] | 'failed' | null>(null);
  const [selected, setSelected] = useState<string>(ANY);
  const [state, setState] = useState<'idle' | 'sending' | SendResult['status']>('idle');

  useEffect(() => {
    let live = true;
    directory.list()
      // a list with anyone who is not marked as a demo doctor is refused whole: no real or unmarked name is ever shown
      .then((list) => { if (live) setDoctors(list.every((d) => d.demo === true) ? list : 'failed'); })
      .catch(() => { if (live) setDoctors('failed'); });
    return () => { live = false; };
  }, [directory]);

  const listed = Array.isArray(doctors) ? doctors : [];
  const nameOf = (id: string) => {
    const found = listed.find((d) => d.id === id);
    return found ? t('doctorList.name', { letter: found.letter }) : t('doctorList.any');
  };
  const pick = (id: string) => {
    if (state === 'sending' || state === 'acknowledged' || state === 'escalated') return;
    // an unavailable doctor cannot be chosen (SD-5); "any available doctor" always can
    if (listed.some((d) => d.id === id && d.available === false)) return;
    setSelected(id);
    setState('idle');
  };
  const confirm = async () => {
    if (state === 'sending' || state === 'acknowledged' || state === 'escalated' || !intakeId) return;
    setState('sending');
    let result: SendResult['status'] = 'not_sent';
    try {
      // without an assessment the server has confirmed there is nothing to send
      if (intakeId) result = (await directory.assign(intakeId, selected === ANY ? null : selected)).status;
    } catch { result = 'not_sent'; }
    setState(result);
    if (result === 'acknowledged' || result === 'escalated') onAcknowledged?.();
  };

  if (state === 'acknowledged') return <BotBubble>{t('doctorList.sent', { name: nameOf(selected) })}</BotBubble>;
  if (state === 'escalated') return <BotBubble tone="alert">{t('doctorList.escalated', { name: nameOf(selected) })}</BotBubble>;
  return (
    <View style={styles.stack}>
      <BotBubble>{t('doctorList.title')}</BotBubble>
      {!intakeId ? <BotBubble tone="caution">{t('doctorList.noAssessment')}</BotBubble> : null}
      {urgent ? <BotBubble tone="alert">{t('doctorList.urgentNote')}</BotBubble> : null}
      <BotBubble>{t('doctorList.same')}</BotBubble>
      {/* SD-4: who can see a case after a choice (approved wording, docs/review/zd-r8-doctor-list.md) */}
      <BotBubble tone="caution">{t('doctorList.access')}</BotBubble>
      <RadioCard icon="people-outline" title={t('doctorList.any')} sub={t('doctorList.anySub')} selected={selected === ANY} onPress={() => pick(ANY)} />
      {listed.map((d) => (
        <RadioCard key={d.id} icon="person-outline" tone="navy" title={t('doctorList.name', { letter: d.letter })}
          sub={d.available === false ? `${t('doctorList.demo')} · ${t('doctorList.unavailable')}` : t('doctorList.demo')}
          selected={selected === d.id} disabled={d.available === false} onPress={() => pick(d.id)} />
      ))}
      {listed.some((d) => d.available !== undefined) ? <BotBubble>{t('doctorList.availability')}</BotBubble> : null}
      {doctors === 'failed' ? <BotBubble tone="caution">{t('doctorList.failed')}</BotBubble> : null}
      <Button label={t(state === 'sending' ? 'care.sending' : 'doctorList.confirm')} disabled={state === 'sending' || !intakeId}
        onPress={() => { void confirm(); }} />
      {state === 'not_sent' ? <BotBubble tone="caution">{t('doctorList.notSent')}</BotBubble> : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 10 } });
