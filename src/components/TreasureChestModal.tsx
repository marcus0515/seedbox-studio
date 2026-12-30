import React, { useState } from 'react';
import { playChestOpen, playChestTap, playLevelUpFanfare, playWoodTap } from '../lib/audio';
import type { BattleRewardSummary } from '../types';
import { CompanionSprite, MonsterSprite, ToolIconSvg, TreasureChestSvg } from './RpgSprites';

interface TreasureChestModalProps {
  reward: BattleRewardSummary;
  summaryText?: string;
  onPlayAgain: () => void;
  onExit: () => void;
}

export const TreasureChestModal: React.FC<TreasureChestModalProps> = ({
  reward,
  summaryText,
  onPlayAgain,
  onExit,
}) => {
  const [taps, setTaps] = useState(0);
  const opened = taps >= 3;

  const handleChestTap = () => {
    if (opened) return;
    const next = taps + 1;
    setTaps(next);
    if (next < 3) {
      playChestTap(next);
    } else {
      playChestOpen();
      if (reward.leveledUp) {
        window.setTimeout(() => playLevelUpFanfare(), 420);
      }
    }
  };

  return (
    <div className="chest-celebration">
      <div className="chest-victory-head">
        <div className="chest-stars-row" aria-label={`獲得 ${reward.starsEarned} 粒星`}>
          {[1, 2, 3].map((s) => (
            <span key={s} className={`victory-star${s <= reward.starsEarned ? ' lit' : ''}`}>
              ★
            </span>
          ))}
        </div>
        <h2 className="chest-title">
          {reward.leveledUp ? `升級喇！Lv.${reward.newLevel} 冒險家！` : `成功收服「${reward.monster.name}」！`}
        </h2>
        {summaryText && <p className="chest-sub">{summaryText}</p>}
      </div>

      {!opened ? (
        <div className="chest-tap-stage">
          <div className="chest-monster-friend">
            <MonsterSprite monster={reward.monster} state="victory" size={76} />
            {reward.isNewMonster && <span className="new-album-pill">✨ 新怪獸加入圖鑑！</span>}
          </div>

          <button
            type="button"
            className="chest-tap-btn"
            onClick={handleChestTap}
            aria-label="拍開寶箱"
          >
            <TreasureChestSvg taps={taps} size={136} />
            <span className="chest-tap-prompt">
              {taps === 0 ? '拍 3 下打開戰利品寶箱！' : taps === 1 ? '有金光滲出嚟喇！再拍 2 下！' : '就快爆開！最後拍 1 下！'}
            </span>
          </button>
        </div>
      ) : (
        <div className="chest-loot-stage">
          <div className="loot-grid">
            <div className="loot-card gold">
              <span className="loot-emoji">🌰</span>
              <strong>+{reward.coinsGained} 金松果</strong>
              <span>可去換小夥伴同法寶</span>
            </div>
            <div className="loot-card xp">
              <span className="loot-emoji">⭐</span>
              <strong>+{reward.xpGained} 經驗值</strong>
              <span>{reward.leveledUp ? `升到 Lv.${reward.newLevel}！` : `現時 Lv.${reward.newLevel}`}</span>
            </div>
            <div className="loot-card ticket">
              <span className="loot-emoji">🎟️</span>
              <strong>+{reward.ticketGained} 遊戲券</strong>
              <span>獎勵屋玩腦力小遊戲</span>
            </div>
          </div>

          {reward.unlockedCompanion && (
            <div className="unlock-banner">
              <CompanionSprite id={reward.unlockedCompanion.id} state="victory" size={62} />
              <div>
                <span className="unlock-kicker">🎉 解鎖新森林小夥伴！</span>
                <strong>
                  {reward.unlockedCompanion.name}（{reward.unlockedCompanion.species}）
                </strong>
                <p>大招：{reward.unlockedCompanion.superName}</p>
              </div>
            </div>
          )}

          {!reward.unlockedCompanion && reward.unlockedTool && (
            <div className="unlock-banner">
              <ToolIconSvg toolId={reward.unlockedTool.id} size={52} />
              <div>
                <span className="unlock-kicker">🎉 寶箱開出新法寶！</span>
                <strong>{reward.unlockedTool.name}</strong>
                <p>{reward.unlockedTool.desc}</p>
              </div>
            </div>
          )}

          <div className="stage-actions" style={{ marginTop: 6 }}>
            <button
              className="wood-btn lg"
              onClick={() => {
                playWoodTap();
                onExit();
              }}
            >
              🗺️ 返回冒險島
            </button>
            <button
              className="wood-btn primary lg"
              onClick={() => {
                playWoodTap();
                onPlayAgain();
              }}
            >
              ⚔️ 再挑戰一局
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
