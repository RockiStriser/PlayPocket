import { CheckCircle2, Crown, MapPin, Play, Trophy } from 'lucide-react';
import { AvatarIcon } from '../components/AvatarIcon';
import {
  GAMES_CATALOG,
  GAME_MAPS,
  type GameId,
  type Player,
  type RoomState,
  type SmashSport,
} from '../shared/types';

interface MobileLobbyViewProps {
  room: RoomState;
  me: Player;
  onToggleReady: () => void;
  onSelectGame: (
    gameId: GameId,
    opts?: { smashSport?: SmashSport; mapId?: string; pentathlonMode?: boolean },
  ) => void;
  onStartGame: () => void;
}

export function MobileLobbyView({
  room,
  me,
  onToggleReady,
  onSelectGame,
  onStartGame,
}: MobileLobbyViewProps) {
  return (
    <div className="min-h-screen w-full bg-[#0B1020] text-[#F8FAFC] flex flex-col justify-between p-4 pb-6 max-w-lg mx-auto">
      {/* Compact Header */}
      <header className="flex items-center justify-between gap-3 py-2 border-b border-slate-800">
        <div className="flex items-center gap-3 min-w-0">
          <AvatarIcon avatar={me.avatar} color={me.color} size={42} className="shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display font-bold text-base text-white truncate">
                {me.nickname}
              </span>
              {me.isLeader && (
                <Crown className="w-4 h-4 text-amber-400 shrink-0" aria-label="Party Leader" />
              )}
            </div>
            <div className="text-[11px] text-slate-400 font-mono truncate whitespace-nowrap">
              Ruang {room.roomCode} · {me.isLeader ? 'Party Leader' : 'Pemain'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleReady}
          className={`min-h-[44px] px-4 rounded-xl font-semibold text-sm flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            me.ready
              ? 'bg-emerald-500 text-slate-950'
              : 'bg-slate-800 text-white border border-slate-700'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{me.ready ? 'Siap!' : 'Tandai Siap'}</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 py-4 space-y-4 overflow-y-auto">
        {me.isLeader ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">
                Remote TV · Pilih Game
              </h2>
              <button
                type="button"
                onClick={() =>
                  onSelectGame(room.selectedGame, { pentathlonMode: !room.pentathlonMode })
                }
                className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer ${
                  room.pentathlonMode
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>Pentathlon</span>
              </button>
            </div>

            <div className="space-y-2">
              {GAMES_CATALOG.map((g) => {
                const active = room.selectedGame === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onSelectGame(g.id, { pentathlonMode: false })}
                    className={`w-full text-left p-3.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      active
                        ? 'bg-slate-800 border-amber-400'
                        : 'bg-[#12192E] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-display font-bold text-base text-white">
                        {g.title}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {g.playersLabel} · {g.sensorLabel}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold shrink-0 ${
                        active ? 'text-amber-400' : 'text-slate-500'
                      }`}
                    >
                      {active ? 'Aktif' : 'Pilih'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Map Selector for Selected Game */}
            <div className="bg-[#12192E] border border-slate-800 rounded-2xl p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <MapPin className="w-3.5 h-3.5 text-amber-400" />
                <span>Pilih Peta / Arena:</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {(GAME_MAPS[room.selectedGame] ?? []).map((m) => {
                  const activeMap =
                    (room.selectedMaps?.[room.selectedGame] ?? GAME_MAPS[room.selectedGame][0]?.id) ===
                    m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-map-id={m.id}
                      onClick={() => onSelectGame(room.selectedGame, { mapId: m.id })}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        activeMap
                          ? 'bg-slate-800 border-amber-400 text-white'
                          : 'bg-slate-900/70 border-slate-800 text-slate-300'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0 font-bold">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: m.accentHex }}
                        />
                        <span className="truncate">{m.name}</span>
                      </span>
                      {activeMap && (
                        <span className="text-[11px] font-bold text-amber-400 shrink-0">
                          Aktif
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {room.selectedGame === 'smash' && (
              <div className="flex items-center justify-between bg-[#12192E] border border-slate-800 rounded-2xl p-3">
                <span className="text-xs font-semibold text-slate-300">Mode:</span>
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: 'tennis', label: 'Tennis' },
                      { id: 'badminton', label: 'Badminton' },
                      { id: 'pong', label: 'Pong' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      data-smash-sport={mode.id}
                      onClick={() => onSelectGame('smash', { smashSport: mode.id })}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
                        room.smashSport === mode.id
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-[#12192E] border border-slate-800 rounded-2xl p-6 text-center space-y-3 my-8">
            <p className="font-display text-xl font-bold text-white">
              Menunggu Party Leader Memulai
            </p>
            <p className="text-sm text-slate-400">
              Game terpilih saat ini:{' '}
              <span className="text-amber-400 font-semibold">
                {GAMES_CATALOG.find((g) => g.id === room.selectedGame)?.title}
              </span>
            </p>
            <p className="text-xs text-slate-500">
              Perhatikan layar TV dan tekan tombol "Tandai Siap" di kanan atas.
            </p>
          </div>
        )}
      </main>

      {/* Bottom Sticky Launch Action for Leader */}
      {me.isLeader && (
        <div className="pt-2">
          <button
            type="button"
            onClick={onStartGame}
            className="w-full min-h-[54px] rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display font-extrabold text-base flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Mulai Game di TV</span>
          </button>
        </div>
      )}
    </div>
  );
}
