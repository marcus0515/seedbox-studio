import React, { useMemo, useState } from 'react';
import type { AppSettings, CustomDeck, MemoryRecord } from '../types';
import {
  loadCustomDecks,
  loadLogs,
  loadMemoryMap,
  loadStamps,
  saveCustomDeck,
  todayIsoDate,
} from '../lib/storage';
import { playWoodTap } from '../lib/audio';

interface AdultZoneProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onReviewWeakChinese: (words: string[]) => void;
  onReviewWeakCambridge: (words: string[]) => void;
  onResetRpg?: () => void;
  onBack: () => void;
}

export const AdultZone: React.FC<AdultZoneProps> = ({
  settings,
  onUpdateSettings,
  onReviewWeakChinese,
  onReviewWeakCambridge,
  onResetRpg,
  onBack,
}) => {
  const [customTitle, setCustomTitle] = useState('');
  const [customSubject, setCustomSubject] = useState<'chinese' | 'english'>('chinese');
  const [customRaw, setCustomRaw] = useState('');
  const [customDecks, setCustomDecks] = useState<CustomDeck[]>(() => loadCustomDecks());

  const stamps = useMemo(() => loadStamps(), []);
  const logs = useMemo(() => loadLogs(), []);
  const memoryList: MemoryRecord[] = useMemo(() => Object.values(loadMemoryMap()), []);

  const today = todayIsoDate();
  const todayStamps = stamps.filter((s) => s.stampDate === today);
  const todayLogs = logs.filter((l) => l.createdAt.startsWith(today));
  const todayCorrect = todayLogs.filter((l) => l.correct).length;

  const zhWeak = memoryList.filter((m) => m.domain === 'chinese' && m.box === 1);
  const zhMastered = memoryList.filter((m) => m.domain === 'chinese' && m.box === 3);
  const camWeak = memoryList.filter((m) => m.domain === 'cambridge' && m.box === 1);
  const camMastered = memoryList.filter((m) => m.domain === 'cambridge' && m.box === 3);

  const handleAddCustomDeck = () => {
    const title = customTitle.trim();
    const words = customRaw
      .split(/[\n,，、]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!title || words.length === 0) return;
    playWoodTap();
    const deck: CustomDeck = {
      id: `custom-${Date.now()}`,
      grade: settings.grade,
      subject: customSubject,
      title,
      items: words.map((w) => ({ word: w })),
      createdAt: new Date().toISOString(),
    };
    setCustomDecks(saveCustomDeck(deck));
    setCustomTitle('');
    setCustomRaw('');
  };

  return (
    <div className="shelf-page">
      <div className="subpage-bar">
        <div className="subpage-heading">
          <button className="wood-btn sm" onClick={onBack}>
            ← 返回冒險島
          </button>
          <h1>大人專區 · 學習紀錄與設定</h1>
        </div>
      </div>

      {/* Today's Stats */}
      <div className="adult-grid">
        <div className="stat-wood-card">
          <div className="stat-num">{todayStamps.length}</div>
          <div className="stat-label">今日拎到嘅木籽印仔</div>
        </div>
        <div className="stat-wood-card">
          <div className="stat-num">{todayLogs.length}</div>
          <div className="stat-label">今日作答次數（答啱 {todayCorrect} 次）</div>
        </div>
        <div className="stat-wood-card">
          <div className="stat-num" style={{ color: 'var(--wood-zh)' }}>
            {zhMastered.length}
          </div>
          <div className="stat-label">中文已牢記字詞（待重溫 {zhWeak.length}）</div>
        </div>
        <div className="stat-wood-card">
          <div className="stat-num" style={{ color: 'var(--wood-en)' }}>
            {camMastered.length}
          </div>
          <div className="stat-label">Cambridge 已牢記單字（待重溫 {camWeak.length}）</div>
        </div>
      </div>

      {/* ADHD & Focus Tuning */}
      <div className="wood-panel">
        <h2 style={{ margin: '0 0 12px', fontSize: '1.15rem' }}>專注力與語音設定</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: 6 }}>
              每回合木珠數量（建議專注力訓練用 5 粒珠）
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {([5, 8, 10] as const).map((n) => (
                <button
                  key={n}
                  className={`filter-tab${settings.roundSize === n ? ' active' : ''}`}
                  onClick={() => {
                    playWoodTap();
                    onUpdateSettings({ ...settings, roundSize: n });
                  }}
                >
                  {n} 粒珠
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: 6 }}>
              真人語音語速
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {([
                [0.65, '極慢 0.65×'],
                [0.8, '慢速 0.8×'],
                [1.0, '標準 1.0×'],
                [1.15, '較快 1.15×'],
              ] as const).map(([spd, lbl]) => (
                <button
                  key={spd}
                  className={`filter-tab${settings.speechSpeed === spd ? ' active' : ''}`}
                  onClick={() => {
                    playWoodTap();
                    onUpdateSettings({ ...settings, speechSpeed: spd });
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: 6 }}>
              學校課程年級
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['K2', 'K1'] as const).map((g) => (
                <button
                  key={g}
                  className={`filter-tab${settings.grade === g ? ' active' : ''}`}
                  onClick={() => {
                    playWoodTap();
                    onUpdateSettings({ ...settings, grade: g });
                  }}
                >
                  {g} {g === 'K2' ? '低班' : '幼兒班'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Spaced-Repetition Weak Words Box 1 */}
      <div className="wood-panel">
        <h2 style={{ margin: '0 0 12px', fontSize: '1.15rem' }}>📦 記憶盒第 1 格（需要重點重溫）</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
          <div style={{ padding: 14, borderRadius: 16, background: 'var(--wood-zh-soft)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong>中文字詞（{zhWeak.length}）</strong>
              {zhWeak.length > 0 && (
                <button
                  className="wood-btn sm primary"
                  style={{ '--accent': 'var(--wood-zh)', '--accent-lip': 'var(--wood-zh-lip)' } as React.CSSProperties}
                  onClick={() => onReviewWeakChinese(zhWeak.map((m) => m.label))}
                >
                  立即重溫
                </button>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {zhWeak.length === 0 ? (
                <span style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>暫時冇待重溫中文字，做得好好！</span>
              ) : (
                zhWeak.slice(0, 24).map((m) => (
                  <span key={m.itemKey} className="wood-chip" style={{ background: '#fff' }}>
                    {m.label}
                  </span>
                ))
              )}
            </div>
          </div>

          <div style={{ padding: 14, borderRadius: 16, background: 'var(--wood-en-soft)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong>Cambridge 英文（{camWeak.length}）</strong>
              {camWeak.length > 0 && (
                <button
                  className="wood-btn sm primary"
                  style={{ '--accent': 'var(--wood-en)', '--accent-lip': 'var(--wood-en-lip)' } as React.CSSProperties}
                  onClick={() => onReviewWeakCambridge(camWeak.map((m) => m.label))}
                >
                  立即重溫
                </button>
              )}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {camWeak.length === 0 ? (
                <span style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>暫時冇待重溫英文生字！</span>
              ) : (
                camWeak.slice(0, 24).map((m) => (
                  <span key={m.itemKey} className="wood-chip font-en" style={{ background: '#fff' }}>
                    {m.label} {m.meaning ? `(${m.meaning})` : ''}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add Custom P1 Interview Words */}
      <div className="wood-panel">
        <h2 style={{ margin: '0 0 10px', fontSize: '1.15rem' }}>＋ 自訂升小一面試／學校額外字卡</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, marginBottom: 10 }}>
          <input
            className="wood-input"
            placeholder="字卡組名稱（例如：面試學校常見字）"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
          />
          <select
            className="wood-input"
            style={{ width: 130 }}
            value={customSubject}
            onChange={(e) => setCustomSubject(e.target.value as 'chinese' | 'english')}
          >
            <option value="chinese">中文</option>
            <option value="english">英文</option>
          </select>
        </div>
        <textarea
          className="wood-input"
          rows={2}
          placeholder="輸入生字，用逗號或換行分隔（例如：誠實, 合作, 排隊, 舉手）"
          value={customRaw}
          onChange={(e) => setCustomRaw(e.target.value)}
        />
        <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <button className="wood-btn primary sm" onClick={handleAddCustomDeck}>
            儲存字卡組
          </button>
          <span style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>
            已自訂 {customDecks.length} 組字卡（會出現喺字詞森林島）
          </span>
        </div>
      </div>

      {onResetRpg && (
        <div className="wood-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <strong style={{ display: 'block' }}>重置冒險島 RPG 等級與金松果</strong>
            <span style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>
              只重置小夥伴解鎖、金松果與怪獸圖鑑，唔會刪除已學字詞記憶紀錄。
            </span>
          </div>
          <button
            className="wood-btn sm"
            onClick={() => {
              if (window.confirm('確定要重置冒險島等級、金松果與圖鑑？')) {
                onResetRpg();
              }
            }}
          >
            重置 RPG 進度
          </button>
        </div>
      )}
    </div>
  );
};
