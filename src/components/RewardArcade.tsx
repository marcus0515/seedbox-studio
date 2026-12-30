import React, { useMemo, useState } from 'react';
import { playChestOpen, playChimeGood, playSoftThud, playVoiceKey, playWoodTap } from '../lib/audio';
import { addArcadeBonusCoins, claimDailyQuestSlot, spendArcadeTicket } from '../lib/rpgStorage';
import type { RpgProfile } from '../types';
import { resolvePicUrl } from './WordPictureReveal';

export interface MemoryGameWord {
  word: string;
  picUrl: string;
  lang: 'yue' | 'en';
  audioKey?: string;
}

interface RewardArcadeProps {
  profile: RpgProfile;
  wordPool: MemoryGameWord[];
  onProfileChange: (next: RpgProfile) => void;
}

/* ================================================================
   Mini-Game 1: Apple Make-10 / Make-5 (湊十小蘋果 — K2 Number Bonds!)
   ================================================================ */
const AppleMakeTenGame: React.FC<{ onFinish: (bonusCoins: number) => void; onExit: () => void }> = ({
  onFinish,
  onExit,
}) => {
  const [targetSum, setTargetSum] = useState<5 | 10>(10);
  const [board, setBoard] = useState<{ id: number; val: number; cleared: boolean }[]>(() => makeAppleBoard(10));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [msg, setMsg] = useState('揀兩粒加埋等於 10 嘅蘋果！');
  const [done, setDone] = useState(false);

  function makeAppleBoard(sum: 5 | 10) {
    const pairs: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = 1 + Math.floor(Math.random() * (sum - 1));
      pairs.push(a, sum - a);
    }
    return pairs
      .sort(() => Math.random() - 0.5)
      .map((val, id) => ({ id, val, cleared: false }));
  }

  const switchSum = (sum: 5 | 10) => {
    playWoodTap();
    setTargetSum(sum);
    setBoard(makeAppleBoard(sum));
    setSelectedId(null);
    setDone(false);
    setMsg(`揀兩粒加埋等於 ${sum} 嘅蘋果！`);
  };

  const handleTap = (id: number) => {
    if (done) return;
    const item = board.find((b) => b.id === id);
    if (!item || item.cleared) return;
    if (selectedId === null) {
      playWoodTap();
      setSelectedId(id);
      setMsg(`${item.val} 加邊個等於 ${targetSum}？`);
      return;
    }
    if (selectedId === id) {
      setSelectedId(null);
      return;
    }
    const first = board.find((b) => b.id === selectedId)!;
    if (first.val + item.val === targetSum) {
      playChimeGood();
      const next = board.map((b) => (b.id === first.id || b.id === item.id ? { ...b, cleared: true } : b));
      setBoard(next);
      setSelectedId(null);
      setMsg(`答啱喇！${first.val} + ${item.val} = ${targetSum}！`);
      if (next.every((b) => b.cleared)) {
        setDone(true);
        playChestOpen();
        onFinish(15);
      }
    } else {
      playSoftThud();
      setSelectedId(null);
      setMsg(`${first.val} + ${item.val} = ${first.val + item.val}，未係 ${targetSum} 呀，再試下！`);
    }
  };

  return (
    <div className="wood-panel arcade-game-box">
      <div className="arcade-game-top">
        <button className="wood-btn sm" onClick={onExit}>
          ← 返回獎勵屋
        </button>
        <strong>🍎 湊數小蘋果</strong>
        <div style={{ display: 'flex', gap: 6 }}>
          <button className={`wood-btn sm${targetSum === 5 ? ' primary' : ''}`} onClick={() => switchSum(5)}>
            湊 5
          </button>
          <button className={`wood-btn sm${targetSum === 10 ? ' primary' : ''}`} onClick={() => switchSum(10)}>
            湊 10
          </button>
        </div>
      </div>

      <div className="whisper-bar" style={{ margin: '10px auto' }}>
        {done ? '🎉 全部清空！獎你 +15 金松果！' : msg}
      </div>

      <div className="apple-grid">
        {board.map((b) => (
          <button
            key={b.id}
            disabled={b.cleared}
            className={`apple-tile${selectedId === b.id ? ' selected' : ''}${b.cleared ? ' cleared' : ''}`}
            onClick={() => handleTap(b.id)}
          >
            {b.cleared ? '✓' : b.val}
          </button>
        ))}
      </div>

      {done && (
        <div style={{ marginTop: 14, display: 'flex', justifyContent: 'center', gap: 10 }}>
          <button className="wood-btn primary" onClick={onExit}>
            收起金松果，返回獎勵屋
          </button>
        </div>
      )}
    </div>
  );
};

