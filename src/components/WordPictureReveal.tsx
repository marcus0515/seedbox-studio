import React, { useEffect, useState } from 'react';

export function resolvePicUrl(picUrl?: string | null): string | null {
  if (!picUrl) return null;
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    picUrl.startsWith('/api/pic/')
  ) {
    const id = picUrl.slice('/api/pic/'.length).replace(/\.png$/i, '');
    if (/^\d+$/.test(id)) {
      return `https://static.arasaac.org/pictograms/${id}/${id}_500.png`;
    }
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
  const resolved = resolvePicUrl(picUrl);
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
      aria-label={`${label} 的圖片解釋`}
      onClick={(e) => {
        if (onHide) {
          e.stopPropagation();
          onHide();
        }
      }}
      title={onHide ? '點一下可收起圖片' : undefined}
    >
      {resolved && !errored ? (
        <div className={`word-pic-artbox${loaded ? ' loaded' : ''}`}>
          {!loaded && <span className="word-pic-loading">載入圖片…</span>}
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
