import fs from 'fs';
import path from 'path';
import { rigFor } from '../src/movement/rig';
import { JOINTS, JOINTS_FEMALE, approximatePoint, subRegionFromPoint } from '../src/regions/subregion';
import { useSession } from '../src/store/session';

const packDir = path.join(__dirname, '..', 'assets', 'models', 'pack');
const names = (file: string) => {
  const meta = JSON.parse(fs.readFileSync(path.join(packDir, file), 'utf8'));
  return (meta.parts as { meshes: [string][] }[]).flatMap((p) => p.meshes.map((m) => m[0])).sort();
};

describe('female model (sex chosen at the start of the symptom flow)', () => {
  it('female pack has exactly the same mesh names as the male pack, so every name-based rule still applies', () => {
    expect(names('body-lite-female.json')).toEqual(names('body-lite.json'));
  });

  it('the female rig has the same segments as the male rig but its own pivots', () => {
    for (const side of ['right', 'left'] as const) {
      const m = rigFor(side, 'male');
      const f = rigFor(side, 'female');
      expect(f).not.toBe(m);
      expect(f.side).toBe(side);
      for (const seg of ['girdle', 'upper', 'forearm', 'hand'] as const) expect(f.segments[seg].length).toBe(m.segments[seg].length);
      expect(f.pivots.humeralHead[1]).toBeLessThan(m.pivots.humeralHead[1]);
    }
    expect(rigFor('right')).toBe(rigFor('right', 'male'));
  });

  it('labels a tap on the female shoulder, and the male joint position does not match it', () => {
    const j = JOINTS_FEMALE.right;
    const top = { x: j.x, y: j.y + 0.08, z: j.z };
    expect(subRegionFromPoint(top, 'female')).toMatchObject({ regionId: 'shoulder_right', subRegionId: 'top' });
    // the male joint position is above the female one, so the same point reads as 'top' on the female body but 'front'-level on the male
    expect(subRegionFromPoint(JOINTS.right, 'female')?.subRegionId).toBe('top');
    expect(subRegionFromPoint(JOINTS_FEMALE.right, 'male')?.subRegionId).not.toBe('top');
    expect(approximatePoint('left', 'front', 'female').y).toBe(JOINTS_FEMALE.left.y);
    expect(approximatePoint('left', 'front').y).toBe(JOINTS.left.y);
  });

  it('keeps the chosen sex in the session and clears it on reset', () => {
    expect(useSession.getState().sex).toBeNull();
    useSession.getState().setSex('female');
    expect(useSession.getState().sex).toBe('female');
    useSession.getState().reset();
    expect(useSession.getState().sex).toBeNull();
  });
});
