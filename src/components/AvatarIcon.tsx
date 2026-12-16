import type { AvatarId } from '../shared/types';

interface AvatarIconProps {
  avatar: AvatarId;
  color: string;
  size?: number;
  className?: string;
}

export function AvatarIcon({ avatar, color, size = 44, className = '' }: AvatarIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="24" cy="24" r="22" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="2.5" />
      {avatar === 'fox' && (
        <g>
          <path d="M12 16L17 24L12 31L24 37L36 31L31 24L36 16L27 20H21L12 16Z" fill="#FB923C" />
          <path d="M18 28L24 37L30 28L24 31L18 28Z" fill="#FFF7ED" />
          <circle cx="20" cy="25" r="2" fill="#0F172A" />
          <circle cx="28" cy="25" r="2" fill="#0F172A" />
          <circle cx="24" cy="31" r="2" fill="#0F172A" />
        </g>
      )}
      {avatar === 'cat' && (
        <g>
          <path d="M13 15L19 21H29L35 15V29C35 34 30 37 24 37C18 37 13 34 13 29V15Z" fill="#FDE047" />
          <circle cx="19.5" cy="26" r="2" fill="#0F172A" />
          <circle cx="28.5" cy="26" r="2" fill="#0F172A" />
          <path d="M22 30L24 32L26 30" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
      {avatar === 'panda' && (
        <g>
          <circle cx="15" cy="17" r="4.5" fill="#1E293B" />
          <circle cx="33" cy="17" r="4.5" fill="#1E293B" />
          <circle cx="24" cy="26" r="11" fill="#F8FAFC" />
          <ellipse cx="19.5" cy="25" rx="3.2" ry="3.8" fill="#1E293B" />
          <ellipse cx="28.5" cy="25" rx="3.2" ry="3.8" fill="#1E293B" />
          <circle cx="19.5" cy="24.5" r="1.2" fill="#F8FAFC" />
          <circle cx="28.5" cy="24.5" r="1.2" fill="#F8FAFC" />
          <circle cx="24" cy="30" r="2" fill="#1E293B" />
        </g>
      )}
      {avatar === 'frog' && (
        <g>
          <circle cx="17" cy="18" r="4.5" fill="#4ADE80" />
          <circle cx="31" cy="18" r="4.5" fill="#4ADE80" />
          <ellipse cx="24" cy="28" rx="12" ry="9" fill="#22C55E" />
          <circle cx="17" cy="18" r="2" fill="#0F172A" />
          <circle cx="31" cy="18" r="2" fill="#0F172A" />
          <path d="M18 30C20 33 28 33 30 30" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
      {avatar === 'lion' && (
        <g>
          <circle cx="24" cy="25" r="13" fill="#D97706" />
          <circle cx="24" cy="26" r="9.5" fill="#FBBF24" />
          <circle cx="20.5" cy="24.5" r="1.8" fill="#0F172A" />
          <circle cx="27.5" cy="24.5" r="1.8" fill="#0F172A" />
          <polygon points="22,28 26,28 24,31" fill="#78350F" />
        </g>
      )}
      {avatar === 'owl' && (
        <g>
          <ellipse cx="24" cy="26" rx="11" ry="11" fill="#94A3B8" />
          <circle cx="19" cy="24" r="4.5" fill="#F8FAFC" />
          <circle cx="29" cy="24" r="4.5" fill="#F8FAFC" />
          <circle cx="19" cy="24" r="2" fill="#0F172A" />
          <circle cx="29" cy="24" r="2" fill="#0F172A" />
          <polygon points="22,27 26,27 24,31" fill="#F59E0B" />
        </g>
      )}
      {avatar === 'octo' && (
        <g>
          <circle cx="24" cy="22" r="10" fill="#F472B6" />
          <path d="M15 30C15 34 19 35 19 31M21 31C21 35 24 35 24 31M24 31C24 35 27 35 27 31M29 31C29 35 33 34 33 30" stroke="#F472B6" strokeWidth="3" strokeLinecap="round" />
          <circle cx="20.5" cy="21" r="1.8" fill="#0F172A" />
          <circle cx="27.5" cy="21" r="1.8" fill="#0F172A" />
        </g>
      )}
      {avatar === 'dino' && (
        <g>
          <path d="M16 14L20 17L24 13L28 17L32 14L34 26C34 33 29 37 24 37C19 37 14 33 14 26L16 14Z" fill="#38BDF8" />
          <circle cx="20" cy="24" r="2" fill="#0F172A" />
          <circle cx="28" cy="24" r="2" fill="#0F172A" />
          <path d="M19 30H29" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
