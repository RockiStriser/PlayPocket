import { useEffect, useState } from 'react';
import { ShieldAlert, Smartphone } from 'lucide-react';
import { GameArtwork } from '../components/GameArtwork';
import { GAMES_CATALOG, GAME_MAPS, type RoomState } from '../shared/types';

interface TvTutorialOverlayProps {
  room: RoomState;
  onSkip: () => void;
}

export function TvTutorialOverlay({ room, onSkip }: TvTutorialOverlayProps) {
  const game = GAMES_CATALOG.find((g) => g.id === room.selectedGame) ?? GAMES_CATALOG[0];
  const mapList = GAME_MAPS[room.selectedGame] ?? [];
  const activeMap =
    mapList.find((m) => m.id === room.selectedMaps?.[room.selectedGame]) ?? mapList[0];
  const smashLabel =
    room.smashSport === 'tennis'
      ? 'Tennis'
      : room.smashSport === 'badminton'
      ? 'Badminton'
      : 'Pong';
  const [secondsLeft, setSecondsLeft] = useState(5);

  useEffect(() => {
    const interval = setInterval(() => {
      if (room.tutorialEndsAt) {
        const rem = Math.max(0, Math.ceil((room.tutorialEndsAt - Date.now()) / 1000));
        setSecondsLeft(rem);
      }
    }, 200);
    return () => clearInterval(interval);
  }, [room.tutorialEndsAt]);

  return (
    <div className="min-h-screen w-full bg-[#0B1020] text-[#F8FAFC] flex items-center justify-center p-8">
      <div className="max-w-4xl w-full bg-[#12192E] border border-slate-800 rounded-3xl p-8 lg:p-10 shadow-2xl">
        <div className="flex items-center justify-between gap-6 border-b border-slate-800 pb-6">
          <div className="flex items-center gap-4">
            <GameArtwork gameId={game.id} size={64} />
            <div>
              <p className="text-sm font-semibold text-amber-400">
                {room.pentathlonMode
                  ? `Turnamen Pentathlon · Ronde ${room.pentathlonIndex + 1}/5`
                  : `Persiapan Permainan${activeMap ? ` · Peta: ${activeMap.name}` : ''}`}
              </p>
              <h1 className="font-display text-3xl lg:text-4xl font-extrabold text-white mt-0.5">
                {game.title}
                {game.id === 'smash' ? ` (${smashLabel})` : ''}
              </h1>
            </div>
          </div>

          <div className="text-right">
            <div className="text-xs text-slate-400 uppercase tracking-wider">Mulai dalam</div>
            <div className="font-mono text-5xl font-bold text-amber-400 tabular-nums">
              {secondsLeft}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center my-8">
          {/* Phone Hold Illustration */}
          <div className="md:col-span-5 flex flex-col items-center justify-center bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
            <div className="relative w-36 h-44 flex items-center justify-center">
              <div
                className="w-28 h-40 rounded-2xl border-4 border-sky-400 bg-slate-800 px-2 flex flex-col items-center justify-center shadow-lg text-center"
                style={{
                  transform:
                    game.id === 'racing'
                      ? 'rotate(-90deg)'
                      : game.id === 'bowling' ||
                        game.id === 'smash' ||
                        game.id === 'fishing' ||
                        game.id === 'golf' ||
                        game.id === 'soccer' ||
                        game.id === 'basketball'
                      ? 'rotate(-14deg)'
                      : 'none',
                }}
              >
                <Smartphone className="w-8 h-8 text-sky-400 mb-1.5" />
                <span className="text-[11px] font-bold text-slate-200 leading-tight">
                  {game.sensorLabel}
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-3 text-center">
              Mode sentuh di layar HP juga tersedia kapan saja
            </p>
          </div>

          {/* 3-Step Guide */}
          <div className="md:col-span-7 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-100">
              Cara Bermain:
            </h2>
            <ol className="space-y-3">
              {game.tutorialSteps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-3.5">
                  <span className="w-7 h-7 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-300 font-mono font-bold text-sm flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="text-base text-slate-200 leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>

            {game.safetyWarning && (
              <div className="mt-4 flex items-center gap-3 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">
                <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
                <span>
                  Pegang HP dengan erat atau gunakan tali casing sebelum mengayun!
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-4 pt-4 border-t border-slate-800">
          <button
            type="button"
            data-start="true"
            onClick={onSkip}
            className="px-7 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-base transition-colors cursor-pointer"
          >
            Mulai Sekarang
          </button>
        </div>
      </div>
    </div>
  );
}
