import React, { useMemo, useState } from 'react';
import type { TeacherSession, TeacherStudent } from '../types';
import { playChimeGood, playVoiceKey, playWoodTap } from '../lib/audio';
import { deleteTeacherSession, loadTeacherSessions, saveTeacherSession } from '../lib/storage';
import { SpeakerIcon } from './MontessoriIcons';
import { PictureFrameIcon, WordPictureCard } from './WordPictureReveal';

export interface TeacherDeckOption {
  id: string;
  label: string;
  lang: 'yue' | 'en';
  items: { word: string; sub?: string; icon?: string; swatch?: string; picUrl?: string | null; audioKey?: string }[];
}

interface TeacherStageProps {
  decks: TeacherDeckOption[];
  onBack: () => void;
}

const AVATARS = ['🦊', '🐻', '🐰', '🐼'];

export const TeacherStage: React.FC<TeacherStageProps> = ({ decks, onBack }) => {
  const [savedSessions, setSavedSessions] = useState<TeacherSession[]>(() => loadTeacherSessions());
  const [studentNames, setStudentNames] = useState<string[]>(['小朋友 1', '小朋友 2']);
  const [selectedDeckId, setSelectedDeckId] = useState<string>(decks[0]?.id ?? '');
  const [activeSession, setActiveSession] = useState<TeacherSession | null>(null);
  const [turnIndex, setTurnIndex] = useState(0);
  const [cardIndex, setCardIndex] = useState(0);
  const [showPicture, setShowPicture] = useState(false);

  const selectedDeck = useMemo(
    () => decks.find((d) => d.id === (activeSession?.deckId ?? selectedDeckId)) ?? decks[0],
    [decks, activeSession, selectedDeckId]
  );

  const startNewSession = () => {
    const cleanNames = studentNames.map((n) => n.trim()).filter(Boolean);
    if (cleanNames.length === 0 || !selectedDeck) return;
    playWoodTap();
    const students: TeacherStudent[] = cleanNames.map((name, i) => ({
      id: `stu-${i + 1}`,
      name,
      avatar: AVATARS[i % AVATARS.length],
      stars: 0,
      tries: 0,
    }));
    const now = new Date().toISOString();
    const session: TeacherSession = {
      id: `ts-${Date.now()}`,
      title: `${selectedDeck.label}（${cleanNames.join('、')}）`,
      deckId: selectedDeck.id,
      students,
      createdAt: now,
      updatedAt: now,
    };
    setSavedSessions(saveTeacherSession(session));
    setActiveSession(session);
    setTurnIndex(0);
    setCardIndex(0);
    setShowPicture(false);
  };

  const scoreTurn = (gotStar: boolean) => {
    if (!activeSession || !selectedDeck) return;
    if (gotStar) playChimeGood();
    else playWoodTap();

    const curIdx = turnIndex % activeSession.students.length;
    const updatedStudents = activeSession.students.map((st, idx) =>
      idx === curIdx
        ? { ...st, stars: st.stars + (gotStar ? 1 : 0), tries: st.tries + 1 }
        : st
    );
    const updated: TeacherSession = {
      ...activeSession,
      students: updatedStudents,
      updatedAt: new Date().toISOString(),
    };
    setActiveSession(updated);
    setSavedSessions(saveTeacherSession(updated));
    setShowPicture(false);
    setTurnIndex((t) => t + 1);
    setCardIndex((c) => (c + 1) % Math.max(1, selectedDeck.items.length));
  };

  if (activeSession && selectedDeck) {
    const currentStudent = activeSession.students[turnIndex % activeSession.students.length];
    const card = selectedDeck.items[cardIndex % selectedDeck.items.length];

    return (
      <div
        className="stage-shell"
        style={
          {
            '--accent': 'var(--wood-teacher)',
            '--accent-lip': 'var(--wood-teacher-lip)',
            '--accent-soft': 'var(--wood-teacher-soft)',
          } as React.CSSProperties
        }
      >
        <div className="stage-top">
          <button
            className="wood-btn sm"
            onClick={() => {
              playWoodTap();
              setActiveSession(null);
            }}
          >
            ← 結束課堂
          </button>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            {activeSession.students.map((st, idx) => {
              const isTurn = idx === turnIndex % activeSession.students.length;
              return (
                <div
                  key={st.id}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 14,
                    background: isTurn ? 'var(--wood-teacher)' : 'var(--card-ivory)',
                    color: isTurn ? '#fff' : 'var(--ink-primary)',
                    border: '2px solid var(--card-edge)',
                    fontWeight: 800,
                    fontSize: '0.9rem',
                  }}
                >
                  {st.avatar} {st.name} · ⭐{st.stars}
                </div>
              );
            })}
          </div>

          <span className="stage-title-pill">{selectedDeck.label}</span>
        </div>

        <div className="stage-board">
          <div className="stage-prompt-row">
            <div className="whisper-bar good" style={{ fontSize: '1.1rem' }}>
              輪到 {currentStudent.avatar} <strong>{currentStudent.name}</strong> 作答！
            </div>
            {card && (card.picUrl || card.swatch) && (
              <button
                type="button"
                className={`wood-btn sm${showPicture ? ' primary' : ' soft'}`}
                onClick={() => {
                  playWoodTap();
                  setShowPicture((v) => !v);
                }}
              >
                <PictureFrameIcon size={16} /> {showPicture ? '收起圖片' : '睇圖片解釋'}
              </button>
            )}
          </div>

          {card && (
            <div
              className="hero-word-card"
              onClick={() => playVoiceKey(card.audioKey, { text: card.word, lang: selectedDeck.lang })}
            >
              <div className="word-card-body">
                {showPicture && (
                  <WordPictureCard
                    picUrl={card.picUrl}
                    swatch={card.swatch}
                    label={card.word}
                    onHide={() => {
                      playWoodTap();
                      setShowPicture(false);
                    }}
                  />
                )}
                <div className={selectedDeck.lang === 'en' ? 'hero-word-en' : 'hero-word-zh'}>{card.word}</div>
              </div>
              {card.sub && <div style={{ color: 'var(--ink-secondary)', fontWeight: 700 }}>{card.sub}</div>}

              <button
                className="speaker-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  playVoiceKey(card.audioKey, { text: card.word, lang: selectedDeck.lang });
                }}
              >
                <SpeakerIcon /> 播放真人讀音
              </button>
            </div>
          )}

          <div className="stage-actions">
            <button className="wood-btn lg" onClick={() => scoreTurn(false)}>
              🔄 老師帶讀，下一個
            </button>
            <button className="wood-btn primary lg" onClick={() => scoreTurn(true)}>
              ⭐ 讀到！加一粒星
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="shelf-page"
      style={
        {
          '--accent': 'var(--wood-teacher)',
          '--accent-lip': 'var(--wood-teacher-lip)',
          '--accent-soft': 'var(--wood-teacher-soft)',
        } as React.CSSProperties
      }
    >
      <div className="subpage-bar">
        <div className="subpage-heading">
          <button className="wood-btn sm" onClick={onBack}>
            ← 返回教具架
          </button>
          <h1>老師輪流模式（免登入即開）</h1>
        </div>
      </div>

      <div className="wood-panel">
        <h2 style={{ margin: '0 0 12px', fontSize: '1.15rem' }}>1. 加入 1–4 位小朋友</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginBottom: 12 }}>
          {studentNames.map((name, idx) => (
            <div key={idx} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: '1.5rem' }}>{AVATARS[idx % AVATARS.length]}</span>
              <input
                className="wood-input"
                value={name}
                placeholder={`小朋友 ${idx + 1}`}
                onChange={(e) =>
                  setStudentNames((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                }
              />
              {studentNames.length > 1 && (
                <button
                  className="wood-btn sm"
                  onClick={() => setStudentNames((prev) => prev.filter((_, i) => i !== idx))}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
        {studentNames.length < 4 && (
          <button
            className="wood-btn sm"
            onClick={() => setStudentNames((prev) => [...prev, `小朋友 ${prev.length + 1}`])}
          >
            ＋ 新增小朋友
          </button>
        )}

        <h2 style={{ margin: '20px 0 10px', fontSize: '1.15rem' }}>2. 選擇今堂教材（中文／補習／升小一／Cambridge）</h2>
        <select
          className="wood-input"
          value={selectedDeckId}
          onChange={(e) => setSelectedDeckId(e.target.value)}
        >
          {decks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}（{d.items.length} 字）
            </option>
          ))}
        </select>

        <div style={{ marginTop: 18 }}>
          <button className="wood-btn primary lg" onClick={startNewSession}>
            ▶️ 立即開始輪流練習
          </button>
        </div>
      </div>

      {savedSessions.length > 0 && (
        <div className="wood-panel">
          <h2 style={{ margin: '0 0 12px', fontSize: '1.1rem' }}>已儲存課堂紀錄（自動雲端同步）</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {savedSessions.map((sess) => (
              <div
                key={sess.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: 'var(--bg-linen)',
                }}
              >
                <div>
                  <strong>{sess.title}</strong>
                  <div style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginTop: 4 }}>
                    {sess.students.map((s) => `${s.avatar}${s.name} ⭐${s.stars}`).join('  ·  ')}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="wood-btn sm soft"
                    onClick={() => {
                      playWoodTap();
                      setActiveSession(sess);
                      setTurnIndex(0);
                      setCardIndex(0);
                    }}
                  >
                    繼續
                  </button>
                  <button
                    className="wood-btn sm"
                    onClick={() => setSavedSessions(deleteTeacherSession(sess.id))}
                  >
                    刪除
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
