// The typed description is optional and consented, uploads only after the local hold and server SAFE checks, answers nothing,
// and remains separately deletable. Real phrase list. Fictional words.
const mockSession = { activeId: 'intake-1' as string | null, checkpoint: jest.fn(async () => ({ verdict: 'SAFE', firedRules: [] })) };
jest.mock('../src/gate/safetySession', () => ({ openSafetySession: async () => mockSession, safetyFingerprint: () => 'f' }));
const mockLog = jest.fn(async (..._a: unknown[]) => undefined);
jest.mock('../src/storage/nativeStore', () => ({ openIntakeStore: async () => ({ logTypedHold: mockLog }) }));
jest.mock('expo-crypto', () => ({ digestStringAsync: async () => 'hashed', CryptoDigestAlgorithm: { SHA256: 'SHA-256' } }));

import { act, create } from 'react-test-renderer';
import phrases from '../../shared/red_flag_phrases.json';
import { descriptionSender } from '../src/description/adapter';
import { CONSENT_VERSION, MAX_DESCRIPTION } from '../src/description/contract';
import type { ApiClient } from '../src/storage/apiClient';
import type { TypedDescription } from '../src/description/contract';
import { DescriptionStep, DescriptionUpload } from '../src/description/DescriptionStep';
import { DescriptionManager } from '../src/description/DescriptionManager';
import { afterTrace, descriptionEnabled } from '../src/description/flow';
import { clearHolds, releaseHold, useHolds } from '../src/description/holds';
import { saveDraft, screenDraft, useDescription } from '../src/description/state';
import { t } from '../src/i18n';
import { useSettings } from '../src/store/settings';
import { DoctorDescription } from '../src/reports/DoctorDescription';
import { validDoctorReport, validPatientReport } from '../src/reports/validation';
import { useSession } from '../src/store/session';
import { useServer } from '../src/server/connection';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DANGER = (phrases as unknown as { entries: { questionId: string; lang: string; phrases: string[] }[] }).entries
  .find((e) => e.questionId === 'unable' && e.lang === 'en')!.phrases[0];
const held = () => useHolds.getState().holds['intake-1'] ?? [];
const wait = () => new Promise((r) => setTimeout(r, 10));
const save = (text: string, region = 'shoulder_right') => {
  useDescription.getState().agree();
  useDescription.getState().type(text);
  return saveDraft('intake-1', region);
};

beforeEach(() => {
  useSettings.getState().chooseLanguage('en'); clearHolds(); mockLog.mockClear(); useSession.getState().reset(); useDescription.getState().reset();
});
afterEach(() => { delete process.env.EXPO_PUBLIC_DESCRIPTION; });

describe('where the step sits', () => {
  test('on by default; EXPO_PUBLIC_DESCRIPTION=0 goes straight to the usual next step', () => {
    expect(descriptionEnabled()).toBe(true);
    expect(afterTrace('region', false)).toBe('/report/describe');
    process.env.EXPO_PUBLIC_DESCRIPTION = '0';
    expect(afterTrace('region', false)).toBe('/report/basics');
    expect(afterTrace('exact', false)).toBe('/report/basics');
    expect(afterTrace('region', true)).toBe('/report/basics');
  });
});

