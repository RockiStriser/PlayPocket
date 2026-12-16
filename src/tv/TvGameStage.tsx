import { Home, Volume2, VolumeX, Flag } from 'lucide-react';
import type { RoomState, SensorEventPayload } from '../shared/types';
import { BowlingGame } from './games/BowlingGame';
import { FamilyQuizGame } from './games/FamilyQuizGame';
import { LakeFishingGame } from './games/LakeFishingGame';
import { PocketGpGame } from './games/PocketGpGame';
import { SmashCourtGame } from './games/SmashCourtGame';
import { GolfGame } from './games/GolfGame';
import { SoccerGame } from './games/SoccerGame';
import { BasketballGame } from './games/BasketballGame';

interface TvGameStageProps {
  room: RoomState;
  muted: boolean;
  latestSensorEvent: SensorEventPayload | null;
  onToggleMute: () => void;
  onBackToLobby: () => void;
  onSyncTurn: (activePlayerId: string | null, scores: Record<string, number>) => void;
  onFinishGame: (finalScores?: Record<string, { score: number; stats?: Record<string, number> }>) => void;
  onTriggerHaptic: (playerId: string, pattern: number | number[]) => void;
  onFishingBite: (playerId: string, biting: boolean) => void;
}

export function TvGameStage({
  room,
  muted,
  latestSensorEvent,
  onToggleMute,
  onBackToLobby,
  onSyncTurn,
  onFinishGame,
  onTriggerHaptic,
  onFishingBite,
}: TvGameStageProps) {
  const currentMapId = room.selectedMaps?.[room.selectedGame];

  return (
    <div className="relative w-screen h-screen bg-[#0B1020] overflow-hidden select-none">
      {/* Compact Top-Right Utility Controls (never backdrop-blur over canvas) */}
      <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onFinishGame()}
          title="Akhiri & Lihat Podium"
          aria-label="Akhiri & Lihat Podium"
          className="h-10 px-3 rounded-xl bg-[#12192E]/95 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <Flag className="w-4 h-4 text-amber-400" />
          <span className="hidden sm:inline">Selesai</span>
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
          className="w-10 h-10 rounded-xl bg-[#12192E]/95 hover:bg-slate-800 border border-slate-700 flex items-center justify-center cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4 text-slate-300" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
        </button>
        <button
          type="button"
          onClick={onBackToLobby}
          aria-label="Kembali ke Lobi"
          className="w-10 h-10 rounded-xl bg-[#12192E]/95 hover:bg-slate-800 border border-slate-700 flex items-center justify-center cursor-pointer"
        >
          <Home className="w-4 h-4 text-slate-200" />
        </button>
      </div>

      {room.selectedGame === 'bowling' && (
        <BowlingGame
          players={room.players}
          mapId={currentMapId}
          latestSensorEvent={latestSensorEvent}
          onSyncTurn={onSyncTurn}
          onFinishGame={onFinishGame}
          onTriggerHaptic={onTriggerHaptic}
        />
      )}

      {room.selectedGame === 'smash' && (
        <SmashCourtGame
          players={room.players}
          sport={room.smashSport}
          mapId={currentMapId}
          latestSensorEvent={latestSensorEvent}
          onFinishGame={onFinishGame}
          onTriggerHaptic={onTriggerHaptic}
        />
      )}

      {room.selectedGame === 'racing' && (
        <PocketGpGame
          players={room.players}
          mapId={currentMapId}
          latestSensorEvent={latestSensorEvent}
          onFinishGame={onFinishGame}
          onTriggerHaptic={onTriggerHaptic}
        />
      )}

      {room.selectedGame === 'fishing' && (
        <LakeFishingGame
          players={room.players}
          mapId={currentMapId}
          latestSensorEvent={latestSensorEvent}
          onFinishGame={onFinishGame}
          onTriggerHaptic={onTriggerHaptic}
          onFishingBite={onFishingBite}
        />
      )}

      {room.selectedGame === 'quiz' && <FamilyQuizGame room={room} mapId={currentMapId} />}

      {room.selectedGame === 'golf' && (
        <GolfGame
          players={room.players}
          mapId={currentMapId}
          latestSensorEvent={latestSensorEvent}
          onSyncTurn={onSyncTurn}
          onFinishGame={onFinishGame}
          onTriggerHaptic={onTriggerHaptic}
        />
      )}

      {room.selectedGame === 'soccer' && (
        <SoccerGame
          players={room.players}
          mapId={currentMapId}
          latestSensorEvent={latestSensorEvent}
          onSyncTurn={onSyncTurn}
          onFinishGame={onFinishGame}
          onTriggerHaptic={onTriggerHaptic}
        />
      )}

      {room.selectedGame === 'basketball' && (
        <BasketballGame
          players={room.players}
          mapId={currentMapId}
          latestSensorEvent={latestSensorEvent}
          onFinishGame={onFinishGame}
          onTriggerHaptic={onTriggerHaptic}
        />
      )}
    </div>
  );
}
