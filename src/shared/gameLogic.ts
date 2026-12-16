import {
  GAME_MAPS,
  type AwardBadge,
  type GameId,
  type Player,
} from './types.ts';

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Excludes I and O to avoid visual confusion on TV

export function getDefaultSelectedMaps(): Record<GameId, string> {
  return {
    bowling: GAME_MAPS.bowling[0].id,
    smash: GAME_MAPS.smash[0].id,
    racing: GAME_MAPS.racing[0].id,
    fishing: GAME_MAPS.fishing[0].id,
    quiz: GAME_MAPS.quiz[0].id,
    golf: GAME_MAPS.golf[0].id,
    soccer: GAME_MAPS.soccer[0].id,
    basketball: GAME_MAPS.basketball[0].id,
  };
}

export function resolveMapId(gameId: GameId, mapId?: string): string {
  const options = GAME_MAPS[gameId];
  if (mapId && options.some((m) => m.id === mapId)) {
    return mapId;
  }
  return options[0].id;
}

export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(rng() * ROOM_CHARS.length) % ROOM_CHARS.length;
    code += ROOM_CHARS[idx];
  }
  return code;
}

export function sanitizeNickname(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, 12);
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
}

/**
 * Maps smartphone tilt angle (degrees, -45..+45) to normalized steering (-1..+1)
 * with a +/-5 degree deadzone so the kart drives straight smoothly.
 */
export function computeSteeringFromTilt(tiltDeg: number, deadzoneDeg = 5, maxAngleDeg = 45): number {
  if (!Number.isFinite(tiltDeg)) return 0;
  const absAngle = Math.abs(tiltDeg);
  if (absAngle <= deadzoneDeg) return 0;
  const clamped = Math.min(absAngle, maxAngleDeg);
  const normalized = (clamped - deadzoneDeg) / (maxAngleDeg - deadzoneDeg);
  return Math.sign(tiltDeg) * Math.min(1, Math.max(0, normalized));
}

/**
 * Maps smartphone roll tilt (portrait gamma or landscape beta) to lateral court movement [-1..+1]
 * for Smash Court (Tennis, Badminton, Pong), with a comfortable 6-deg deadzone.
 */
export function computeSmashMoveFromTilt(
  gammaDeg: number,
  betaDeg = 0,
  deadzoneDeg = 6,
  maxAngleDeg = 32,
): number {
  const gamma = Number.isFinite(gammaDeg) ? gammaDeg : 0;
  const beta = Number.isFinite(betaDeg) ? betaDeg : 0;
  // Portrait phones use gamma (-90..90); if phone is tilted strongly on beta with near-zero gamma, fallback cleanly
  const tilt = Math.abs(gamma) >= 2 ? gamma : Math.abs(beta) <= 50 ? beta : 0;
  return Number(computeSteeringFromTilt(tilt, deadzoneDeg, maxAngleDeg).toFixed(3));
}

/**
 * Converts peak acceleration magnitude (m/s^2) and wrist roll (degrees) into
 * bowling ball launch power [0.35..1.0] and spin [-1..1].
 */
export function computeBowlingThrow(
  peakAccel: number,
  wristTiltDeg: number,
  aimOffset = 0,
): { power: number; spin: number; aimOffset: number } {
  const safeAccel = Number.isFinite(peakAccel) ? Math.max(0, peakAccel) : 12;
  // Typical swing acceleration above gravity ranges ~8 to 32 m/s^2
  const normalizedPower = Math.min(1, Math.max(0.35, (safeAccel - 4) / 26));
  const spin = Math.max(-1, Math.min(1, (Number.isFinite(wristTiltDeg) ? wristTiltDeg : 0) / 45));
  const safeAim = Math.max(-1, Math.min(1, Number.isFinite(aimOffset) ? aimOffset : 0));
  return {
    power: Number(normalizedPower.toFixed(3)),
    spin: Number(spin.toFixed(3)),
    aimOffset: Number(safeAim.toFixed(3)),
  };
}

export type SmashHitQuality = 'PERFECT' | 'GOOD' | 'LATE' | 'MISS';

export function computeSmashHitQuality(
  timingDeltaMs: number,
  peakSwingAccel: number,
): { quality: SmashHitQuality; speedMultiplier: number } {
  const absDelta = Math.abs(timingDeltaMs);
  const swingStrength = Math.min(1.4, Math.max(0.75, peakSwingAccel / 20));
  if (absDelta <= 110) {
    return { quality: 'PERFECT', speedMultiplier: Number((1.28 * swingStrength).toFixed(2)) };
  }
  if (absDelta <= 240) {
    return { quality: 'GOOD', speedMultiplier: Number((1.0 * swingStrength).toFixed(2)) };
  }
  if (absDelta <= 360) {
    return { quality: 'LATE', speedMultiplier: Number((0.82 * swingStrength).toFixed(2)) };
  }
  return { quality: 'MISS', speedMultiplier: 0 };
}

/**
 * Calculates Family Brain Quiz points: 500 base for accuracy + up to 500 speed bonus.
 */
