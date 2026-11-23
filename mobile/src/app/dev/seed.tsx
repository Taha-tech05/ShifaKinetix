// DEV ONLY (EXPO_PUBLIC_DEV_ANIM=1): jump into the live flow with a prepared session, for emulator checks. Without the flag
// this route redirects home and nothing links to it.
//   /dev/seed?region=shoulder&side=right|left&sub=top|front|back|side|scapular&mode=region|exact&lang=en|ur|roman
//            &moves=sideways_raise:pain,forward_raise:skip&qs=Q_DQ_NIGHT:yes&to=/report/movement
// moves: <movementId>:<pain|weak|no|unsure|skip>      qs: <questionId>:<yes|no|unsure|skip>
// The answers go through the same functions as the real flow (flow/live.ts), so the gate and the narrowing run for each.
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { applySeed } from '../../dev/seedSession';
import type { SeedParams } from '../../dev/seedSession';

const ENABLED = process.env.EXPO_PUBLIC_DEV_ANIM === '1';

export default function DevSeed() {
  const p = useLocalSearchParams<SeedParams>();
  const [to, setTo] = useState<string | null>(null);
  const done = useRef(false);

  useEffect(() => {
    if (!ENABLED || done.current) return;
    done.current = true;
    setTo(applySeed({ region: p.region, side: p.side, sub: p.sub, mode: p.mode, lang: p.lang, moves: p.moves, qs: p.qs, to: p.to }));
  }, [p.region, p.side, p.sub, p.mode, p.lang, p.moves, p.qs, p.to]);

  if (!ENABLED) return <Redirect href="/" />;
  return to ? <Redirect href={to as never} /> : null;
}
