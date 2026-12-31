import React, { useEffect, useState } from 'react';
import { PRELOADED_EN_CARDS, PRELOADED_ZH_CARDS } from '../data/nanoBananaCards';

/**
 * Resolve a real-world Nano Banana photograph URL for ANY Chinese or English word!
 * - 1st priority: Pre-generated 0ms static Nano Banana WebP in /assets/cards/
 * - 2nd priority: Live Nano Banana endpoint (/api/word-image) with permanent Cloudflare R2 cache
 * - Completely retires legacy ARASAAC flat SVG/clipart (/api/pic/*.png)!
 */
export function resolveWordPhotoUrl(
  word: string,
  opts?: { meaning?: string; lang?: 'zh' | 'en'; existingPicUrl?: string | null }
): string {
  const cleanWord = word.trim();
  if (!cleanWord) return '';
  const lang = opts?.lang || (/[\u4e00-\u9fff]/.test(cleanWord) ? 'zh' : 'en');

  // Direct local Nano Banana asset already provided
  if (opts?.existingPicUrl && opts.existingPicUrl.startsWith('/assets/cards/')) {
    return opts.existingPicUrl;
  }

  // Instant 0ms pre-rendered Nano Banana WebP manifest
  if (lang === 'zh' && PRELOADED_ZH_CARDS[cleanWord]) {
    return PRELOADED_ZH_CARDS[cleanWord];
  }
  const lower = cleanWord.toLowerCase();
  if (lang === 'en' && PRELOADED_EN_CARDS[lower]) {
    return PRELOADED_EN_CARDS[lower];
  }

  // Live Nano Banana endpoint with permanent R2 cache (no ARASAAC SVGs!)
  const params = new URLSearchParams({
    word: cleanWord,
    lang,
  });
  if (opts?.meaning) {
    params.set('meaning', opts.meaning.slice(0, 90));
  }
  return `/api/word-image?${params.toString()}`;
}

export function resolvePicUrl(picUrl?: string | null, word?: string, meaning?: string): string | null {
  // Always upgrade legacy /api/pic/ (ARASAAC cartoon icons) to real Nano Banana photos when word is known!
  if (word && word.trim()) {
    return resolveWordPhotoUrl(word, { meaning, existingPicUrl: picUrl });
  }
  if (!picUrl) return null;
  if (picUrl.startsWith('/assets/cards/') || picUrl.startsWith('/api/word-image')) {
    return picUrl;
  }
  return picUrl;
}

export const PictureFrameIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <circle cx="8.5" cy="9.5" r="1.6" fill="currentColor" stroke="none" />
    <path d="M21 16l-5.2-5.2a1.5 1.5 0 0 0-2.1 0L6 18.5" />
  </svg>
);

interface WordPictureCardProps {
  picUrl?: string | null;
  swatch?: string;
  label: string;
  caption?: string;
  compact?: boolean;
  onHide?: () => void;
}

export const WordPictureCard: React.FC<WordPictureCardProps> = ({
  picUrl,
  swatch,
  label,
  caption,
  compact = false,
  onHide,
}) => {
  // Automatically serve real Nano Banana photograph for every Chinese & English word!
  const resolved = resolveWordPhotoUrl(label, {
    meaning: caption,
    existingPicUrl: picUrl,
  });
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setErrored(false);
  }, [resolved, swatch, label]);

  if (!resolved && !swatch) return null;

  return (
    <div
      className={`word-pic-reveal${compact ? ' compact' : ''}`}
      role="region"
      aria-label={`${label} 的實物圖片解釋`}
      onClick={(e) => {
        if (onHide) {
          e.stopPropagation();
          onHide();
        }
      }}
      title={onHide ? '點一下可收起圖片' : undefined}
    >
      {resolved && !errored ? (
        <div className={`word-pic-artbox photo-card${loaded ? ' loaded' : ''}`}>
          {!loaded && <span className="word-pic-loading">載入實景相片…</span>}
          <img
            src={resolved}
            alt={label}
            loading="eager"
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={() => setErrored(true)}
          />
        </div>
      ) : swatch ? (
        <div className="word-pic-swatchbox">
          <div className="word-pic-swatch" style={{ background: swatch }} />
        </div>
      ) : null}
      {caption && <span className="word-pic-caption">{caption}</span>}
    </div>
  );
};
