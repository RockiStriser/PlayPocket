import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { AvatarId, GameId, RoomState, SensorEventPayload, SmashSport } from '../shared/types';
import { MobileGameControllers } from './MobileGameControllers';
import { MobileJoinScreen } from './MobileJoinScreen';
import { MobileLobbyView } from './MobileLobbyView';

interface SavedSession {
  roomCode: string;
  playerId: string;
  nickname: string;
  avatar: AvatarId;
  color: string;
}

const SESSION_KEY = 'pocketparty_session_v1';

export function MobileController() {
  const params = new URLSearchParams(window.location.search);
  const urlRoom = params.get('room') || '';

  const [room, setRoom] = useState<RoomState | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sensorActive, setSensorActive] = useState(false);
  const [fishingBiting, setFishingBiting] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  // Screen Wake Lock while controller is mounted
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const reqLock = async () => {
      try {
        if ('wakeLock' in navigator) {
          lock = await navigator.wakeLock.request('screen');
        }
      } catch {
        // Ignore on unsupported browsers
      }
    };
    reqLock();
    return () => {
      lock?.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    const socket = io({ transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      // Attempt graceful sessionStorage reconnect
      try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (raw) {
          const saved: SavedSession = JSON.parse(raw);
          if (!urlRoom || saved.roomCode === urlRoom.toUpperCase()) {
            socket.emit(
              'player:join',
              {
                roomCode: saved.roomCode,
                nickname: saved.nickname,
                avatar: saved.avatar,
                color: saved.color,
                reconnectPlayerId: saved.playerId,
              },
              (res: { ok: boolean; playerId?: string; state?: RoomState }) => {
                if (res.ok && res.playerId && res.state) {
                  setPlayerId(res.playerId);
                  setRoom(res.state);
                } else {
                  sessionStorage.removeItem(SESSION_KEY);
                }
              },
            );
          }
        }
      } catch {
        // Ignore corrupted sessionStorage
      }
    });

    socket.on('room:state', (nextState: RoomState) => {
      setRoom(nextState);
    });

    socket.on('player:haptic', (payload: { pattern: number | number[] }) => {
      navigator.vibrate?.(payload.pattern);
    });

    socket.on('player:fishing_bite', (payload: { biting: boolean }) => {
      setFishingBiting(payload.biting);
      if (payload.biting) navigator.vibrate?.([80, 40, 80, 40, 120]);
    });

    socket.on('room:closed', () => {
      sessionStorage.removeItem(SESSION_KEY);
      setRoom(null);
      setPlayerId(null);
      setErrorMsg('Layar TV ditutup. Pindai ulang QR Code untuk bermain lagi.');
    });

    return () => {
      socket.disconnect();
    };
  }, [urlRoom]);

  const handleJoin = (payload: {
    roomCode: string;
    nickname: string;
    avatar: AvatarId;
    color: string;
    sensorGranted: boolean;
  }) => {
    const socket = socketRef.current;
    if (!socket) return;
    setJoining(true);
    setErrorMsg(null);
    setSensorActive(payload.sensorGranted);

    socket.emit(
      'player:join',
      {
        roomCode: payload.roomCode,
        nickname: payload.nickname,
        avatar: payload.avatar,
        color: payload.color,
      },
      (res: { ok: boolean; playerId?: string; error?: string; state?: RoomState }) => {
        setJoining(false);
        if (!res.ok || !res.playerId || !res.state) {
          setErrorMsg(res.error || 'Gagal bergabung ke ruangan.');
          return;
        }
        setPlayerId(res.playerId);
        setRoom(res.state);
        try {
          const saved: SavedSession = {
            roomCode: res.state.roomCode,
            playerId: res.playerId,
            nickname: payload.nickname,
            avatar: payload.avatar,
            color: payload.color,
          };
          sessionStorage.setItem(SESSION_KEY, JSON.stringify(saved));
        } catch {
          // Ignore storage errors
        }
      },
    );
  };

  const handleEmitSensor = useCallback(
    (partial: Omit<SensorEventPayload, 'playerId' | 'roomCode' | 'timestamp'>) => {
      if (!socketRef.current || !room || !playerId) return;
      socketRef.current.emit('player:sensor', {
        ...partial,
        playerId,
        roomCode: room.roomCode,
        timestamp: Date.now(),
      });
    },
    [room, playerId],
  );

  const me = room?.players.find((p) => p.id === playerId) ?? null;

  if (!room || !me) {
    return (
      <MobileJoinScreen
        initialRoomCode={urlRoom}
        joining={joining}
        errorMsg={errorMsg}
        onJoin={handleJoin}
      />
    );
  }

  if (room.phase === 'LOBBY') {
    return (
      <MobileLobbyView
        room={room}
        me={me}
        onToggleReady={() => socketRef.current?.emit('player:ready')}
        onSelectGame={(
          gameId: GameId,
          opts?: { smashSport?: SmashSport; mapId?: string; pentathlonMode?: boolean },
        ) => socketRef.current?.emit('leader:select_game', { gameId, ...opts })}
        onStartGame={() => socketRef.current?.emit('leader:start_game', { skipTutorial: false })}
      />
    );
  }

  return (
    <MobileGameControllers
      room={room}
      me={me}
      sensorActive={sensorActive}
      fishingBiting={fishingBiting}
      onEmitSensor={handleEmitSensor}
      onSkipTutorial={() => socketRef.current?.emit('leader:skip_tutorial')}
      onPlayAgain={() => socketRef.current?.emit('leader:play_again')}
      onNextPentathlon={() => socketRef.current?.emit('leader:next_pentathlon')}
      onBackToLobby={() => socketRef.current?.emit('leader:back_to_lobby')}
    />
  );
}
