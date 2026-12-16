import {
  computePodiumAwards,
  computeQuizScore,
  generateRoomCode,
  getDefaultSelectedMaps,
  normalizeRoomCode,
  resolveMapId,
  sanitizeNickname,
} from '../shared/gameLogic.ts';
import { pickQuizQuestions } from '../shared/quizBank.ts';
import {
  PLAYER_COLORS,
  type AvatarId,
  type GameId,
  type Player,
  type QuizQuestion,
  type RoomState,
  type SmashSport,
} from '../shared/types.ts';

export interface InternalRoom {
  state: RoomState;
  tvSocketId: string | null;
  playerSockets: Map<string, string>; // playerId -> socketId
  lastActivityAt: number;
  quizQuestions: QuizQuestion[];
  tutorialTimer: ReturnType<typeof setTimeout> | null;
  quizTimer: ReturnType<typeof setTimeout> | null;
  quizNextTimer: ReturnType<typeof setTimeout> | null;
  tvDisconnectTimer: ReturnType<typeof setTimeout> | null;
}

const ALL_GAMES: GameId[] = ['bowling', 'smash', 'racing', 'fishing', 'quiz'];

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();

  createRoom(tvSocketId: string, requestedCode?: string): InternalRoom {
    const normalized = requestedCode ? normalizeRoomCode(requestedCode) : '';
    if (normalized.length === 4 && this.rooms.has(normalized)) {
      const existing = this.rooms.get(normalized)!;
      if (existing.tvDisconnectTimer) {
        clearTimeout(existing.tvDisconnectTimer);
        existing.tvDisconnectTimer = null;
      }
      existing.tvSocketId = tvSocketId;
      existing.lastActivityAt = Date.now();
      return existing;
    }

    let code = normalized.length === 4 ? normalized : generateRoomCode();
    let guard = 0;
    while (this.rooms.has(code) && guard < 50) {
      code = generateRoomCode();
      guard++;
    }

    const room: InternalRoom = {
      state: {
        roomCode: code,
        phase: 'LOBBY',
        selectedGame: 'bowling',
        selectedMaps: getDefaultSelectedMaps(),
        smashSport: 'tennis',
        pentathlonMode: false,
        pentathlonQueue: [...ALL_GAMES],
        pentathlonIndex: 0,
        players: [],
        activeTurnPlayerId: null,
        tutorialEndsAt: null,
        quizState: null,
        podiumAwards: [],
        roundSeed: Math.floor(Math.random() * 1000000) + 1,
      },
      tvSocketId,
      playerSockets: new Map(),
      lastActivityAt: Date.now(),
      quizQuestions: [],
      tutorialTimer: null,
      quizTimer: null,
      quizNextTimer: null,
      tvDisconnectTimer: null,
    };

    this.rooms.set(code, room);
    return room;
  }

  getRoom(roomCode: string): InternalRoom | undefined {
    return this.rooms.get(normalizeRoomCode(roomCode));
  }

  deleteRoom(roomCode: string): void {
    const code = normalizeRoomCode(roomCode);
    const room = this.rooms.get(code);
    if (!room) return;
    this.clearTimers(room);
    if (room.tvDisconnectTimer) clearTimeout(room.tvDisconnectTimer);
    this.rooms.delete(code);
  }

  private clearTimers(room: InternalRoom): void {
    if (room.tutorialTimer) {
      clearTimeout(room.tutorialTimer);
      room.tutorialTimer = null;
    }
    if (room.quizTimer) {
      clearTimeout(room.quizTimer);
      room.quizTimer = null;
    }
    if (room.quizNextTimer) {
      clearTimeout(room.quizNextTimer);
      room.quizNextTimer = null;
    }
  }

  joinPlayer(params: {
    roomCode: string;
    socketId: string;
    nickname: string;
    avatar: AvatarId;
    color?: string;
    reconnectPlayerId?: string;
  }): { ok: true; room: InternalRoom; player: Player } | { ok: false; error: string } {
    const room = this.getRoom(params.roomCode);
    if (!room) {
      return { ok: false, error: 'Kode ruangan tidak ditemukan. Periksa layar TV Anda.' };
    }

    room.lastActivityAt = Date.now();

    if (params.reconnectPlayerId) {
      const existing = room.state.players.find((p) => p.id === params.reconnectPlayerId);
      if (existing) {
        existing.connected = true;
        room.playerSockets.set(existing.id, params.socketId);
        return { ok: true, room, player: existing };
      }
    }

    if (room.state.players.length >= 8) {
      return { ok: false, error: 'Ruangan sudah penuh (maksimal 8 pemain).' };
    }

    const cleanName = sanitizeNickname(params.nickname);
    if (!cleanName) {
      return { ok: false, error: 'Masukkan nama panggilan terlebih dahulu.' };
    }

    const playerId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const color =
      params.color || PLAYER_COLORS[room.state.players.length % PLAYER_COLORS.length].hex;
    const isLeader = room.state.players.length === 0 || !room.state.players.some((p) => p.isLeader && p.connected);

    if (isLeader) {
      room.state.players.forEach((p) => {
        p.isLeader = false;
      });
    }

    const player: Player = {
      id: playerId,
      nickname: cleanName,
      avatar: params.avatar || 'fox',
      color,
      isLeader,
      ready: false,
      connected: true,
      score: 0,
      tournamentScore: 0,
      stats: {},
    };

    room.state.players.push(player);
    room.playerSockets.set(playerId, params.socketId);
    return { ok: true, room, player };
  }

  disconnectPlayer(roomCode: string, playerId: string): InternalRoom | undefined {
    const room = this.getRoom(roomCode);
    if (!room) return undefined;
    const player = room.state.players.find((p) => p.id === playerId);
    if (player) {
      player.connected = false;
      if (player.isLeader) {
        const nextLeader = room.state.players.find((p) => p.id !== playerId && p.connected);
        if (nextLeader) {
          player.isLeader = false;
          nextLeader.isLeader = true;
        }
      }
    }
    return room;
  }

  toggleReady(roomCode: string, playerId: string): InternalRoom | undefined {
    const room = this.getRoom(roomCode);
    if (!room) return undefined;
    const player = room.state.players.find((p) => p.id === playerId);
    if (player) {
      player.ready = !player.ready;
      room.lastActivityAt = Date.now();
    }
    return room;
  }

  selectGame(
    roomCode: string,
    gameId: GameId,
    options?: { smashSport?: SmashSport; mapId?: string; pentathlonMode?: boolean },
  ): InternalRoom | undefined {
    const room = this.getRoom(roomCode);
    if (!room) return undefined;
    room.state.selectedGame = gameId;
    if (options?.smashSport) {
      room.state.smashSport = options.smashSport;
    }
    if (options?.mapId) {
      if (!room.state.selectedMaps) {
        room.state.selectedMaps = getDefaultSelectedMaps();
      }
      room.state.selectedMaps[gameId] = resolveMapId(gameId, options.mapId);
    }
    if (typeof options?.pentathlonMode === 'boolean') {
      room.state.pentathlonMode = options.pentathlonMode;
      room.state.pentathlonIndex = 0;
      if (options.pentathlonMode) {
        room.state.selectedGame = room.state.pentathlonQueue[0];
      }
    }
    room.lastActivityAt = Date.now();
    return room;
  }

  startTutorial(roomCode: string, skipTutorial = false): InternalRoom | undefined {
    const room = this.getRoom(roomCode);
    if (!room) return undefined;
    this.clearTimers(room);
    room.lastActivityAt = Date.now();
    room.state.roundSeed = Math.floor(Math.random() * 1000000) + 1;

    // Reset per-game scores & stats (keep tournamentScore if pentathlon)
    room.state.players.forEach((p) => {
      p.score = 0;
      p.stats = {};
    });
    room.state.podiumAwards = [];
    room.state.quizState = null;
    room.state.activeTurnPlayerId = room.state.players[0]?.id ?? null;

    if (skipTutorial) {
      return this.enterInGame(roomCode);
    }

    room.state.phase = 'TUTORIAL_OVERLAY';
    room.state.tutorialEndsAt = Date.now() + 5000;
    return room;
  }

  enterInGame(roomCode: string): InternalRoom | undefined {
    const room = this.getRoom(roomCode);
    if (!room) return undefined;
    if (room.tutorialTimer) {
      clearTimeout(room.tutorialTimer);
      room.tutorialTimer = null;
    }
    room.state.phase = 'IN_GAME';
    room.state.tutorialEndsAt = null;
    room.lastActivityAt = Date.now();

    if (room.state.selectedGame === 'quiz') {
      room.quizQuestions = pickQuizQuestions(5, room.state.roundSeed);
      this.startQuizQuestion(room, 0);
    }
    return room;
  }

  startQuizQuestion(room: InternalRoom, index: number): void {
    const q = room.quizQuestions[index];
    if (!q) return;
    room.state.quizState = {
      questionIndex: index,
      totalQuestions: room.quizQuestions.length,
      question: q,
      startedAt: Date.now(),
      durationMs: 15000,
      revealed: false,
      answers: {},
    };
  }

  submitQuizAnswer(
    roomCode: string,
    playerId: string,
    optionIndex: number,
  ): { room: InternalRoom; allAnswered: boolean } | undefined {
    const room = this.getRoom(roomCode);
    if (!room || room.state.phase !== 'IN_GAME' || !room.state.quizState) return undefined;
    const qs = room.state.quizState;
    if (qs.revealed || qs.answers[playerId]) return undefined;

    const player = room.state.players.find((p) => p.id === playerId);
    if (!player) return undefined;

    const responseTimeMs = Math.max(0, Date.now() - qs.startedAt);
    const isCorrect = optionIndex === qs.question.correctIndex;
    const points = computeQuizScore(isCorrect, responseTimeMs, qs.durationMs);

    qs.answers[playerId] = { optionIndex, responseTimeMs, points };
    player.score += points;
    if (isCorrect) {
      player.stats.correctAnswers = (player.stats.correctAnswers ?? 0) + 1;
      if (!player.stats.fastestAnswerMs || responseTimeMs < player.stats.fastestAnswerMs) {
        player.stats.fastestAnswerMs = responseTimeMs;
      }
    }

    const connectedPlayers = room.state.players.filter((p) => p.connected);
    const allAnswered =
      connectedPlayers.length > 0 && connectedPlayers.every((p) => Boolean(qs.answers[p.id]));

    return { room, allAnswered };
  }

  revealQuizAnswer(roomCode: string): InternalRoom | undefined {
    const room = this.getRoom(roomCode);
    if (!room || !room.state.quizState) return undefined;
    room.state.quizState.revealed = true;
    return room;
  }

  finishGame(
    roomCode: string,
    finalScores?: Record<string, { score: number; stats?: Player['stats'] }>,
  ): InternalRoom | undefined {
    const room = this.getRoom(roomCode);
    if (!room) return undefined;
    this.clearTimers(room);
    room.lastActivityAt = Date.now();

    if (finalScores) {
      room.state.players.forEach((p) => {
        const entry = finalScores[p.id];
        if (entry) {
          p.score = Math.round(entry.score);
          if (entry.stats) {
            p.stats = { ...p.stats, ...entry.stats };
          }
        }
      });
    }

    if (room.state.pentathlonMode) {
      room.state.players.forEach((p) => {
        p.tournamentScore += p.score;
      });
    }

    room.state.podiumAwards = computePodiumAwards(room.state.players, room.state.selectedGame);
    room.state.phase = 'PODIUM';
    return room;
  }

  nextPentathlonGame(roomCode: string): InternalRoom | undefined {
    const room = this.getRoom(roomCode);
    if (!room || !room.state.pentathlonMode) return undefined;
    const nextIdx = room.state.pentathlonIndex + 1;
    if (nextIdx >= room.state.pentathlonQueue.length) {
      return this.backToLobby(roomCode);
    }
    room.state.pentathlonIndex = nextIdx;
    room.state.selectedGame = room.state.pentathlonQueue[nextIdx];
    return this.startTutorial(roomCode, false);
  }

  backToLobby(roomCode: string): InternalRoom | undefined {
    const room = this.getRoom(roomCode);
    if (!room) return undefined;
    this.clearTimers(room);
    room.state.phase = 'LOBBY';
    room.state.quizState = null;
    room.state.podiumAwards = [];
    room.state.tutorialEndsAt = null;
    room.state.activeTurnPlayerId = null;
    room.state.pentathlonIndex = 0;
    room.state.players.forEach((p) => {
      p.ready = false;
      p.score = 0;
      p.stats = {};
    });
    room.lastActivityAt = Date.now();
    return room;
  }

  cleanupInactiveRooms(maxIdleMs = 15 * 60 * 1000): number {
    const now = Date.now();
    let removed = 0;
    for (const [code, room] of this.rooms.entries()) {
      if (now - room.lastActivityAt > maxIdleMs) {
        this.deleteRoom(code);
        removed++;
      }
    }
    return removed;
  }
}
