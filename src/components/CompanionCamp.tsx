import React, { useState } from 'react';
import { COMPANIONS, getCompanionById, getToolById, TOOLS } from '../data/rpgCatalog';
import { playChimeGood, playSoftThud, playWoodTap } from '../lib/audio';
import { buyAndEquipCompanion, buyAndEquipTool, equipCompanion, equipTool } from '../lib/rpgStorage';
import type { RpgProfile } from '../types';
import { CompanionSprite, ToolIconSvg } from './RpgSprites';

interface CompanionCampProps {
  profile: RpgProfile;
  onProfileChange: (next: RpgProfile) => void;
}

export const CompanionCamp: React.FC<CompanionCampProps> = ({ profile, onProfileChange }) => {
  const [tab, setTab] = useState<'companions' | 'tools'>('companions');
  const [notice, setNotice] = useState<string | null>(null);

  const activeCompanion = getCompanionById(profile.activeCompanionId);
  const activeTool = getToolById(profile.activeToolId);

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 2400);
  };

  return (
    <div className="world-map-content">
      {/* Live Pedestal Preview */}
      <section className="camp-pedestal">
        <div className="camp-preview-stage" style={{ background: activeCompanion.bg }}>
          <CompanionSprite
            id={activeCompanion.id}
            toolId={activeTool.id}
            state="victory"
            size={112}
          />
        </div>
        <div className="camp-preview-info">
          <span className="island-kicker">ACTIVE PARTNER · 出戰小夥伴</span>
          <h2>
            {activeCompanion.name}
            <span className="camp-species-tag">{activeCompanion.species}</span>
          </h2>
          <p className="camp-super-box">
            <strong>🌟 專屬大招：{activeCompanion.superName}</strong>
            <span>{activeCompanion.superDesc}</span>
          </p>
          <div className="camp-equipped-tool">
            <ToolIconSvg toolId={activeTool.id} size={32} />
            <div>
              <strong>現正裝備：{activeTool.name}</strong>
              <span>{activeTool.desc}</span>
            </div>
          </div>
        </div>
      </section>

      {notice && <div className="whisper-bar good" style={{ marginBottom: 12 }}>{notice}</div>}

      <div className="filter-tabs">
        <button
          className={`filter-tab${tab === 'companions' ? ' active' : ''}`}
          onClick={() => {
            playWoodTap();
            setTab('companions');
          }}
        >
          🦊 森林小夥伴（{profile.unlockedCompanions.length}/{COMPANIONS.length}）
        </button>
        <button
          className={`filter-tab${tab === 'tools' ? ' active' : ''}`}
          onClick={() => {
            playWoodTap();
            setTab('tools');
          }}
        >
          🪄 學習法寶（{profile.unlockedTools.length}/{TOOLS.length}）
        </button>
      </div>

      {tab === 'companions' ? (
        <div className="camp-grid">
          {COMPANIONS.map((c) => {
            const owned = profile.unlockedCompanions.includes(c.id);
            const equipped = profile.activeCompanionId === c.id;
            const canAfford = profile.coins >= c.cost;
            return (
              <div key={c.id} className={`camp-card${equipped ? ' equipped' : ''}`}>
                <div className="camp-card-art" style={{ background: c.bg }}>
                  <CompanionSprite id={c.id} state={equipped ? 'victory' : 'idle'} size={78} />
                  {equipped && <span className="camp-badge-on">出戰中</span>}
                </div>
                <div className="camp-card-body">
                  <h3>
                    {c.name} <small>{c.species}</small>
                  </h3>
                  <p className="camp-card-super">🌟 {c.superName}</p>
                  <p className="camp-card-hint">{owned ? c.title : c.unlockHint}</p>
                  {equipped ? (
                    <button className="wood-btn sm" disabled>
                      ✓ 正在同行
                    </button>
                  ) : owned ? (
                    <button
                      className="wood-btn primary sm"
                      onClick={() => {
                        playChimeGood();
                        onProfileChange(equipCompanion(c.id));
                        showToast(`已切換「${c.name}」一齊出發冒險！`);
                      }}
                    >
                      派佢出戰！
                    </button>
                  ) : (
                    <button
                      className={`wood-btn sm${canAfford ? ' primary' : ''}`}
                      onClick={() => {
                        const res = buyAndEquipCompanion(c.id);
                        if (res) {
                          playChimeGood();
                          onProfileChange(res);
                          showToast(`🎉 成功解鎖新夥伴「${c.name}」！`);
                        } else {
                          playSoftThud();
                          showToast(`仲差 ${c.cost - profile.coins} 粒金松果，多打一局就儲夠！`);
                        }
                      }}
                    >
                      🌰 {c.cost} 解鎖
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="camp-grid">
          {TOOLS.map((t) => {
            const owned = profile.unlockedTools.includes(t.id);
            const equipped = profile.activeToolId === t.id;
            const canAfford = profile.coins >= t.cost;
            return (
              <div key={t.id} className={`camp-card${equipped ? ' equipped' : ''}`}>
                <div className="camp-card-art" style={{ background: '#FAF4E8' }}>
                  <ToolIconSvg toolId={t.id} size={58} />
                  {equipped && <span className="camp-badge-on">裝備中</span>}
                </div>
                <div className="camp-card-body">
                  <h3>{t.name}</h3>
                  <p className="camp-card-hint">{t.desc}</p>
                  {equipped ? (
                    <button className="wood-btn sm" disabled>
                      ✓ 正在裝備
                    </button>
                  ) : owned ? (
                    <button
                      className="wood-btn primary sm"
                      onClick={() => {
                        playChimeGood();
                        onProfileChange(equipTool(t.id));
                        showToast(`已裝備法寶「${t.name}」！`);
                      }}
                    >
                      立即裝備
                    </button>
                  ) : (
                    <button
                      className={`wood-btn sm${canAfford ? ' primary' : ''}`}
                      onClick={() => {
                        const res = buyAndEquipTool(t.id);
                        if (res) {
                          playChimeGood();
                          onProfileChange(res);
                          showToast(`🎉 成功解鎖法寶「${t.name}」！`);
                        } else {
                          playSoftThud();
                          showToast(`仲差 ${t.cost - profile.coins} 粒金松果，快啲去冒險賺取！`);
                        }
                      }}
                    >
                      🌰 {t.cost} 解鎖
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
