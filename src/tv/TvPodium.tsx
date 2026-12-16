import { useEffect, useRef } from 'react';
import { Award, Home, RotateCcw, Trophy } from 'lucide-react';
import { AvatarIcon } from '../components/AvatarIcon';
import { GAMES_CATALOG, type RoomState } from '../shared/types';

interface TvPodiumProps {
  room: RoomState;
  onPlayAgain: () => void;
  onNextPentathlon: () => void;
  onBackToLobby: () => void;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rot: number;
  vRot: number;
}

export function TvPodium({
  room,
  onPlayAgain,
  onNextPentathlon,
  onBackToLobby,
}: TvPodiumProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const game = GAMES_CATALOG.find((g) => g.id === room.selectedGame) ?? GAMES_CATALOG[0];

  const sortedPlayers = [...room.players].sort((a, b) =>
    room.pentathlonMode ? b.tournamentScore - a.tournamentScore : b.score - a.score,
  );

  const isPentathlonOngoing =
    room.pentathlonMode && room.pentathlonIndex + 1 < room.pentathlonQueue.length;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = ['#F43F5E', '#0EA5E9', '#F59E0B', '#10B981', '#8B5CF6', '#FDE047'];
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const pool: ConfettiPiece[] = Array.from({ length: 85 }, (_, i) => ({
      x: Math.random() * canvas.width,
      y: -Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 90,
      vy: 90 + Math.random() * 140,
      w: 8 + (i % 6),
      h: 5 + (i % 4),
      color: palette[i % palette.length],
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 6,
    }));

    let rafId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;
        if (p.y > canvas.height + 20) {
          p.y = -15;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="relative min-h-screen w-full bg-[#0B1020] text-[#F8FAFC] flex flex-col justify-between p-8 overflow-hidden">
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 w-full h-full z-0"
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-6xl w-full mx-auto flex-1 flex flex-col justify-center gap-8">
        <div className="text-center">
          <p className="text-sm font-semibold text-amber-400">
            {room.pentathlonMode
              ? `Klasemen Turnamen Pentathlon · Ronde ${room.pentathlonIndex + 1}/5`
              : `Hasil Akhir · ${game.title}`}
          </p>
          <h1 className="font-display text-4xl lg:text-5xl font-extrabold text-white mt-1">
            Podium Juara Keluarga
          </h1>
        </div>

        {/* Standings List */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-[#12192E]/95 border border-slate-800 rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-xl font-bold text-slate-100 mb-4 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" />
              <span>Papan Skor</span>
            </h2>
            {sortedPlayers.length === 0 ? (
              <p className="text-slate-400 text-sm py-6 text-center">
                Sesi latihan selesai! Sambungkan HP untuk mencatat skor keluarga.
              </p>
            ) : (
              <ol className="space-y-2.5">
                {sortedPlayers.map((p, idx) => (
                  <li
                    key={p.id}
                    className={`flex items-center justify-between gap-4 p-3.5 rounded-xl border ${
                      idx === 0
                        ? 'bg-amber-400/12 border-amber-400/40'
                        : 'bg-slate-900/75 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg font-mono font-bold text-sm flex items-center justify-center shrink-0 ${
                          idx === 0
                            ? 'bg-amber-400 text-slate-950'
                            : idx === 1
                            ? 'bg-slate-300 text-slate-950'
                            : idx === 2
                            ? 'bg-amber-700 text-white'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <AvatarIcon avatar={p.avatar} color={p.color} size={42} />
                      <div className="min-w-0">
                        <div className="font-bold text-base text-white truncate">
                          {p.nickname}
                        </div>
                        {room.pentathlonMode && (
                          <div className="text-xs text-slate-400 tabular-nums">
                            Ronde ini: +{p.score} poin
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-2xl font-bold text-white tabular-nums">
                        {room.pentathlonMode ? p.tournamentScore : p.score}
                      </div>
                      <div className="text-xs text-slate-400">poin</div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Family Fun Awards */}
          <div className="lg:col-span-5 bg-[#12192E]/95 border border-slate-800 rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-xl font-bold text-slate-100 mb-4 flex items-center gap-2">
              <Award className="w-5 h-5 text-sky-400" />
              <span>Gelar Spesial</span>
            </h2>
            {room.podiumAwards.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">
                Bermain bersama untuk membuka gelar spesial keluarga!
              </p>
            ) : (
              <div className="space-y-3">
                {room.podiumAwards.map((award, i) => (
                  <div
                    key={`${award.playerId}-${i}`}
                    className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-display text-base font-bold text-amber-300">
                        {award.title}
                      </div>
                      <div className="text-sm font-semibold text-white mt-0.5">
                        {award.nickname}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">{award.reason}</div>
                    </div>
                    <span
                      className="w-3 h-10 rounded-full shrink-0"
                      style={{ backgroundColor: award.color }}
                      aria-hidden="true"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-4">
          {isPentathlonOngoing ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextPentathlon}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base transition-colors cursor-pointer"
            >
              <Trophy className="w-5 h-5" />
              <span>Lanjut Game Berikutnya</span>
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-base transition-colors cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              <span>Main Lagi</span>
            </button>
          )}

          <button
            type="button"
            onClick={onBackToLobby}
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold text-base transition-colors cursor-pointer"
          >
            <Home className="w-5 h-5" />
            <span>Kembali ke Lobi</span>
          </button>
        </div>
      </div>
    </div>
  );
}
