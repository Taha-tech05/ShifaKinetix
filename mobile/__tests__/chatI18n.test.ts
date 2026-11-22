import { en } from '../src/i18n/en';
import { roman } from '../src/i18n/roman';
import { ur } from '../src/i18n/ur';

const flat = (o: Record<string, unknown>, prefix = ''): Record<string, string> =>
  Object.entries(o).reduce<Record<string, string>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return typeof v === 'string' ? { ...acc, [key]: v } : { ...acc, ...flat(v as Record<string, unknown>, key) };
  }, {});

const E = flat(en);
const U = flat(ur as unknown as Record<string, unknown>);
const R = flat(roman as unknown as Record<string, unknown>);
const chatKeys = Object.keys(E).filter((k) => k.startsWith('chat.'));

describe('chat strings are in sync in English, Urdu and Roman Urdu', () => {
  it('there are chat strings', () => {
    expect(chatKeys.length).toBeGreaterThan(20);
  });

  it('every English chat key exists in Urdu and Roman Urdu, and nothing extra', () => {
    for (const k of chatKeys) {
      expect(typeof U[k]).toBe('string');
      expect(typeof R[k]).toBe('string');
    }
    const extra = (L: Record<string, string>) => Object.keys(L).filter((k) => k.startsWith('chat.') && !(k in E));
    expect(extra(U)).toEqual([]);
    expect(extra(R)).toEqual([]);
  });

  it('no chat string is empty, and {{placeholders}} match in all three languages', () => {
    const slots = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort().join(',');
    for (const k of chatKeys) {
      for (const L of [E, U, R]) expect(L[k].trim().length).toBeGreaterThan(0);
      expect(slots(U[k])).toBe(slots(E[k]));
      expect(slots(R[k])).toBe(slots(E[k]));
    }
  });

  it('the placeholder note keeps its "awaiting clinician review" tag, and the review notes stay on the translations', () => {
    expect(E['chat.movementNoteTag']).toMatch(/awaiting clinician review/);
    expect(U['chat.movementNoteTag']).toBeTruthy();
    expect(E['chat.unreviewed']).toMatch(/awaiting native review/);
  });
});