/* ================================================================
   Mini-Game 2: Real Word <-> Picture Memory Flip (中英生字配對)
   ================================================================ */
const WordMemoryFlipGame: React.FC<{
  pool: MemoryGameWord[];
  onFinish: (bonusCoins: number) => void;
  onExit: () => void;
}> = ({ pool, onFinish, onExit }) => {
  const cards = useMemo(() => {
    const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, 4);
    const deck = picked.flatMap((item, idx) => [
      { uid: `w-${idx}`, pairId: idx, kind: 'word' as const, item },
      { uid: `p-${idx}`, pairId: idx, kind: 'pic' as const, item },
    ]);
    return deck.sort(() => Math.random() - 0.5);
  }, [pool]);

  const [flipped, setFlipped] = useState<string[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [locked, setLocked] = useState(false);
  const done = matched.length === 4;

  const handleFlip = (uid: string) => {
    if (locked || done || flipped.includes(uid)) return;
    const card = cards.find((c) => c.uid === uid);
    if (!card || matched.includes(card.pairId)) return;

    playWoodTap();
    if (card.kind === 'word') {
      playVoiceKey(card.item.audioKey, { text: card.item.word, lang: card.item.lang });
    }
    const nextFlipped = [...flipped, uid];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      setLocked(true);
      const [c1, c2] = nextFlipped.map((id) => cards.find((c) => c.uid === id)!);
      if (c1.pairId === c2.pairId && c1.kind !== c2.kind) {
        playChimeGood();
        const nextMatched = [...matched, c1.pairId];
        setMatched(nextMatched);
        setFlipped([]);
        setLocked(false);
        if (nextMatched.length === 4) {
          playChestOpen();
          onFinish(18);
        }
      } else {
        setTimeout(() => {
          playSoftThud();
          setFlipped([]);
          setLocked(false);
        }, 720);
      }
    }
  };

  return (
    <div className="wood-panel arcade-game-box">
      <div className="arcade-game-top">
        <button className="wood-btn sm" onClick={onExit}>
          ← 返回獎勵屋
        </button>
        <strong>🃏 生字圖片翻牌配對</strong>
        <span className="wood-chip">{matched.length} / 4 對</span>
      </div>

      <div className="whisper-bar" style={{ margin: '10px auto' }}>
        {done ? '🎉 記憶力滿分！獎你 +18 金松果！' : '翻開兩張牌，將生字同佢嘅真確圖片配成一對！'}
      </div>

      <div className="flip-grid">
        {cards.map((c) => {
          const isOpen = flipped.includes(c.uid) || matched.includes(c.pairId);
          return (
            <button
              key={c.uid}
              className={`flip-card${isOpen ? ' open' : ''}${matched.includes(c.pairId) ? ' matched' : ''}`}
              onClick={() => handleFlip(c.uid)}
            >
              {!isOpen ? (
                <span className="flip-back-star">🌰</span>
              ) : c.kind === 'word' ? (
                <span className={c.item.lang === 'en' ? 'font-en flip-word' : 'flip-word'}>{c.item.word}</span>
              ) : (
                <img src={resolvePicUrl(c.item.picUrl) ?? ''} alt={c.item.word} className="flip-img" />
              )}
            </button>
          );
        })}
      </div>

      {done && (
        <div style={{ marginTop: 14, display: 'flex', justifyContent: 'center' }}>
          <button className="wood-btn primary" onClick={onExit}>
            收起金松果，返回獎勵屋
          </button>
        </div>
      )}
    </div>
  );
};