describe('keeping the words', () => {
  test('the sender uses the explicit consent fields and has a separate delete request', async () => {
    const api = { saveDescription: jest.fn(async () => undefined), deleteDescription: jest.fn(async () => undefined) };
    const description = { rawText: 'fictional words', language: 'en', consent: { version: CONSENT_VERSION, agreedAt: '2026-12-03T12:00:00Z' } } as TypedDescription;
    await expect(descriptionSender.send(api as unknown as ApiClient, 'intake-1', description)).resolves.toEqual({ status: 'acknowledged' });
    expect(api.saveDescription).toHaveBeenCalledWith('intake-1', 'fictional words', 'en', CONSENT_VERSION, description.consent.agreedAt);
    await descriptionSender.delete(api as unknown as ApiClient, 'intake-1');
    expect(api.deleteDescription).toHaveBeenCalledWith('intake-1');
  });

  test('without agreement nothing is kept', () => {
    useDescription.getState().type('a bit sore');
    expect(saveDraft('intake-1', 'shoulder_right')).toBe('empty');
    expect(useDescription.getState().saved).toBeNull();
  });

  test('the record: server checks are unavailable with no hit lists, every field is unknown, and no answer changes', () => {
    const answers = useSession.getState().answers;
    expect(save('it is a bit sore')).toBe('saved');
    const saved = useDescription.getState().saved!;
    expect(saved.serverOriginalCheck).toEqual({ status: 'unavailable' });
    expect(saved.serverTranslationCheck).toEqual({ status: 'unavailable' });
    expect(saved.translation).toBeNull();
    expect(Object.values(saved.fields)).toEqual([0, 1, 2].map(() => ({ state: 'unknown', values: [] })));
    expect(saved.consent.version).toBe(CONSENT_VERSION);
    expect(held()).toEqual([]);
    expect(useSession.getState().answers).toBe(answers);
  });

  test('a danger phrase holds its fixed question, and the log gets a length and a hash, never the words', async () => {
    const text = `well ${DANGER} today`;
    expect(save(text)).toBe('safety_hold');
    expect(held()).toEqual(['unable']);
    expect(useDescription.getState().saved).toBeNull();
    await wait();
    expect(mockLog.mock.calls).toEqual([['intake-1', ['unable'], 'hashed', text.length]]);
  });

  test('after the patient answers the question, the same words do not open it again; changed words do', () => {
    save(DANGER);
    releaseHold('intake-1', 'unable');
    screenDraft('intake-1', 'shoulder_right');
    expect(saveDraft('intake-1', 'shoulder_right')).toBe('saved');
    expect(held()).toEqual([]);
    expect(useDescription.getState().saved!.hitQuestionIds).toEqual(['unable']);
    useDescription.getState().type(`${DANGER} again`);
    expect(useDescription.getState().saved).toBeNull();
    screenDraft('intake-1', 'shoulder_right');
    expect(held()).toEqual(['unable']);
  });

  test('text that is too long is not kept or cut, but is still checked', () => {
    const text = `${'a '.repeat(MAX_DESCRIPTION)}${DANGER}`;
    expect(save(text)).toBe('too_long');
    expect(useDescription.getState().saved).toBeNull();
    expect(useDescription.getState().draft).toBe(text);
    expect(held()).toEqual(['unable']);
  });

  test('an area that cannot be checked keeps nothing', () => {
    expect(save(DANGER, 'toe_left')).toBe('not_checked');
    expect(useDescription.getState().saved).toBeNull();
  });

  test('a non-ready app language cannot save or screen a typed description', async () => {
    useSettings.getState().chooseLanguage('ur');
    const answers = useSession.getState().answers;
    expect(save(DANGER)).toBe('not_checked');
    expect(useDescription.getState().saved).toBeNull();
    expect(held()).toEqual([]);
    expect(useSession.getState().answers).toBe(answers);
  });

  test('another spot or a new assessment starts empty', () => {
    save('a bit sore');
    useSession.setState({ selection: { regionId: 'shoulder_left' } as never });
    expect(useDescription.getState()).toMatchObject({ consent: null, draft: '', saved: null });
    save('a bit sore');
    useSession.setState({ mode: 'region' });
    useSession.setState({ mode: null });
    expect(useDescription.getState().saved).toBeNull();
  });
});

