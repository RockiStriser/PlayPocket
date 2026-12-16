import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { MapPin, Crown, ExternalLink, Trophy, Volume2, VolumeX, Wifi } from 'lucide-react';
import { AvatarIcon } from '../components/AvatarIcon';
import { GameArtwork } from '../components/GameArtwork';
import {
  GAMES_CATALOG,
  GAME_MAPS,
  type GameId,
  type RoomState,
  type SmashSport,
} from '../shared/types';

interface TvLobbyProps {
  room: RoomState;
  muted: boolean;
  onToggleMute: () => void;
  onSelectGame: (
    gameId: GameId,
    opts?: { smashSport?: SmashSport; mapId?: string; pentathlonMode?: boolean },
  ) => void;
  onStartGame: () => void;
}

export function TvLobby({
  room,
  muted,
  onToggleMute,
  onSelectGame,
  onStartGame,
}: TvLobbyProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const joinUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/play?room=${room.roomCode}`
      : `/play?room=${room.roomCode}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#0F172A',
        light: '#F8FAFC',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [joinUrl]);

  const selectedCatalog =
    GAMES_CATALOG.find((g) => g.id === room.selectedGame) ?? GAMES_CATALOG[0];
  const currentMaps = GAME_MAPS[room.selectedGame] ?? [];
  const activeMapId = room.selectedMaps?.[room.selectedGame] ?? currentMaps[0]?.id;
  const activeMap = currentMaps.find((m) => m.id === activeMapId) ?? currentMaps[0];

  return (
    <div className="min-h-screen w-full bg-[#0B1020] text-[#F8FAFC] flex flex-col justify-between p-6 lg:p-8 select-none overflow-x-hidden">
      {/* Compact Console Top Strip */}
      <div className="flex items-center justify-between gap-6">
        <div className="flex items-center gap-3.5">
          <svg width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <rect x="3" y="8" width="42" height="30" rx="7" fill="#1E293B" stroke="#F59E0B" strokeWidth="2.5" />
            <rect x="8" y="13" width="32" height="20" rx="3" fill="#0F172A" />
            <path d="M19 42H29" stroke="#94A3B8" strokeWidth="3" strokeLinecap="round" />
            <circle cx="20" cy="23" r="4" fill="#F43F5E" />
            <circle cx="28" cy="23" r="4" fill="#0EA5E9" />
          </svg>
          <div>
            <h1 className="font-display text-2xl lg:text-3xl font-extrabold tracking-tight leading-none">
              PocketParty TV
            </h1>
            <p className="text-xs lg:text-sm text-slate-400 mt-1">
              Konsol Ruang Keluarga · Kontroler Gerak Smartphone Tanpa Login
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-emerald-400">
            <Wifi className="w-4 h-4" />
            <span>Ruang Aktif</span>
          </span>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
            className="w-11 h-11 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            {muted ? <VolumeX className="w-5 h-5 text-slate-300" /> : <Volume2 className="w-5 h-5 text-amber-400" />}
          </button>
        </div>
      </div>

      {/* Main Console Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 my-6 flex-1 items-stretch">
        {/* Left Column: QR Code, Room Code & Family Roster */}
        <section
          aria-label="Akses Ruangan dan Pemain"
          className="lg:col-span-5 bg-[#12192E] border border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-5"
        >
          <div className="flex flex-col sm:flex-row lg:flex-row items-center gap-5">
            <div className="bg-[#F8FAFC] p-2.5 rounded-2xl shrink-0 shadow-lg">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Code untuk masuk ke ruang ${room.roomCode}`}
                  className="w-36 h-36 lg:w-40 lg:h-40 block rounded-lg"
                />
              ) : (
                <div className="w-36 h-36 lg:w-40 lg:h-40 bg-slate-200 rounded-lg animate-pulse" />
              )}
            </div>

            <div className="flex-1 text-center sm:text-left">
              <p className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
                Kode Ruangan TV
              </p>
              <div
                data-testid="room-code"
                className="font-mono text-5xl lg:text-6xl font-bold tracking-[0.18em] text-white tabular-nums mt-1"
              >
                {room.roomCode}
              </div>
              <p className="text-sm text-slate-300 mt-2 leading-snug">
                Pindai QR dengan kamera HP untuk langsung bergabung sebagai kontroler.
              </p>
              <a
                href={`/play?room=${room.roomCode}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 mt-2.5 underline underline-offset-4"
              >
                <span>Buka Kontroler di Tab Baru</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Player Roster */}
          <div className="border-t border-slate-800 pt-4 flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg font-bold text-slate-100">
                Pemain Terhubung
              </h2>
              <span className="font-mono text-sm text-slate-400 tabular-nums">
                {room.players.length}/8 Pemain
              </span>
            </div>

            {room.players.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-4 rounded-xl bg-slate-900/60 border border-dashed border-slate-800">
                <p className="text-base font-semibold text-slate-200">
                  Menunggu anggota keluarga bergabung...
                </p>
                <p className="text-sm text-slate-400 mt-1 max-w-xs">
                  Pemain pertama (P1) otomatis menjadi Party Leader yang bisa memilih game dari HP.
                </p>
              </div>
            ) : (
              <ul className="grid grid-cols-2 gap-2.5" data-testid="player-roster">
                {room.players.map((p, idx) => (
                  <li
                    key={p.id}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-900/80 border border-slate-800"
                  >
                    <AvatarIcon avatar={p.avatar} color={p.color} size={40} className="shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-sm text-white truncate">
                          {p.nickname}
                        </span>
                        {p.isLeader && (
                          <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="Party Leader" />
                        )}
                      </div>
                      <div className="text-xs text-slate-400 flex items-center gap-1.5">
                        <span>P{idx + 1}</span>
                        <span aria-hidden="true">·</span>
                        <span className={p.ready ? 'text-emerald-400 font-medium' : 'text-slate-400'}>
                          {!p.connected ? 'Terputus' : p.ready ? 'Siap' : 'Di Lobi'}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Right Column: Game Selection & Launch CTA */}
        <section
          aria-label="Katalog Permainan"
          className="lg:col-span-7 bg-[#12192E] border border-slate-800 rounded-2xl p-6 flex flex-col justify-between gap-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl lg:text-2xl font-bold text-white">
                Pilih Permainan Keluarga
              </h2>
              <p className="text-sm text-slate-400">
                Bisa dipilih langsung dari HP Party Leader atau layar TV.
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                onSelectGame(room.selectedGame, { pentathlonMode: !room.pentathlonMode })
              }
              aria-pressed={room.pentathlonMode}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                room.pentathlonMode
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-slate-500'
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>Turnamen Pentathlon (5 Game)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {GAMES_CATALOG.map((game) => {
              const isSelected = room.selectedGame === game.id;
              return (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => onSelectGame(game.id, { pentathlonMode: false })}
                  aria-pressed={isSelected}
                  className={`text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-2.5 focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer ${
                    isSelected
                      ? 'bg-slate-800/95 border-amber-400 shadow-lg'
                      : 'bg-slate-900/65 border-slate-800 hover:border-slate-700 hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <GameArtwork gameId={game.id} size={40} />
                    {isSelected && (
                      <span className="text-xs font-bold text-amber-400">Dipilih</span>
                    )}
                  </div>
                  <div>
                    <div className="font-display text-sm font-bold text-white leading-tight">
                      {game.title}
                    </div>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2 leading-snug">
                      {game.subtitle}
                    </p>
                  </div>
                  <div className="text-[11px] text-slate-300 pt-1.5 border-t border-slate-800/80">
                    {game.playersLabel} · {game.sensorLabel}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Map / Arena Selector for the Selected Game */}
          <div className="bg-slate-900/75 border border-slate-800 rounded-xl px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 uppercase tracking-wider">
                <MapPin className="w-3.5 h-3.5 text-amber-400" />
                <span>Peta & Arena · {selectedCatalog.title}</span>
              </div>
              {activeMap && (
                <span className="text-xs text-slate-400 truncate max-w-[420px]">
                  {activeMap.tagline}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {currentMaps.map((m) => {
                const isMapActive = activeMapId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-map-id={m.id}
                    aria-pressed={isMapActive}
                    onClick={() => onSelectGame(room.selectedGame, { mapId: m.id })}
                    className={`px-3 py-2 rounded-lg border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                      isMapActive
                        ? 'bg-slate-800 border-amber-400 text-white shadow'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: m.accentHex }}
                    />
                    <span className="text-xs font-bold truncate">{m.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Smash Sport Sub-selector when Smash Court is selected */}
          {room.selectedGame === 'smash' && (
            <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/70 border border-slate-800 rounded-xl px-4 py-3">
              <span className="text-sm font-medium text-slate-200">
                Mode Lapangan Smash Court:
              </span>
              <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-lg">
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
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      room.smashSport === mode.id
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Primary Launch Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-slate-800">
            <div className="text-sm text-slate-300 min-w-0 flex-1">
              <span className="font-semibold text-white">
                {room.pentathlonMode ? 'Mode Turnamen 5 Game' : selectedCatalog.title}
              </span>
              {activeMap && !room.pentathlonMode && (
                <>
                  <span className="mx-2 text-slate-600">·</span>
                  <span className="text-amber-300 font-medium">{activeMap.name}</span>
                </>
              )}
              <span className="mx-2 text-slate-600">·</span>
              <span>
                {room.players.length > 0
                  ? `${room.players.length} pemain siap di lobi`
                  : 'Siap Solo tanpa HP'}
              </span>
            </div>

            <button
              type="button"
              data-start="true"
              onClick={onStartGame}
              className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] text-slate-950 font-display font-extrabold text-base tracking-tight transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Mulai Main Sekarang
            </button>
          </div>
        </section>
      </div>

      {/* Subtle TV Keyboard Hint */}
      <div className="text-center text-xs text-slate-500">
        Navigasi TV: Panah Kiri/Kanan Pilih Game · Enter/Spasi Mulai · M Mute Suara
      </div>
    </div>
  );
}
