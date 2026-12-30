import React from 'react';
import { getCompanionById, getMonsterById, ISLANDS, MONSTERS } from '../data/rpgCatalog';
import { xpNeededForLevel } from '../lib/rpgStorage';
import { playWoodTap } from '../lib/audio';
import type { Grade, IslandId, RpgProfile } from '../types';
import { CompanionSprite, IslandArtwork, MonsterSprite } from './RpgSprites';

interface IslandWorldMapProps {
  profile: RpgProfile;
  grade: Grade;
  roundSize: number;
  weakZhCount: number;
  weakCamCount: number;
  islandCounts: Record<IslandId, { totalDecks: number; cleared: number; stars: number }>;
  onSelectIsland: (id: IslandId) => void;
  onStartDailyAdventure: () => void;
  onStartRedoCamp: () => void;
  onOpenCamp: () => void;
}

export const IslandWorldMap: React.FC<IslandWorldMapProps> = ({
  profile,
  grade,
  roundSize,
  weakZhCount,
  weakCamCount,
  islandCounts,
  onSelectIsland,
  onStartDailyAdventure,
  onStartRedoCamp,
  onOpenCamp,
}) => {
  const companion = getCompanionById(profile.activeCompanionId);
  const xpNeed = xpNeededForLevel(profile.level);
  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, xpNeed)) * 100));
  const dailyDone = Math.min(3, profile.dailyQuest.battlesWon);
  const totalWeak = weakZhCount + weakCamCount;

  return (
    <div className="world-map-content">
      {/* Hero Adventure Banner */}
      <section className="rpg-hero-banner">
        <div className="rpg-hero-left">
          <button
            type="button"
            className="rpg-avatar-pedestal"
            onClick={() => {
              playWoodTap();
              onOpenCamp();
            }}
            title="點擊切換小夥伴同法寶"
          >
            <CompanionSprite id={profile.activeCompanionId} toolId={profile.activeToolId} size={86} />
            <span className="rpg-avatar-lv">Lv.{profile.level}</span>
          </button>

          <div className="rpg-hero-info">
            <div className="rpg-hero-kicker">
              <span>🌲 木籽冒險島 · {grade} 探險隊</span>
              {profile.streakDays > 0 && <span className="rpg-streak-pill">🔥 連續 {profile.streakDays} 日</span>}
            </div>
            <h1 className="rpg-hero-title">
              同「{companion.name}」出發打怪收服生字！
            </h1>
            <div className="rpg-xp-row">
              <div className="rpg-xp-track" aria-label={`經驗值 ${profile.xp}/${xpNeed}`}>
                <div className="rpg-xp-fill" style={{ width: `${xpPct}%` }} />
              </div>
              <span className="rpg-xp-text font-en">
                XP {profile.xp} / {xpNeed}
              </span>
            </div>
            <div className="rpg-daily-pips">
              <span>今日冒險任務（{dailyDone} / 3 局）：</span>
              {[1, 2, 3].map((s) => (
                <span key={s} className={`quest-pip${dailyDone >= s ? ' done' : ''}`}>
                  {dailyDone >= s ? '✓' : s}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="rpg-hero-actions">
          <button
            type="button"
            className="wood-btn primary lg rpg-start-btn"
            onClick={() => {
              playWoodTap();
              onStartDailyAdventure();
            }}
          >
            ⚔️ 開始今日冒險（{roundSize} 題）
          </button>
          {totalWeak > 0 && (
            <button
              type="button"
              className="wood-btn soft sm"
              onClick={() => {
                playWoodTap();
                onStartRedoCamp();
              }}
            >
              🔥 錯題重溫營（{totalWeak} 字待收服）
            </button>
          )}
        </div>
      </section>

      {/* 4 Floating Adventure Islands Grid */}
      <div className="map-section-head">
        <h2>選擇冒險島嶼</h2>
        <span>每局 {roundSize} 題收服小怪 → 拍開寶箱賺金松果（已收服 {profile.collectedMonsters.length}/{MONSTERS.length} 隻）</span>
      </div>

      <section className="island-grid">
        {ISLANDS.map((isl) => {
          const boss = getMonsterById(isl.bossId);
          const stat = islandCounts[isl.id];
          const islandMonsters = MONSTERS.filter((m) => m.islandId === isl.id);
          const caughtHere = islandMonsters.filter((m) => profile.collectedMonsters.includes(m.id)).length;
          return (
            <button
              key={isl.id}
              type="button"
              className="island-card"
              style={
                {
                  '--accent': isl.accent,
                  '--accent-lip': isl.accentLip,
                  '--accent-soft': isl.accentSoft,
                } as React.CSSProperties
              }
              onClick={() => {
                playWoodTap();
                onSelectIsland(isl.id);
              }}
            >
              <div className="island-card-art">
                <IslandArtwork islandId={isl.id} />
                <div className="island-boss-float" title={`島嶼 Boss：${boss.name}`}>
                  <MonsterSprite monster={boss} size={50} />
                </div>
                <span className="island-catch-badge">
                  怪獸 {caughtHere}/{islandMonsters.length}
                </span>
              </div>

              <div className="island-card-body">
                <div className="island-card-top">
                  <span className="island-kicker">{isl.kicker}</span>
                  <span className="island-stars-badge">⭐ {stat.stars}</span>
                </div>
                <h3>{isl.name}</h3>
                <p>{isl.subtitle}</p>
                <div className="island-footer-row">
                  <span className="island-progress-txt">
                    已挑戰 {stat.cleared} / {stat.totalDecks} 關卡
                  </span>
                  <span className="island-go-pill">登島冒險 →</span>
                </div>
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
};
