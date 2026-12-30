import React, { useEffect, useState } from 'react';
import { getCompanionById, getMonsterById, ISLAND_MAP, pickMonsterForDeck } from '../data/rpgCatalog';
import { loadRpgProfile } from '../lib/rpgStorage';
import type { BattleStateProp } from '../types';
import { CompanionSprite, MonsterSprite, type SpriteAnimState } from './RpgSprites';

interface BattleArenaBarProps {
  battle: BattleStateProp;
  totalBeads: number;
  completedBeads: number;
  done: boolean;
}

export const BattleArenaBar: React.FC<BattleArenaBarProps> = ({
  battle,
  totalBeads,
  completedBeads,
  done,
}) => {
  const profile = loadRpgProfile();
  const companion = getCompanionById(profile.activeCompanionId);
  const island = ISLAND_MAP[battle.islandId];
  const monster = battle.monsterId
    ? getMonsterById(battle.monsterId)
    : pickMonsterForDeck(battle.islandId, battle.deckId);

  const [heroState, setHeroState] = useState<SpriteAnimState>('idle');
  const [monsterState, setMonsterState] = useState<SpriteAnimState>('idle');
  const [fxPopup, setFxPopup] = useState<{ label: string; kind: 'hit' | 'crit' | 'super' | 'dodge'; seq: number } | null>(
    null
  );

  const remaining = Math.max(0, totalBeads - completedBeads);
  const hpPct = done ? 0 : Math.max(0, Math.min(100, Math.round((remaining / Math.max(1, totalBeads)) * 100)));
  const maxHp = Math.max(1, totalBeads) * 100;
  const curHp = done ? 0 : remaining * 100;

  useEffect(() => {
    if (done) {
      setHeroState('victory');
      setMonsterState('victory');
      return;
    }
    if (battle.hintPaused) {
      setMonsterState('sleep');
    } else {
      setMonsterState((cur) => (cur === 'sleep' ? 'idle' : cur));
    }
  }, [battle.hintPaused, done]);

  useEffect(() => {
    const ev = battle.lastEvent;
    if (!ev || done) return;
    if (ev.type === 'dodge') {
      setHeroState('idle');
      setMonsterState('dodge');
      setFxPopup({ label: '怪獸閃開咗！再試一次', kind: 'dodge', seq: ev.seq });
    } else {
      const dmg = ev.damage ?? (ev.type === 'super' ? 280 : ev.type === 'crit' ? 160 : 100);
      setHeroState(ev.type === 'super' ? 'super' : 'attack');
      setMonsterState('hit');
      setFxPopup({
        label:
          ev.type === 'super'
            ? `🌟 ${companion.superName} -${dmg}!`
            : ev.type === 'crit'
            ? `⚡ 連擊暴擊 -${dmg}!`
            : `-${dmg}!`,
        kind: ev.type,
        seq: ev.seq,
      });
    }
    const t = window.setTimeout(() => {
      setHeroState('idle');
      setMonsterState(battle.hintPaused ? 'sleep' : 'idle');
    }, 620);
    const t2 = window.setTimeout(() => {
      setFxPopup((cur) => (cur?.seq === ev.seq ? null : cur));
    }, 950);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(t2);
    };
  }, [battle.lastEvent?.seq, done]);

  const superReady = battle.superCharge >= 3;

  return (
    <div
      className={`battle-arena-bar${superReady ? ' super-ready' : ''}${battle.hintPaused ? ' hint-paused' : ''}`}
      style={{
        background: `linear-gradient(180deg, ${island.skyTop} 0%, ${island.skyBottom} 74%, ${island.ground} 74%, ${island.ground} 100%)`,
      }}
      aria-label={`冒險戰鬥：${companion.name} 對戰 ${monster.name}`}
    >
      {/* Left: Forest Companion + Combo + Super Gauge */}
      <div className="battle-side hero-side">
        <div className="battle-hud-col">
          <div className="battle-name-row">
            <span className="battle-lv-pill">Lv.{profile.level}</span>
            <strong className="battle-char-name">{companion.name}</strong>
            {battle.combo >= 2 && <span className="battle-combo-pill">🔥 ×{battle.combo}</span>}
          </div>
          <div className="super-gauge-row" title="答啱 3 題儲滿大招！">
            <span className="super-label">{superReady ? '🌟 大招就緒' : '大招'}</span>
            <div className="super-pips">
              {[0, 1, 2].map((i) => (
                <span key={i} className={`super-pip${i < battle.superCharge ? ' filled' : ''}`} />
              ))}
            </div>
          </div>
        </div>
        <CompanionSprite id={profile.activeCompanionId} toolId={profile.activeToolId} state={heroState} size={68} />
      </div>

      {/* Center: Projectile + Damage Popup OR Pause-on-Hint Calm Pill */}
      <div className="battle-center-fx">
        {fxPopup ? (
          <div key={fxPopup.seq} className={`battle-fx-pill kind-${fxPopup.kind}`}>
            {fxPopup.label}
          </div>
        ) : battle.hintPaused ? (
          <div className="battle-pause-pill">💤 怪獸乖乖等你（已暫停）</div>
        ) : (
          <div className="battle-vs-pill">
            {remaining > 0 ? `仲差 ${remaining} 招收服！` : '收服成功！'}
          </div>
        )}
        {fxPopup && fxPopup.kind !== 'dodge' && (
          <span key={`proj-${fxPopup.seq}`} className={`battle-projectile kind-${fxPopup.kind}`} aria-hidden="true">
            {fxPopup.kind === 'super' ? '🌟' : '✦'}
          </span>
        )}
      </div>

      {/* Right: Island Monster + Smooth HP Bar */}
      <div className="battle-side monster-side">
        <MonsterSprite monster={monster} state={monsterState} size={68} />
        <div className="battle-hud-col right">
          <div className="battle-name-row right">
            {monster.isBoss && <span className="battle-boss-tag">BOSS</span>}
            <strong className="battle-char-name">{monster.name}</strong>
          </div>
          <div className="monster-hp-track" aria-label={`怪獸體力 ${curHp}/${maxHp}`}>
            <div className="monster-hp-fill" style={{ width: `${hpPct}%` }} />
            <span className="monster-hp-text font-en">
              {curHp}/{maxHp}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
