import { useCallback, useRef, useState } from 'react';
import { playAttackHit, playMonsterDodge, playSuperBlast } from './audio';
import type { BattleEvent, BattleStateProp, IslandId } from '../types';

export function useBattleController(islandId: IslandId, deckId: string, monsterId?: string) {
  const [combo, setCombo] = useState(0);
  const [superCharge, setSuperCharge] = useState(0);
  const [rightCount, setRightCount] = useState(0);
  const [lastEvent, setLastEvent] = useState<BattleEvent | null>(null);
  const seqRef = useRef(0);

  const triggerAttack = useCallback(
    (isCleanHit = true) => {
      const seq = ++seqRef.current;
      setRightCount((c) => c + 1);
      const nextCombo = isCleanHit ? combo + 1 : 1;
      setCombo(nextCombo);

      if (superCharge >= 3) {
        setSuperCharge(0);
        playSuperBlast();
        setLastEvent({ type: 'super', damage: 280, seq });
      } else if (nextCombo >= 2) {
        setSuperCharge((s) => Math.min(3, s + 1));
        playAttackHit(true);
        setLastEvent({ type: 'crit', damage: 150 + nextCombo * 15, seq });
      } else {
        setSuperCharge((s) => Math.min(3, s + 1));
        playAttackHit(false);
        setLastEvent({ type: 'hit', damage: 100, seq });
      }
    },
    [combo, superCharge]
  );

  const triggerDodge = useCallback(() => {
    const seq = ++seqRef.current;
    setCombo(0);
    playMonsterDodge();
    setLastEvent({ type: 'dodge', seq });
  }, []);

  const resetBattle = useCallback(() => {
    setCombo(0);
    setSuperCharge(0);
    setRightCount(0);
    setLastEvent(null);
  }, []);

  const getBattleProp = (hintPaused: boolean): BattleStateProp => ({
    islandId,
    monsterId,
    deckId,
    combo,
    superCharge,
    hintPaused,
    lastEvent,
    rightCount,
  });

  return {
    combo,
    superCharge,
    superReady: superCharge >= 3,
    rightCount,
    triggerAttack,
    triggerDodge,
    resetBattle,
    getBattleProp,
  };
}
