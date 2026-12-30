import React, { useEffect, useMemo, useState } from 'react';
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
import { fetchLiveStatus, saveLiveConfig } from '../lib/geminiLive';

interface AdultZoneProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onReviewWeakChinese: (words: string[]) => void;
  onReviewWeakCambridge: (words: string[]) => void;
  onBack: () => void;
}

export const AdultZone: React.FC<AdultZoneProps> = ({
  settings,
  onUpdateSettings,
  onReviewWeakChinese,
  onReviewWeakCambridge,
  onBack,
}) => {
  const [customTitle, setCustomTitle] = useState('');
  const [customSubject, setCustomSubject] = useState<'chinese' | 'english'>('chinese');
  const [customRaw, setCustomRaw] = useState('');
  const [customDecks, setCustomDecks] = useState<CustomDeck[]>(() => loadCustomDecks());

  // Gemini Live write-only key configuration
  const [liveConfigured, setLiveConfigured] = useState<boolean | null>(null);
  const [liveVoice, setLiveVoice] = useState('Aoede');
  const [liveKeyInput, setLiveKeyInput] = useState('');
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveMsg, setLiveMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    fetchLiveStatus()
      .then((res) => {
        setLiveConfigured(Boolean(res.configured));
        if (res.voice) setLiveVoice(res.voice);
      })
      .catch(() => setLiveConfigured(false));
  }, []);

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
            ← 返去小朋友教具架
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

      {/* Gemini Live AI Teacher Key Settings (Write-Only, Stored in Cloudflare D1) */}
      <div className="wood-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>AI 動畫老師（Gemini Live）設定</h2>
          <span
            className="wood-chip"
            style={{
              background: liveConfigured ? 'var(--wood-math-soft)' : 'var(--wood-gold-soft)',
              color: liveConfigured ? 'var(--wood-math)' : '#87540b',
            }}
          >
            {liveConfigured === null
              ? '檢查中…'
              : liveConfigured
              ? '已設定 API Key（安全儲存於雲端）'
              : '尚未設定 API Key'}
          </span>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: '0.88rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
          「木籽學堂」使用官方 Gemini Live WebRTC 連線，API Key 只會安全存於你個人 Cloudflare 後端（只寫唔讀，瀏覽器永遠睇唔到）。
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            style={{ color: 'var(--wood-en)', fontWeight: 800, marginLeft: 6, textDecoration: 'underline' }}
          >
            前往 Google AI Studio 拎 Key ↗
          </a>
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, marginBottom: 10 }}>
          <input
            type="password"
            className="wood-input"
            placeholder={liveConfigured ? '如需更換，貼上新嘅 Gemini API Key（AQ. 或 AIza...）' : '貼上 Gemini API Key（AQ. 或 AIza...）'}
            value={liveKeyInput}
            onChange={(e) => setLiveKeyInput(e.target.value)}
            autoComplete="off"
          />
          <button
            className="wood-btn primary sm"
            disabled={liveBusy || liveKeyInput.trim().length < 20}
            onClick={async () => {
              playWoodTap();
              setLiveBusy(true);
              setLiveMsg(null);
              try {
                const res = await saveLiveConfig({ apiKey: liveKeyInput.trim(), voice: liveVoice });
                if (res.ok && res.configured) {
                  setLiveConfigured(true);
                  setLiveKeyInput('');
                  setLiveMsg({ tone: 'ok', text: '驗證成功！已儲存到 Cloudflare 雲端。' });
                } else {
                  setLiveMsg({ tone: 'err', text: res.error || '驗證失敗，請檢查 API Key。' });
                }
              } catch {
                setLiveMsg({ tone: 'err', text: '網絡錯誤，請重試。' });
              } finally {
                setLiveBusy(false);
              }
            }}
          >
            {liveBusy ? '驗證中…' : '測試並儲存'}
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', fontWeight: 700 }}>陳老師預設聲線：</span>
            {([
              ['yue-hk-advisor-1', '純正粵語女聲'],
              ['Aoede', '溫柔女聲'],
              ['Leda', '親切女聲'],
              ['yue-hk-concierge-1', '純正粵語男聲'],
            ] as const).map(([v, label]) => (
              <button
                key={v}
                className={`filter-tab${liveVoice === v ? ' active' : ''}`}
                onClick={async () => {
                  playWoodTap();
                  setLiveVoice(v);
                  await saveLiveConfig({ voice: v }).catch(() => {});
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {liveConfigured && (
            <button
              className="wood-btn sm"
              disabled={liveBusy}
              onClick={async () => {
                playWoodTap();
                setLiveBusy(true);
                const res = await saveLiveConfig({ clear: true }).catch(() => ({ ok: false, configured: true }));
                setLiveConfigured(Boolean(res.configured));
                setLiveMsg({ tone: 'ok', text: '已清除已儲存嘅 API Key。' });
                setLiveBusy(false);
              }}
            >
              清除已存 Key
            </button>
          )}
        </div>

        {liveMsg && (
          <div className={`live-alert-box ${liveMsg.tone}`} style={{ marginTop: 10 }}>
            {liveMsg.text}
          </div>
        )}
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
            已自訂 {customDecks.length} 組字卡（會出現喺中文教具箱）
          </span>
        </div>
      </div>
    </div>
  );
};