describe('the screen', () => {
  let tree: ReturnType<typeof create>;
  const done = jest.fn();
  const dump = () => JSON.stringify(tree.toJSON());
  const buttons = (label: string) => tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label);
  const press = async (label: string) => { await act(async () => { buttons(label)[0].props.onPress(); }); };
  const inputs = () => tree.root.findAll((n) => (n.type as unknown) === 'TextInput');
  const type = async (text: string) => { await act(async () => { inputs()[0].props.onChangeText(text); }); };
  const mount = async (intakeId: string | null = 'intake-1', regionId = 'shoulder_right') => {
    await act(async () => { tree = create(<DescriptionStep intakeId={intakeId} regionId={regionId} onDone={done} />); });
  };
  beforeEach(() => done.mockClear());

  test('consent comes first and explains server storage; declining continues with no box', async () => {
    await mount();
    expect(inputs()).toHaveLength(0);
    expect(dump()).toContain(t('describe.consentStays'));
    await press(t('describe.decline'));
    expect(done).toHaveBeenCalled();
    act(() => tree.unmount());
    expect(useDescription.getState().saved).toBeNull();
  });

  test.each([['toe_left', 'intake-1', 'describe.offArea'], ['shoulder_right', null, 'describe.offNoRecord']] as const)(
    'no box for %s with record %s, with the reason shown', async (regionId, intakeId, reason) => {
      await mount(intakeId, regionId);
      expect(inputs()).toHaveLength(0);
      expect(buttons(t('describe.agree'))).toHaveLength(0);
      expect(dump()).toContain(t(reason));
      await press(t('common.continue'));
      expect(done).toHaveBeenCalled();
      act(() => tree.unmount());
    });

  test('the description is kept locally here and does not upload before the assessment finishes', async () => {
    await mount();
    await press(t('describe.agree'));
    await type('a bit sore');
    await press(t('describe.keep'));
    expect(dump()).toContain(t('describe.savedLocal'));
    expect(useDescription.getState().uploaded).toBe(false);
    act(() => tree.unmount());
  });

  test('the completed assessment uploads the consented description, then offers deletion', async () => {
    const api = {
      patientDescription: jest.fn(async () => ({ stored: false as const })),
      saveDescription: jest.fn(async () => undefined),
      deleteDescription: jest.fn(async () => undefined),
    };
    useServer.setState({ api: api as never, identity: { id: 'patient-1', role: 'patient' }, status: 'connected' });
    await mount();
    await press(t('describe.agree'));
    await type('a bit sore');
    await press(t('describe.keep'));
    expect(api.saveDescription).not.toHaveBeenCalled();
    expect(dump()).toContain(t('describe.savedLocal'));
    await act(async () => { tree.unmount(); tree = create(<DescriptionUpload intakeId="intake-1" />); });
    await act(async () => { await wait(); });
    expect(api.saveDescription).toHaveBeenCalledTimes(1);
    expect(useDescription.getState().uploaded).toBe(true);
    act(() => tree.unmount());
    await mount();
    expect(dump()).toContain(t('describe.noted'));
    await press(t('describe.deleteSaved'));
    expect(api.deleteDescription).toHaveBeenCalledWith('intake-1');
    expect(dump()).toContain(t('describe.deleted'));
    await act(async () => { tree.unmount(); });
    useServer.setState({ api: null, identity: null, status: 'disconnected' });
  });

  test('unsupported app language shows a reason and no description input', async () => {
    useSettings.getState().chooseLanguage('ur');
    await mount();
    expect(inputs()).toHaveLength(0);
    expect(buttons(t('describe.agree'))).toHaveLength(0);
    expect(dump()).toContain(t('describe.offLanguage'));
    act(() => tree.unmount());
  });

  test('skipping still checks the typed words', async () => {
    await mount();
    await press(t('describe.agree'));
    await type(DANGER);
    expect(held()).toEqual([]);
    await press(t('describe.skip'));
    expect(held()).toEqual(['unable']);
    expect(useDescription.getState().saved).toBeNull();
    act(() => tree.unmount());
  });

  test('leaving by Back, with no button, still checks the typed words', async () => {
    await mount();
    await press(t('describe.agree'));
    await type(DANGER);
    await act(async () => { tree.unmount(); });
    expect(held()).toEqual(['unable']);
  });
});

test('server report copy can be restored and deleted without the typed-language gate', async () => {
  useSettings.getState().chooseLanguage('ur');
  const api = {
    patientDescription: jest.fn(async () => ({ stored: true as const, text: 'retained words', language: 'en' as const,
      consentVersion: CONSENT_VERSION, agreedAt: '2026-12-03T12:00:00+00:00' })),
    deleteDescription: jest.fn(async () => undefined),
  };
  useServer.setState({ api: api as never, identity: { id: 'patient-1', role: 'patient' }, status: 'connected' });
  let tree!: ReturnType<typeof create>;
  await act(async () => { tree = create(<DescriptionManager intakeId="intake-1" />); await wait(); });
  expect(JSON.stringify(tree.toJSON())).toContain('retained words');
  const remove = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === t('describe.deleteSaved'))[0];
  await act(async () => { remove.props.onPress(); });
  expect(api.deleteDescription).toHaveBeenCalledWith('intake-1');
  expect(JSON.stringify(tree.toJSON())).toContain(t('describe.deleted'));
  await act(async () => { tree.unmount(); });
  useServer.setState({ api: null, identity: null, status: 'disconnected' });
  useSettings.getState().chooseLanguage('en');
});