export function computeQuizScore(
  isCorrect: boolean,
  responseTimeMs: number,
  maxTimeMs = 15000,
): number {
  if (!isCorrect) return 0;
  const clampedTime = Math.max(0, Math.min(maxTimeMs, responseTimeMs));
  const speedRatio = 1 - clampedTime / maxTimeMs;
  const speedBonus = Math.round(500 * speedRatio);
  return 500 + speedBonus;
}

/**
 * Updates fishing line tension and catch progress.
 * Reeling increases progress & tension; pausing lets tension cool down while fish pulls slightly.
 */
export function updateFishingTension(params: {
  tension: number;
  progress: number;
  isReeling: boolean;
  fishPullForce: number; // e.g., 0.2 to 0.9
  dt: number;
}): { tension: number; progress: number; snapped: boolean; caught: boolean } {
  const dt = Math.min(0.1, Math.max(0, params.dt));
  let tension = params.tension;
  let progress = params.progress;

  if (params.isReeling) {
    // Reeling builds tension proportional to fish pull force and advances progress
    const tensionGain = (30 + params.fishPullForce * 42) * dt;
    const progressGain = (28 - params.fishPullForce * 10) * dt;
    tension += tensionGain;
    progress += Math.max(8 * dt, progressGain);
  } else {
    // Resting cools down tension fast, fish slips away slightly
    tension -= 38 * dt;
    progress -= params.fishPullForce * 7 * dt;
  }

  tension = Math.max(0, Math.min(100, tension));
  progress = Math.max(0, Math.min(100, progress));

  return {
    tension: Number(tension.toFixed(2)),
    progress: Number(progress.toFixed(2)),
    snapped: tension >= 100,
    caught: progress >= 100 && tension < 100,
  };
}

export function computeGolfPutt(
  peakAccel: number,
  aimAngleDeg = 0,
): { power: number; aimAngle: number } {
  const safeAccel = Number.isFinite(peakAccel) ? Math.max(0, peakAccel) : 12;
  const power = Math.min(1, Math.max(0.2, (safeAccel - 3) / 25));
  const aimAngle = Math.max(-75, Math.min(75, Number.isFinite(aimAngleDeg) ? aimAngleDeg : 0));
  return {
    power: Number(power.toFixed(3)),
    aimAngle: Number(aimAngle.toFixed(1)),
  };
}

export function computeSoccerKick(
  peakAccel: number,
  aimX = 0,
  curve = 0,
): { power: number; aimX: number; curve: number } {
  const safeAccel = Number.isFinite(peakAccel) ? Math.max(0, peakAccel) : 16;
  const power = Math.min(1, Math.max(0.4, (safeAccel - 4) / 24));
  const clampedAimX = Math.max(-1, Math.min(1, Number.isFinite(aimX) ? aimX : 0));
  const clampedCurve = Math.max(-1, Math.min(1, Number.isFinite(curve) ? curve : 0));
  return {
    power: Number(power.toFixed(3)),
    aimX: Number(clampedAimX.toFixed(3)),
    curve: Number(clampedCurve.toFixed(3)),
  };
}

export function computeBasketballShot(
  peakAccel: number,
  aimOffset = 0,
): { power: number; arc: number; aimX: number } {
  const safeAccel = Number.isFinite(peakAccel) ? Math.max(0, peakAccel) : 18;
  // Sweet spot around 0.72 power makes a swish
  const power = Math.min(1, Math.max(0.35, (safeAccel - 3) / 24));
  const arc = Math.min(1, Math.max(0.5, 0.55 + power * 0.35));
  const aimX = Math.max(-1, Math.min(1, Number.isFinite(aimOffset) ? aimOffset : 0));
  return {
    power: Number(power.toFixed(3)),
    arc: Number(arc.toFixed(3)),
    aimX: Number(aimX.toFixed(3)),
  };
}

/**
 * Generates playful Indonesian family awards for the Podium screen.
 */
