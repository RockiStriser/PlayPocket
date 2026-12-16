import http from 'http';
import path from 'path';
import express from 'express';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { RoomManager } from './src/server/roomManager.ts';
import type { AvatarId, GameId, SensorEventPayload, SmashSport } from './src/shared/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: '*' },
    pingInterval: 10000,
    pingTimeout: 10000,
    destroyUpgrade: false,
  });

  const roomManager = new RoomManager();

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const room = roomManager.getRoom(req.params.code);
    if (!room) {
      res.status(404).json({ exists: false });
      return;
    }
    res.json({
      exists: true,
      roomCode: room.state.roomCode,
      phase: room.state.phase,
      playerCount: room.state.players.length,
    });
  });

  function broadcastRoomState(roomCode: string) {
    const room = roomManager.getRoom(roomCode);
    if (!room) return;
    io.to(`room:${room.state.roomCode}`).emit('room:state', room.state);
  }

  function scheduleQuizTick(roomCode: string) {
    const room = roomManager.getRoom(roomCode);
    if (!room || room.state.phase !== 'IN_GAME' || room.state.selectedGame !== 'quiz') return;
    if (room.quizTimer) clearTimeout(room.quizTimer);

    room.quizTimer = setTimeout(() => {
      advanceQuizReveal(roomCode);
    }, 15200);
  }

  function advanceQuizReveal(roomCode: string) {
    const room = roomManager.revealQuizAnswer(roomCode);
    if (!room || !room.state.quizState) return;
    if (room.quizTimer) {
      clearTimeout(room.quizTimer);
      room.quizTimer = null;
    }
    broadcastRoomState(roomCode);

    const currentIdx = room.state.quizState.questionIndex;
    const total = room.state.quizState.totalQuestions;

    if (room.quizNextTimer) clearTimeout(room.quizNextTimer);
    room.quizNextTimer = setTimeout(() => {
      const r = roomManager.getRoom(roomCode);
      if (!r || r.state.phase !== 'IN_GAME') return;
      if (currentIdx + 1 < total) {
        roomManager.startQuizQuestion(r, currentIdx + 1);
        broadcastRoomState(roomCode);
        scheduleQuizTick(roomCode);
      } else {
        roomManager.finishGame(roomCode);
        broadcastRoomState(roomCode);
      }
    }, 3200);
  }

  function startTutorialFlow(roomCode: string, skipTutorial = false) {
    const room = roomManager.startTutorial(roomCode, skipTutorial);
    if (!room) return;
    broadcastRoomState(roomCode);

    if (skipTutorial) {
      if (room.state.selectedGame === 'quiz') {
        scheduleQuizTick(roomCode);
      }
      return;
    }

    room.tutorialTimer = setTimeout(() => {
      const entered = roomManager.enterInGame(roomCode);
      if (entered) {
        broadcastRoomState(roomCode);
        if (entered.state.selectedGame === 'quiz') {
          scheduleQuizTick(roomCode);
        }
      }
    }, 5000);
  }

  io.on('connection', (socket) => {
    socket.on('tv:create_room', (payload?: { roomCode?: string }) => {
      const room = roomManager.createRoom(socket.id, payload?.roomCode);
      socket.data.role = 'tv';
      socket.data.roomCode = room.state.roomCode;
      socket.join(`room:${room.state.roomCode}`);
      socket.emit('room:state', room.state);
    });

    socket.on(
      'player:join',
      (
        payload: {
          roomCode: string;
          nickname: string;
          avatar: AvatarId;
          color?: string;
          reconnectPlayerId?: string;
        },
        ack?: (res: { ok: boolean; playerId?: string; error?: string; state?: unknown }) => void,
      ) => {
        const result = roomManager.joinPlayer({
          roomCode: payload.roomCode,
          socketId: socket.id,
          nickname: payload.nickname,
          avatar: payload.avatar,
          color: payload.color,
          reconnectPlayerId: payload.reconnectPlayerId,
        });

        if (!result.ok) {
          ack?.({ ok: false, error: result.error });
          return;
        }

        socket.data.role = 'player';
        socket.data.roomCode = result.room.state.roomCode;
        socket.data.playerId = result.player.id;
        socket.join(`room:${result.room.state.roomCode}`);

        ack?.({
          ok: true,
          playerId: result.player.id,
          state: result.room.state,
        });
        broadcastRoomState(result.room.state.roomCode);
      },
    );

    socket.on('player:ready', () => {
      const roomCode = socket.data.roomCode as string | undefined;
      const playerId = socket.data.playerId as string | undefined;
      if (!roomCode || !playerId) return;
      const room = roomManager.toggleReady(roomCode, playerId);
      if (room) broadcastRoomState(roomCode);
    });

    socket.on(
      'leader:select_game',
      (payload: {
        gameId: GameId;
        smashSport?: SmashSport;
        mapId?: string;
        pentathlonMode?: boolean;
      }) => {
        const roomCode = socket.data.roomCode as string | undefined;
        if (!roomCode) return;
        const room = roomManager.getRoom(roomCode);
        if (!room) return;
        // Allow TV host or Party Leader
        if (socket.data.role === 'player') {
          const p = room.state.players.find((pl) => pl.id === socket.data.playerId);
          if (!p?.isLeader) return;
        }
        roomManager.selectGame(roomCode, payload.gameId, {
          smashSport: payload.smashSport,
          mapId: payload.mapId,
          pentathlonMode: payload.pentathlonMode,
        });
        broadcastRoomState(roomCode);
      },
    );

    socket.on('leader:start_game', (payload?: { skipTutorial?: boolean }) => {
      const roomCode = socket.data.roomCode as string | undefined;
      if (!roomCode) return;
      const room = roomManager.getRoom(roomCode);
      if (!room) return;
      if (socket.data.role === 'player') {
        const p = room.state.players.find((pl) => pl.id === socket.data.playerId);
        if (!p?.isLeader) return;
      }
      startTutorialFlow(roomCode, Boolean(payload?.skipTutorial));
    });

    socket.on('leader:skip_tutorial', () => {
      const roomCode = socket.data.roomCode as string | undefined;
      if (!roomCode) return;
      const room = roomManager.getRoom(roomCode);
      if (!room || room.state.phase !== 'TUTORIAL_OVERLAY') return;
      if (socket.data.role === 'player') {
        const p = room.state.players.find((pl) => pl.id === socket.data.playerId);
        if (!p?.isLeader) return;
      }
      const entered = roomManager.enterInGame(roomCode);
      if (entered) {
        broadcastRoomState(roomCode);
        if (entered.state.selectedGame === 'quiz') {
          scheduleQuizTick(roomCode);
        }
      }
    });

    socket.on('player:sensor', (payload: SensorEventPayload) => {
      const roomCode = socket.data.roomCode as string | undefined;
      const playerId = socket.data.playerId as string | undefined;
      if (!roomCode || !playerId) return;
      if (payload.roomCode !== roomCode || payload.playerId !== playerId) return;

      const room = roomManager.getRoom(roomCode);
      if (!room) return;
      room.lastActivityAt = Date.now();

      if (payload.type === 'quiz_answer' && typeof payload.optionIndex === 'number') {
        const res = roomManager.submitQuizAnswer(roomCode, playerId, payload.optionIndex);
        if (res) {
          broadcastRoomState(roomCode);
          if (res.allAnswered) {
            advanceQuizReveal(roomCode);
          }
        }
        return;
      }

      // Forward sensor input strictly to the room's TV host
      if (room.tvSocketId) {
        io.to(room.tvSocketId).emit('tv:sensor_input', payload);
      }
    });

    socket.on(
      'tv:game_sync',
      (payload: { activeTurnPlayerId?: string | null; scores?: Record<string, number> }) => {
        const roomCode = socket.data.roomCode as string | undefined;
        if (!roomCode || socket.data.role !== 'tv') return;
        const room = roomManager.getRoom(roomCode);
        if (!room) return;
        if (payload.activeTurnPlayerId !== undefined) {
          room.state.activeTurnPlayerId = payload.activeTurnPlayerId;
        }
        if (payload.scores) {
          room.state.players.forEach((p) => {
            if (typeof payload.scores?.[p.id] === 'number') {
              p.score = Math.round(payload.scores[p.id]);
            }
          });
        }
        broadcastRoomState(roomCode);
      },
    );

    socket.on(
      'tv:game_finish',
      (payload: { finalScores?: Record<string, { score: number; stats?: Record<string, number> }> }) => {
        const roomCode = socket.data.roomCode as string | undefined;
        if (!roomCode || socket.data.role !== 'tv') return;
        const finished = roomManager.finishGame(roomCode, payload?.finalScores);
        if (finished) broadcastRoomState(roomCode);
      },
    );

    socket.on('tv:haptic', (payload: { playerId?: string; pattern: number | number[] }) => {
      const roomCode = socket.data.roomCode as string | undefined;
      if (!roomCode || socket.data.role !== 'tv') return;
      const room = roomManager.getRoom(roomCode);
      if (!room) return;
      if (payload.playerId) {
        const targetSocket = room.playerSockets.get(payload.playerId);
        if (targetSocket) {
          io.to(targetSocket).emit('player:haptic', { pattern: payload.pattern });
        }
      } else {
        io.to(`room:${room.state.roomCode}`).emit('player:haptic', { pattern: payload.pattern });
      }
    });

    socket.on('tv:fishing_bite', (payload: { playerId: string; biting: boolean }) => {
      const roomCode = socket.data.roomCode as string | undefined;
      if (!roomCode || socket.data.role !== 'tv') return;
      const room = roomManager.getRoom(roomCode);
      if (!room) return;
      const targetSocket = room.playerSockets.get(payload.playerId);
      if (targetSocket) {
        io.to(targetSocket).emit('player:fishing_bite', { biting: payload.biting });
      }
    });

    socket.on('leader:play_again', () => {
      const roomCode = socket.data.roomCode as string | undefined;
      if (!roomCode) return;
      startTutorialFlow(roomCode, true);
    });

    socket.on('leader:next_pentathlon', () => {
      const roomCode = socket.data.roomCode as string | undefined;
      if (!roomCode) return;
      const room = roomManager.nextPentathlonGame(roomCode);
      if (room) {
        broadcastRoomState(roomCode);
        if (room.state.phase === 'TUTORIAL_OVERLAY') {
          room.tutorialTimer = setTimeout(() => {
            const entered = roomManager.enterInGame(roomCode);
            if (entered) {
              broadcastRoomState(roomCode);
              if (entered.state.selectedGame === 'quiz') {
                scheduleQuizTick(roomCode);
              }
            }
          }, 5000);
        }
      }
    });

    socket.on('leader:back_to_lobby', () => {
      const roomCode = socket.data.roomCode as string | undefined;
      if (!roomCode) return;
      const room = roomManager.backToLobby(roomCode);
      if (room) broadcastRoomState(roomCode);
    });

    socket.on('disconnect', () => {
      const roomCode = socket.data.roomCode as string | undefined;
      if (!roomCode) return;
      const room = roomManager.getRoom(roomCode);
      if (!room) return;

      if (socket.data.role === 'tv' && room.tvSocketId === socket.id) {
        room.tvSocketId = null;
        // Grace period 30s before removing room if TV refreshes
        room.tvDisconnectTimer = setTimeout(() => {
          const current = roomManager.getRoom(roomCode);
          if (current && !current.tvSocketId) {
            io.to(`room:${roomCode}`).emit('room:closed');
            roomManager.deleteRoom(roomCode);
          }
        }, 30000);
      } else if (socket.data.role === 'player' && socket.data.playerId) {
        roomManager.disconnectPlayer(roomCode, socket.data.playerId as string);
        broadcastRoomState(roomCode);
      }
    });
  });

  // Auto-clean rooms idle for 15 minutes
  setInterval(() => {
    roomManager.cleanupInactiveRooms(15 * 60 * 1000);
  }, 60 * 1000);

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr:
          process.env.DISABLE_HMR === 'true'
            ? false
            : { server: httpServer, path: '/vite-hmr' },
        ws: { server: httpServer, path: '/vite-hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PocketParty TV server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