describe('the doctor report', () => {
  const description: TypedDescription = {
    source: 'typed-description', rawText: 'fictional words', language: 'en', translation: null,
    localCheck: { status: 'run', hitQuestionIds: [], unmappedTopicIds: [] },
    serverOriginalCheck: { status: 'unavailable' }, serverTranslationCheck: { status: 'unavailable' },
    hitQuestionIds: [], unmappedTopicIds: [], coverage: 'universal_and_region',
    fields: { onset: { state: 'unknown', values: [] }, character: { state: 'unknown', values: [] }, aggravating: { state: 'unknown', values: [] } },
    consent: { version: CONSENT_VERSION, agreedAt: '2026-11-30T00:00:00.000Z' },
  };
  const report = (extra: object) => ({
    audience: 'doctor', label: 'draft, awaiting clinician review', intakeId: 'i', facts: [],
    gate: { verdict: 'SAFE', firedRules: [] }, differential: [], ...extra,
  });
  const late = {
    topicId: 'chest', questionId: null, phraseEntryId: 'chest_en', language: 'en', foundBy: 'server_original',
    detectedAt: '2026-11-30T00:00:00.000Z', reportedByPhone: false, questionStatus: 'unmapped',
  };

  test('the new keys are optional and accepted', () => {
    expect(validDoctorReport(report({}))).toBe(true);
    expect(validDoctorReport(report({ description: null, lateHits: [] }))).toBe(true);
    expect(validDoctorReport(report({ description, lateHits: [late] }))).toBe(true);
  });

  test.each([
    ['an unavailable check with an empty hit list', { serverOriginalCheck: { status: 'unavailable', hitQuestionIds: [] } }],
    ['a run check without its lists', { localCheck: { status: 'run' } }],
    ['an unknown field with a value', { fields: { ...description.fields, onset: { state: 'unknown', values: ['x'] } } }],
    ['an extra key', { verdict: 'SAFE' }],
    ['a missing consent', { consent: null }],
  ])('refuses %s', (_name, change) => {
    expect(validDoctorReport(report({ description: { ...description, ...change } }))).toBe(false);
  });

  test('refuses a late hit with an extra key, and the patient report refuses both keys', () => {
    expect(validDoctorReport(report({ lateHits: [{ ...late, score: 1 }] }))).toBe(false);
    const patient = { audience: 'patient', intakeId: 'i', banner: 'b', talkToDoctor: true, status: 'REFER', message: 'm' };
    expect(validPatientReport(patient)).toBe(true);
    expect(validPatientReport({ ...patient, description })).toBe(false);
    expect(validPatientReport({ ...patient, lateHits: [] })).toBe(false);
  });

  test('shows the original words first, says the translation is unavailable, and shows no reassurance for no hits', async () => {
    let tree!: ReturnType<typeof create>;
    await act(async () => { tree = create(<DoctorDescription description={description} />); });
    const shown = JSON.stringify(tree.toJSON());
    expect(shown.indexOf('fictional words')).toBeLessThan(shown.indexOf(t('doctorReport.noTranslation')));
    expect(shown).toContain(t('doctorReport.checkUnavailable', { name: t('doctorReport.checkServer') }));
    expect(shown).not.toContain(t('doctorReport.wordHits', { list: '' }));
    expect(shown).not.toMatch(/no danger|nothing found|no warning/i);
    act(() => tree.unmount());
  });

  test('Urdu words are laid out right to left; nothing is drawn without a description or a late hit', async () => {
    let tree!: ReturnType<typeof create>;
    await act(async () => { tree = create(<DoctorDescription description={{ ...description, language: 'ur' }} />); });
    expect(JSON.stringify(tree.toJSON())).toContain('"writingDirection":"rtl"');
    await act(async () => { tree.update(<DoctorDescription lateHits={[]} />); });
    expect(tree.toJSON()).toBeNull();
    act(() => tree.unmount());
  });
});

// review of #132: a long paste, and what the patient is told before agreeing
describe('long text and the consent words', () => {
  const long = `${'word '.repeat(600)}${DANGER}`; // the danger phrase starts after 3000 characters

  test('Keep refuses a long text, and the phrase near its end still holds its question', () => {
    expect(long.length).toBeGreaterThan(2000);
    expect(save(long)).toBe('too_long');
    expect(held()).toContain('unable');
  });

  test('the check that Skip, Back and the background run finds it too', () => {
    useDescription.getState().agree();
    useDescription.getState().type(long);
    screenDraft('intake-1', 'shoulder_right');
    expect(held()).toContain('unable');
  });

  test('urgent help comes before agreeing, skipped words are said to be checked, and no "fingerprint" is shown', async () => {
    let tree: ReturnType<typeof create>;
    await act(async () => { tree = create(<DescriptionStep intakeId="intake-1" regionId="shoulder_right" onDone={() => undefined} />); });
    const shown = JSON.stringify(tree!.toJSON());
    expect(t('describe.consentUrgent')).toContain('1122');
    expect(shown.indexOf(t('describe.consentUrgent'))).toBeGreaterThan(-1);
    expect(shown.indexOf(t('describe.consentUrgent'))).toBeLessThan(shown.indexOf(t('describe.agree')));
    expect(shown).toContain(t('describe.consentSkip'));
    expect(shown).not.toMatch(/fingerprint/i);
    await act(async () => { tree!.unmount(); });
  });
});