export function computePodiumAwards(players: Player[], gameId: GameId): AwardBadge[] {
  if (players.length === 0) return [];
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const awards: AwardBadge[] = [];

  const winner = sorted[0];
  if (winner) {
    const winnerTitles: Record<GameId, { title: string; reason: string }> = {
      bowling: { title: 'Raja Pin Keluarga', reason: `Skor tertinggi ${winner.score} poin` },
      smash: { title: 'Bintang Lapangan', reason: `Juara reli dengan ${winner.score} poin` },
      racing: { title: 'Juara Sirkuit GP', reason: `Finish tercepat (${winner.score} poin)` },
      fishing: { title: 'Kapten Kail Emas', reason: `Total tangkapan ${winner.score} poin` },
      quiz: { title: 'Otak Encer Keluarga', reason: `Skor kuis tertinggi ${winner.score}` },
      golf: { title: 'Master Fairway', reason: `Pukulan paling akurat (${winner.score} poin)` },
      soccer: { title: 'Striker Andalan', reason: `Top skor penalti (${winner.score} poin)` },
      basketball: { title: 'MVP 3-Poin', reason: `Skor tembakan tertinggi (${winner.score} poin)` },
    };
    awards.push({
      playerId: winner.id,
      nickname: winner.nickname,
      color: winner.color,
      ...winnerTitles[gameId],
    });
  }

  // Fun secondary awards
  if (gameId === 'bowling') {
    const gutterKing = [...players].sort((a, b) => (b.stats.gutters ?? 0) - (a.stats.gutters ?? 0))[0];
    if (gutterKing && (gutterKing.stats.gutters ?? 0) > 0) {
      awards.push({
        playerId: gutterKing.id,
        nickname: gutterKing.nickname,
        color: gutterKing.color,
        title: 'Raja Gutter',
        reason: `${gutterKing.stats.gutters}x masuk selokan!`,
      });
    }
    const strikeKing = [...players].sort((a, b) => (b.stats.strikes ?? 0) - (a.stats.strikes ?? 0))[0];
    if (strikeKing && (strikeKing.stats.strikes ?? 0) > 0 && strikeKing.id !== gutterKing?.id) {
      awards.push({
        playerId: strikeKing.id,
        nickname: strikeKing.nickname,
        color: strikeKing.color,
        title: 'Penghancur Pin',
        reason: `${strikeKing.stats.strikes}x Strike telak`,
      });
    }
  } else if (gameId === 'quiz') {
    const fastest = [...players]
      .filter((p) => typeof p.stats.fastestAnswerMs === 'number' && p.stats.fastestAnswerMs > 0)
      .sort((a, b) => (a.stats.fastestAnswerMs ?? 99999) - (b.stats.fastestAnswerMs ?? 99999))[0];
    if (fastest) {
      awards.push({
        playerId: fastest.id,
        nickname: fastest.nickname,
        color: fastest.color,
        title: 'Jempol Kilat',
        reason: `Menjawab dalam ${(fastest.stats.fastestAnswerMs! / 1000).toFixed(2)} detik`,
      });
    }
  } else if (gameId === 'fishing') {
    const bigCatch = [...players].sort((a, b) => (b.stats.biggestFishKg ?? 0) - (a.stats.biggestFishKg ?? 0))[0];
    if (bigCatch && (bigCatch.stats.biggestFishKg ?? 0) > 0) {
      awards.push({
        playerId: bigCatch.id,
        nickname: bigCatch.nickname,
        color: bigCatch.color,
        title: 'Pemburu Monster Danau',
        reason: `Ikan terberat ${(bigCatch.stats.biggestFishKg ?? 0).toFixed(1)} kg`,
      });
    }
  } else if (gameId === 'smash') {
    const smasher = [...players].sort((a, b) => (b.stats.smashes ?? 0) - (a.stats.smashes ?? 0))[0];
    if (smasher && (smasher.stats.smashes ?? 0) > 0) {
      awards.push({
        playerId: smasher.id,
        nickname: smasher.nickname,
        color: smasher.color,
        title: 'Raja Smash',
        reason: `${smasher.stats.smashes}x pukulan Perfect`,
      });
    }
  } else if (gameId === 'golf') {
    const ace = [...players].sort((a, b) => (b.stats.holeInOnes ?? 0) - (a.stats.holeInOnes ?? 0))[0];
    if (ace && (ace.stats.holeInOnes ?? 0) > 0) {
      awards.push({
        playerId: ace.id,
        nickname: ace.nickname,
        color: ace.color,
        title: 'Hole-in-One!',
        reason: `${ace.stats.holeInOnes}x masuk dalam 1 pukulan`,
      });
    }
  } else if (gameId === 'soccer') {
    const keeper = [...players].sort((a, b) => (b.stats.saves ?? 0) - (a.stats.saves ?? 0))[0];
    if (keeper && (keeper.stats.saves ?? 0) > 0) {
      awards.push({
        playerId: keeper.id,
        nickname: keeper.nickname,
        color: keeper.color,
        title: 'Tembok Pertahanan',
        reason: `${keeper.stats.saves}x menepis tendangan`,
      });
    }
  } else if (gameId === 'basketball') {
    const swisher = [...players].sort((a, b) => (b.stats.swishes ?? 0) - (a.stats.swishes ?? 0))[0];
    if (swisher && (swisher.stats.swishes ?? 0) > 0) {
      awards.push({
        playerId: swisher.id,
        nickname: swisher.nickname,
        color: swisher.color,
        title: 'Tangan Dingin Swish',
        reason: `${swisher.stats.swishes}x tembakan bersih tanpa ring`,
      });
    }
  }

  // Cheerleader award if > 1 player and last place doesn't already have an award
  if (sorted.length > 1) {
    const last = sorted[sorted.length - 1];
    if (!awards.some((a) => a.playerId === last.id)) {
      awards.push({
        playerId: last.id,
        nickname: last.nickname,
        color: last.color,
        title: 'Pemain Paling Ceria',
        reason: 'Semangat tak pernah padam!',
      });
    }
  }

  return awards;
}
