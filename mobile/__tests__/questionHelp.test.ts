// The per-question help text is the shoulder bank's: it must never be shown for another region's bank (question ids overlap).
import { SHOULDER } from '../src/gate/evaluate';
import { followUpPrompt, helpFor, questionHelp } from '../src/gate/questionHelp';
import { REGION_KEYS } from '../src/regions/registry';

describe('helpFor', () => {
  test('the shoulder gets its own help text for every id in the table', () => {
    for (const id of Object.keys(questionHelp)) expect(helpFor('shoulder', id)).toBe(questionHelp[id]);
  });

  test('every other region gets no help text for any question id', () => {
    for (const region of REGION_KEYS.filter((k) => k !== 'shoulder')) {
      for (const id of Object.keys(questionHelp)) expect(helpFor(region, id)).toBeUndefined();
    }
  });

  test('an unregistered or empty region name gets none, and an object key is not a question id', () => {
    for (const region of ['', 'shoulde', 'Shoulder', 'constructor']) expect(helpFor(region, 'swelling')).toBeUndefined();
    for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) expect(helpFor('shoulder', id)).toBeUndefined();
  });

  test('the text that names the shoulder or the arm is never reachable from another region', () => {
    const naming = Object.keys(questionHelp).filter((id) => /shoulder|arm/i.test(questionHelp[id]));
    expect(naming.length).toBeGreaterThan(0);
    for (const id of naming) expect(helpFor('knee', id)).toBeUndefined();
  });
});

describe('followUpPrompt', () => {
  const unable = SHOULDER.questions.find((q) => q.questionId === 'unable')!;

  test('the shoulder keeps its two-choice "unable" follow-up (unchanged)', () => {
    const prompt = followUpPrompt(unable, []);
    expect(prompt.choices).toHaveLength(2);
    expect(prompt.text).toMatch(/move this arm/);
    expect(followUpPrompt(unable, [], 'shoulder')).toEqual(prompt);
  });

  test('another region asks its own bank wording and never mentions the arm', () => {
    const prompt = followUpPrompt({ ...unable, wording: 'Can you put weight on your leg?' }, [], 'knee');
    expect(prompt.choices).toBeUndefined();
    expect(prompt.text).toContain('Can you put weight on your leg?');
    expect(prompt.text).not.toMatch(/arm|shoulder/i);
  });
});
