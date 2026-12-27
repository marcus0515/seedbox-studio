import React from 'react';

export const SeedboxEmblem: React.FC = () => (
  <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <rect x="4" y="13" width="24" height="14" rx="4" fill="#FFFDF8" opacity="0.95" />
    <path d="M16 14C16 8.5 20.5 5 25 5C25 10 21.5 14 16 14Z" fill="#FFE09C" />
    <path d="M16 14C16 9.5 12 6.5 7.5 6.5C7.5 11 11 14 16 14Z" fill="#F8C471" />
    <line x1="16" y1="13" x2="16" y2="23" stroke="#C75138" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="11" cy="20" r="2" fill="#C75138" />
    <circle cx="21" cy="20" r="2" fill="#C75138" />
  </svg>
);

export const TrayIconChinese: React.FC = () => (
  <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <rect x="6" y="6" width="36" height="36" rx="8" fill="#FFFDF8" stroke="#C75138" strokeWidth="2.5" />
    <line x1="24" y1="8" x2="24" y2="40" stroke="#E9B8AC" strokeWidth="1.5" strokeDasharray="3 3" />
    <line x1="8" y1="24" x2="40" y2="24" stroke="#E9B8AC" strokeWidth="1.5" strokeDasharray="3 3" />
    <path d="M14 17H34M24 12V35M17 24L13 33M31 24L35 33" stroke="#C75138" strokeWidth="3.2" strokeLinecap="round" />
  </svg>
);

export const TrayIconCambridge: React.FC = () => (
  <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <rect x="6" y="18" width="36" height="22" rx="6" fill="#2A5985" />
    <rect x="10" y="9" width="28" height="16" rx="4" fill="#FFFDF8" stroke="#2A5985" strokeWidth="2.2" />
    <text x="24" y="21" textAnchor="middle" fill="#2A5985" fontSize="11" fontWeight="700" fontFamily="Andika, sans-serif">ABC</text>
    <rect x="19" y="27" width="10" height="4" rx="2" fill="#A9C8E4" />
  </svg>
);

export const TrayIconPhonics: React.FC = () => (
  <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <rect x="6" y="14" width="18" height="22" rx="5" fill="#FFFDF8" stroke="#C48322" strokeWidth="2.5" />
    <text x="15" y="29" textAnchor="middle" fill="#C48322" fontSize="14" fontWeight="700" fontFamily="Andika, sans-serif">a</text>
    <path d="M29 19C32.5 21.5 32.5 28.5 29 31" stroke="#C48322" strokeWidth="3" strokeLinecap="round" />
    <path d="M35 14C40.5 18.5 40.5 31.5 35 36" stroke="#C48322" strokeWidth="3" strokeLinecap="round" opacity="0.65" />
  </svg>
);

export const TrayIconMath: React.FC = () => (
  <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <rect x="7" y="8" width="34" height="32" rx="7" fill="#FFFDF8" stroke="#357554" strokeWidth="2.5" />
    <line x1="11" y1="18" x2="37" y2="18" stroke="#A3C7B3" strokeWidth="2.5" />
    <line x1="11" y1="30" x2="37" y2="30" stroke="#A3C7B3" strokeWidth="2.5" />
    <circle cx="17" cy="18" r="4" fill="#357554" />
    <circle cx="27" cy="18" r="4" fill="#357554" />
    <circle cx="17" cy="30" r="4" fill="#D49B2A" />
    <circle cx="27" cy="30" r="4" fill="#D49B2A" />
    <circle cx="35" cy="30" r="4" fill="#C75138" />
  </svg>
);

export const TrayIconP1: React.FC = () => (
  <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <circle cx="24" cy="24" r="18" fill="#FFFDF8" stroke="#7A4E65" strokeWidth="2.5" />
    <path d="M24 12L27.4 19.2L35.2 20.2L29.5 25.6L31 33.4L24 29.6L17 33.4L18.5 25.6L12.8 20.2L20.6 19.2L24 12Z" fill="#D49B2A" stroke="#7A4E65" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
);

export const TrayIconTeacher: React.FC = () => (
  <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <circle cx="16" cy="17" r="5" fill="#267378" />
    <path d="M9 34C9 29.5 12 26 16 26C20 26 23 29.5 23 34" fill="#267378" />
    <circle cx="32" cy="17" r="5" fill="#C48322" />
    <path d="M25 34C25 29.5 28 26 32 26C36 26 39 29.5 39 34" fill="#C48322" />
  </svg>
);

export const SpeakerIcon: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M4 9.5V14.5H8L13.5 19V5L8 9.5H4Z" fill="currentColor" />
    <path d="M17 8.5C18.5 10 18.5 14 17 15.5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
    <path d="M19.8 6C22.4 8.8 22.4 15.2 19.8 18" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" opacity="0.7" />
  </svg>
);
