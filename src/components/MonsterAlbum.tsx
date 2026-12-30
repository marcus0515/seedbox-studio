import React, { useState } from 'react';
import { ISLAND_MAP, ISLANDS, MONSTERS } from '../data/rpgCatalog';
import { playWoodTap } from '../lib/audio';
import type { IslandId, RpgProfile } from '../types';
import { MonsterSprite } from './RpgSprites';

interface MonsterAlbumProps {
  profile: RpgProfile;
  onGoIsland: (id: IslandId) => void;
}

export const MonsterAlbum: React.FC<MonsterAlbumProps> = ({ profile, onGoIsland }) => {
  const [filter, setFilter] = useState<'all' | IslandId>('all');

  const visible =
    filter === 'all' ? MONSTERS : MONSTERS.filter((m) => m.islandId === filter);

  return (
    <div className="world-map-content">
      <div className="map-section-head">
        <h2>👾 冒險島怪獸圖鑑（已收服 {profile.collectedMonsters.length} / {MONSTERS.length}）</h2>
        <span>去唔同島嶼過關，收服晒全部可愛搗蛋小怪獸同 Boss！</span>
      </div>

      <div className="filter-tabs">
        <button
          className={`filter-tab${filter === 'all' ? ' active' : ''}`}
          onClick={() => {
            playWoodTap();
            setFilter('all');
          }}
        >
          全部（{MONSTERS.length}）
        </button>
        {ISLANDS.map((isl) => (
          <button
            key={isl.id}
            className={`filter-tab${filter === isl.id ? ' active' : ''}`}
            onClick={() => {
              playWoodTap();
              setFilter(isl.id);
            }}
          >
            {isl.name}
          </button>
        ))}
      </div>

      <div className="album-grid">
        {visible.map((m) => {
          const caught = profile.collectedMonsters.includes(m.id);
          const isl = ISLAND_MAP[m.islandId];
          return (
            <div key={m.id} className={`album-card${caught ? ' caught' : ' locked'}`}>
              <div className="album-card-art" style={{ background: caught ? m.accent : '#EFECE6' }}>
                <MonsterSprite monster={m} state={caught ? 'victory' : 'idle'} size={78} silhouette={!caught} />
                {m.isBoss && <span className="battle-boss-tag album-boss">BOSS</span>}
              </div>
              <div className="album-card-body">
                <span className="album-island-tag" style={{ color: isl.accent }}>
                  {isl.name}
                </span>
                <h3>{caught ? m.name : '神秘未收服怪獸'}</h3>
                <p>{caught ? `「${m.quote}」` : `去「${isl.name}」闖關就會遇見佢！`}</p>
                {!caught && (
                  <button
                    className="wood-btn sm soft"
                    onClick={() => {
                      playWoodTap();
                      onGoIsland(m.islandId);
                    }}
                  >
                    去{isl.name}搵佢 →
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
