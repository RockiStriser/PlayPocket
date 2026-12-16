import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { GAMES_CATALOG, type GameId, type RoomState, type SensorEventPayload, type SmashSport } from '../shared/types';
import { soundEngine } from '../utils/sound';
import { TvGameStage } from './TvGameStage';
import { TvLobby } from './TvLobby';
import { TvPodium } from './TvPodium';
import { TvTutorialOverlay } from './TvTutorialOverlay';

export function TvConsole() {
  const [room, setRoom] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(false);
  const [latestSensorEvent, setLatestSensorEvent] = useState<SensorEventPayload | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const prevPlayerCount = useRef(0);
  const autostartDone = useRef(false);

  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    const params = new URLSearchParams(window.location.search);
    const requestedRoom = params.get('room') || undefined;
    const autostart = params.get('autostart') === '1';

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('tv:create_room', { roomCode: requestedRoom });
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:state', (nextState: RoomState) => {
      if (nextState.players.length > prevPlayerCount.current) {
        soundEngine.playJoin();
      }
      prevPlayerCount.current = nextState.players.length;
      setRoom(nextState);

      if (autostart && !autostartDone.current && nextState.phase === 'LOBBY') {
        autostartDone.current = true;
        socket.emit('leader:start_game', { skipTutorial: true });
      }
    });

    socket.on('tv:sensor_input', (payload: SensorEventPayload) => {
      setLatestSensorEvent(payload);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Mirror game state onto document.body.dataset.state
  useEffect(() => {
    if (!room) {
      document.body.dataset.state = 'loading';
    } else if (room.phase === 'LOBBY') {
      document.body.dataset.state = 'title';
    } else if (room.phase === 'PODIUM') {
      document.body.dataset.state = 'gameover';
      soundEngine.playFanfare();
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [room?.phase]);

  // Global TV Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'm' || e.key === 'M') {
        setMuted((prev) => {
          soundEngine.muted = !prev;
          return !prev;
        });
        return;
      }

      if (!room) return;

      if (room.phase === 'LOBBY') {
        const idx = GAMES_CATALOG.findIndex((g) => g.id === room.selectedGame);
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          const next = GAMES_CATALOG[(idx + 1) % GAMES_CATALOG.length];
          socketRef.current?.emit('leader:select_game', { gameId: next.id });
          soundEngine.playClick();
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          const prev = GAMES_CATALOG[(idx - 1 + GAMES_CATALOG.length) % GAMES_CATALOG.length];
          socketRef.current?.emit('leader:select_game', { gameId: prev.id });
          soundEngine.playClick();
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          soundEngine.playStart();
          socketRef.current?.emit('leader:start_game', { skipTutorial: false });
        }
      } else if (room.phase === 'TUTORIAL_OVERLAY' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        socketRef.current?.emit('leader:skip_tutorial');
      } else if (e.key === 'Escape') {
        socketRef.current?.emit('leader:back_to_lobby');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [room]);

  const handleToggleMute = () => {
    setMuted((prev) => {
      soundEngine.muted = !prev;
      return !prev;
    });
  };

  if (!room) {
    return (
      <div className="min-h-screen w-full bg-[#0B1020] text-[#F8FAFC] flex flex-col items-center justify-center p-8 text-center">
        <div className="w-12 h-12 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mb-4" />
        <h1 className="font-display text-2xl font-bold">Menghubungkan ke server PocketParty TV...</h1>
        <p className="text-sm text-slate-400 mt-2">
          {connected ? 'Menyiapkan ruangan permainan...' : 'Membangunkan layanan real-time...'}
        </p>
      </div>
    );
  }

  if (room.phase === 'LOBBY') {
    return (
      <TvLobby
        room={room}
        muted={muted}
        onToggleMute={handleToggleMute}
        onSelectGame={(
          gameId: GameId,
          opts?: { smashSport?: SmashSport; mapId?: string; pentathlonMode?: boolean },
        ) => {
          soundEngine.playClick();
          socketRef.current?.emit('leader:select_game', { gameId, ...opts });
        }}
        onStartGame={() => {
          soundEngine.playStart();
          socketRef.current?.emit('leader:start_game', { skipTutorial: false });
        }}
      />
    );
  }

  if (room.phase === 'TUTORIAL_OVERLAY') {
    return (
      <TvTutorialOverlay
        room={room}
        onSkip={() => {
          soundEngine.playStart();
          socketRef.current?.emit('leader:skip_tutorial');
        }}
      />
    );
  }

  if (room.phase === 'PODIUM') {
    return (
      <TvPodium
        room={room}
        onPlayAgain={() => {
          soundEngine.playStart();
          socketRef.current?.emit('leader:play_again');
        }}
        onNextPentathlon={() => {
          soundEngine.playStart();
          socketRef.current?.emit('leader:next_pentathlon');
        }}
        onBackToLobby={() => {
          soundEngine.playClick();
          socketRef.current?.emit('leader:back_to_lobby');
        }}
      />
    );
  }

  return (
    <TvGameStage
      room={room}
      muted={muted}
      latestSensorEvent={latestSensorEvent}
      onToggleMute={handleToggleMute}
      onBackToLobby={() => socketRef.current?.emit('leader:back_to_lobby')}
      onSyncTurn={(activeTurnPlayerId, scores) =>
        socketRef.current?.emit('tv:game_sync', { activeTurnPlayerId, scores })
      }
      onFinishGame={(finalScores) =>
        socketRef.current?.emit('tv:game_finish', { finalScores })
      }
      onTriggerHaptic={(playerId, pattern) =>
        socketRef.current?.emit('tv:haptic', { playerId, pattern })
      }
      onFishingBite={(playerId, biting) =>
        socketRef.current?.emit('tv:fishing_bite', { playerId, biting })
      }
    />
  );
}