export const RewardArcade: React.FC<RewardArcadeProps> = ({ profile, wordPool, onProfileChange }) => {
  const [activeGame, setActiveGame] = useState<'none' | 'apple' | 'flip'>('none');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((cur) => (cur === m ? null : cur)), 2400);
  };

  if (activeGame === 'apple') {
    return (
      <div className="world-map-content">
        <AppleMakeTenGame
          onFinish={(coins) => onProfileChange(addArcadeBonusCoins(coins))}
          onExit={() => setActiveGame('none')}
        />
      </div>
    );
  }

  if (activeGame === 'flip') {
    return (
      <div className="world-map-content">
        <WordMemoryFlipGame
          pool={wordPool}
          onFinish={(coins) => onProfileChange(addArcadeBonusCoins(coins))}
          onExit={() => setActiveGame('none')}
        />
      </div>
    );
  }

  const dq = profile.dailyQuest;
  const slots: { slot: 1 | 2 | 3; label: string; coins: number }[] = [
    { slot: 1, label: '完成今日第 1 場冒險', coins: 20 },
    { slot: 2, label: '完成今日第 2 場冒險', coins: 35 },
    { slot: 3, label: '完成今日第 3 場冒險', coins: 55 },
  ];

  const launchGame = (g: 'apple' | 'flip') => {
    const next = spendArcadeTicket();
    if (!next) {
      playSoftThud();
      showToast('遊戲券用晒喇！去任何一座冒險島打贏 1 局即刻再送 1 張！');
      return;
    }
    playWoodTap();
    onProfileChange(next);
    setActiveGame(g);
  };

  return (
    <div className="world-map-content">
      {toast && <div className="whisper-bar good" style={{ marginBottom: 12 }}>{toast}</div>}

      {/* Daily 3-Lock Quest Chests */}
      <div className="wood-panel">
        <div className="map-section-head" style={{ marginTop: 0 }}>
          <h2>🎁 今日冒險三連寶箱（已完成 {dq.battlesWon} / 3 場）</h2>
          <span>每日打完 1–3 局就可以開額外金松果同遊戲券！</span>
        </div>

        <div className="quest-chest-grid">
          {slots.map((s) => {
            const unlocked = dq.battlesWon >= s.slot;
            const claimed = dq.claimedSlots.includes(s.slot);
            return (
              <div key={s.slot} className={`quest-chest-card${claimed ? ' claimed' : unlocked ? ' ready' : ''}`}>
                <div className="quest-chest-icon">{claimed ? '✅' : unlocked ? '🎁' : '🔒'}</div>
                <strong>{s.label}</strong>
                <span className="quest-chest-loot">+{s.coins} 🌰 ＋ 1 🎟️</span>
                {claimed ? (
                  <button className="wood-btn sm" disabled>
                    已領取
                  </button>
                ) : unlocked ? (
                  <button
                    className="wood-btn primary sm"
                    onClick={() => {
                      const res = claimDailyQuestSlot(s.slot);
                      if (res) {
                        playChestOpen();
                        onProfileChange(res.profile);
                        showToast(`🎉 打開任務寶箱！獲得 +${res.coins} 金松果同 +1 遊戲券！`);
                      }
                    }}
                  >
                    拍開領獎！
                  </button>
                ) : (
                  <button className="wood-btn sm" disabled>
                    仲差 {s.slot - dq.battlesWon} 場
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Brain Mini-Games Arcade */}
      <div className="wood-panel">
        <div className="map-section-head" style={{ marginTop: 0 }}>
          <h2>🎮 腦力獎勵屋（現有遊戲券：🎟️ {profile.arcadeTickets} 張）</h2>
          <span>每打贏 1 場學習關卡自動送 1 張券，寓學習於小遊戲！</span>
        </div>

        <div className="arcade-grid">
          <div className="arcade-card">
            <div className="arcade-emoji">🍎</div>
            <h3>湊數小蘋果（湊 5 ／ 湊 10）</h3>
            <p>揀兩粒加埋等於 5 或 10 嘅蘋果清空果園，暗中練熟升小一必考「分與合」！</p>
            <button className="wood-btn primary" onClick={() => launchGame('apple')}>
              用 1 張 🎟️ 開始玩
            </button>
          </div>

          <div className="arcade-card">
            <div className="arcade-emoji">🃏</div>
            <h3>生字圖片翻牌記憶</h3>
            <p>用學過嘅中英文生字＋真確圖片玩 8 張牌記憶翻翻樂，邊玩邊聽真人發音！</p>
            <button className="wood-btn primary" onClick={() => launchGame('flip')}>
              用 1 張 🎟️ 開始玩
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
