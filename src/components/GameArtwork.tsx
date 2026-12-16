import type { GameId } from '../shared/types';

export function GameArtwork({ gameId, size = 48 }: { gameId: GameId | 'pentathlon'; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      {gameId === 'bowling' && (
        <g>
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#F59E0B" fillOpacity="0.16" />
          <path d="M24 14C24 11.8 25.8 10 28 10C30.2 10 32 11.8 32 14C32 17 34 19 34 25C34 31 32 37 28 37C24 37 22 31 22 25C22 19 24 17 24 14Z" fill="#F8FAFC" />
          <rect x="24.5" y="18" width="7" height="2.5" fill="#EF4444" />
          <circle cx="40" cy="40" r="12" fill="#F59E0B" />
          <circle cx="37" cy="36" r="1.8" fill="#0F172A" />
          <circle cx="42" cy="36" r="1.8" fill="#0F172A" />
          <circle cx="39.5" cy="41" r="1.8" fill="#0F172A" />
        </g>
      )}
      {gameId === 'smash' && (
        <g>
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#10B981" fillOpacity="0.16" />
          <ellipse cx="29" cy="25" rx="12" ry="14" transform="rotate(-30 29 25)" stroke="#10B981" strokeWidth="4" fill="#064E3B" fillOpacity="0.4" />
          <line x1="36" y1="36" x2="48" y2="49" stroke="#F8FAFC" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="45" cy="20" r="6.5" fill="#FACC15" />
          <path d="M40.5 17C42.5 19.5 42.5 22 40.5 24" stroke="#FFF" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}
      {gameId === 'racing' && (
        <g>
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#0EA5E9" fillOpacity="0.16" />
          <path d="M14 40L18 26H46L50 40H14Z" fill="#0EA5E9" />
          <rect x="22" y="21" width="20" height="8" rx="3" fill="#E0F2FE" />
          <circle cx="20" cy="42" r="5.5" fill="#0F172A" stroke="#CBD5E1" strokeWidth="2" />
          <circle cx="44" cy="42" r="5.5" fill="#0F172A" stroke="#CBD5E1" strokeWidth="2" />
          <rect x="13" y="14" width="38" height="4" rx="2" fill="#F8FAFC" fillOpacity="0.4" />
        </g>
      )}
      {gameId === 'fishing' && (
        <g>
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#38BDF8" fillOpacity="0.16" />
          <path d="M16 42C24 34 38 34 46 42" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
          <path d="M24 30C28 24 38 24 44 30C38 36 28 36 24 30Z" fill="#FB923C" />
          <polygon points="43,30 50,25 50,35" fill="#F97316" />
          <circle cx="29" cy="29" r="1.8" fill="#0F172A" />
          <path d="M22 14V26C22 28 24 29 25 27" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
      {gameId === 'quiz' && (
        <g>
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#F43F5E" fillOpacity="0.16" />
          <rect x="14" y="14" width="16" height="16" rx="4" fill="#F43F5E" />
          <rect x="34" y="14" width="16" height="16" rx="4" fill="#0EA5E9" />
          <rect x="14" y="34" width="16" height="16" rx="4" fill="#F59E0B" />
          <rect x="34" y="34" width="16" height="16" rx="4" fill="#10B981" />
          <polygon points="22,18 26,26 18,26" fill="#FFF" />
          <polygon points="42,18 46,22 42,26 38,22" fill="#FFF" />
          <circle cx="22" cy="42" r="4" fill="#FFF" />
          <rect x="38" y="38" width="8" height="8" fill="#FFF" />
        </g>
      )}
      {gameId === 'golf' && (
        <g>
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#22C55E" fillOpacity="0.16" />
          <ellipse cx="32" cy="46" rx="18" ry="6" fill="#15803D" />
          <line x1="36" y1="15" x2="36" y2="45" stroke="#F8FAFC" strokeWidth="2.8" strokeLinecap="round" />
          <polygon points="36,15 50,21 36,27" fill="#EF4444" />
          <circle cx="22" cy="43" r="4.5" fill="#F8FAFC" />
        </g>
      )}
      {gameId === 'soccer' && (
        <g>
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#84CC16" fillOpacity="0.16" />
          <circle cx="32" cy="32" r="15" fill="#F8FAFC" stroke="#0F172A" strokeWidth="2" />
          <polygon points="32,24 38,29 36,36 28,36 26,29" fill="#0F172A" />
          <path d="M32 17V24M38 29L46 26M36 36L41 44M28 36L23 44M26 29L18 26" stroke="#0F172A" strokeWidth="2" />
        </g>
      )}
      {gameId === 'basketball' && (
        <g>
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#F97316" fillOpacity="0.18" />
          <circle cx="32" cy="32" r="15" fill="#F97316" stroke="#431407" strokeWidth="2" />
          <path d="M17 32H47M32 17V47" stroke="#431407" strokeWidth="2" />
          <path d="M21 21C25 27 25 37 21 43M43 21C39 27 39 37 43 43" stroke="#431407" strokeWidth="2" fill="none" />
        </g>
      )}
      {gameId === 'pentathlon' && (
        <g>
          <rect x="6" y="6" width="52" height="52" rx="14" fill="#FBBF24" fillOpacity="0.2" />
          <path d="M21 16H43V27C43 33.5 38 38.5 32 38.5C26 38.5 21 33.5 21 27V16Z" fill="#FBBF24" />
          <path d="M21 19H15C15 25 18 28 21 28" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
          <path d="M43 19H49C49 25 46 28 43 28" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
          <rect x="29" y="38" width="6" height="7" fill="#F59E0B" />
          <rect x="22" y="45" width="20" height="5" rx="2" fill="#FDE68A" />
        </g>
      )}
    </svg>
  );
}
