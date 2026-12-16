import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBasketballShot,
  computeBowlingThrow,
  computeGolfPutt,
  computePodiumAwards,
  computeQuizScore,
  computeSmashHitQuality,
  computeSmashMoveFromTilt,
  computeSoccerKick,
  computeSteeringFromTilt,
  generateRoomCode,
  getDefaultSelectedMaps,
  normalizeRoomCode,
  resolveMapId,
  sanitizeNickname,
  updateFishingTension,
} from './gameLogic.ts';
import { pickQuizQuestions } from './quizBank.ts';
import { GAMES_CATALOG, GAME_MAPS, type Player } from './types.ts';

test('generateRoomCode returns 4 unambiguous uppercase letters', () => {
  const code = generateRoomCode();
  assert.equal(code.length, 4);
  assert.match(code, /^[A-HJ-NP-Z]{4}$/);
});

test('sanitizeNickname trims whitespace and caps at 12 chars', () => {
  assert.equal(sanitizeNickname('   Budi   Santoso   '), 'Budi Santoso');
  assert.equal(sanitizeNickname('NamaYangSangatPanjangSekali'), 'NamaYangSang');
});

test('normalizeRoomCode uppercases and removes invalid chars', () => {
  assert.equal(normalizeRoomCode('kl-m2n!'), 'KLMN');
});

test('computeSteeringFromTilt applies +-5 deg deadzone and clamps +-45 deg', () => {
  assert.equal(computeSteeringFromTilt(0), 0);
  assert.equal(computeSteeringFromTilt(4.5), 0);
  assert.equal(computeSteeringFromTilt(-4.9), 0);
  assert.equal(computeSteeringFromTilt(45), 1);
  assert.equal(computeSteeringFromTilt(-60), -1);
  const mid = computeSteeringFromTilt(25);
  assert.ok(mid > 0.45 && mid < 0.55);
});

test('computeBowlingThrow maps acceleration and tilt into bounded power and spin', () => {
  const gentle = computeBowlingThrow(5, 0, -0.5);
  assert.ok(gentle.power >= 0.35 && gentle.power < 0.5);
  assert.equal(gentle.spin, 0);
  assert.equal(gentle.aimOffset, -0.5);

  const hardCurve = computeBowlingThrow(35, 60, 2);
  assert.equal(hardCurve.power, 1);
  assert.equal(hardCurve.spin, 1);
  assert.equal(hardCurve.aimOffset, 1);
});

test('computeSmashHitQuality evaluates timing windows accurately', () => {
  assert.equal(computeSmashHitQuality(50, 20).quality, 'PERFECT');
  assert.equal(computeSmashHitQuality(-180, 20).quality, 'GOOD');
  assert.equal(computeSmashHitQuality(300, 20).quality, 'LATE');
  assert.equal(computeSmashHitQuality(500, 20).quality, 'MISS');
});

test('computeQuizScore rewards accuracy and speed', () => {
  assert.equal(computeQuizScore(false, 1000, 15000), 0);
  assert.equal(computeQuizScore(true, 0, 15000), 1000);
  assert.equal(computeQuizScore(true, 15000, 15000), 500);
  assert.equal(computeQuizScore(true, 7500, 15000), 750);
});

test('updateFishingTension increases tension while reeling and snaps at 100', () => {
  const step1 = updateFishingTension({
    tension: 40,
    progress: 50,
    isReeling: true,
    fishPullForce: 0.6,
    dt: 0.1,
  });
  assert.ok(step1.tension > 40);
  assert.ok(step1.progress > 50);
  assert.equal(step1.snapped, false);

  const snapped = updateFishingTension({
    tension: 97,
    progress: 80,
    isReeling: true,
    fishPullForce: 0.9,
    dt: 0.1,
  });
  assert.equal(snapped.snapped, true);
  assert.equal(snapped.caught, false);

  const caught = updateFishingTension({
    tension: 50,
    progress: 99,
    isReeling: true,
    fishPullForce: 0.3,
    dt: 0.1,
  });
  assert.equal(caught.caught, true);
});

test('pickQuizQuestions returns requested count of unique questions', () => {
  const qs = pickQuizQuestions(5, 42);
  assert.equal(qs.length, 5);
  const ids = new Set(qs.map((q) => q.id));
  assert.equal(ids.size, 5);
});

test('computePodiumAwards generates winner and contextual family awards', () => {
  const players: Player[] = [
    {
      id: 'p1',
      nickname: 'Ayah',
      avatar: 'lion',
      color: '#F43F5E',
      isLeader: true,
      ready: true,
      connected: true,
      score: 120,
      tournamentScore: 120,
      stats: { strikes: 2, gutters: 0 },
    },
    {
      id: 'p2',
      nickname: 'Adik',
      avatar: 'dino',
      color: '#0EA5E9',
      isLeader: false,
      ready: true,
      connected: true,
      score: 30,
      tournamentScore: 30,
      stats: { strikes: 0, gutters: 3 },
    },
  ];
  const awards = computePodiumAwards(players, 'bowling');
  assert.ok(awards.some((a) => a.title === 'Raja Pin Keluarga' && a.nickname === 'Ayah'));
  assert.ok(awards.some((a) => a.title === 'Raja Gutter' && a.nickname === 'Adik'));
});

test('computeGolfPutt, computeSoccerKick, and computeBasketballShot clamp inputs cleanly', () => {
  const putt = computeGolfPutt(20, 90);
  assert.ok(putt.power > 0.5 && putt.power <= 1);
  assert.equal(putt.aimAngle, 75);

  const kick = computeSoccerKick(30, -2, 0.5);
  assert.equal(kick.power, 1);
  assert.equal(kick.aimX, -1);
  assert.equal(kick.curve, 0.5);

  const shot = computeBasketballShot(22, 0.2);
  assert.ok(shot.power > 0.6 && shot.power <= 1);
  assert.ok(shot.arc >= 0.5 && shot.arc <= 1);
  assert.equal(shot.aimX, 0.2);
});

test('computePodiumAwards supports golf, soccer, and basketball awards', () => {
  const players: Player[] = [
    {
      id: 'p1',
      nickname: 'Ibu',
      avatar: 'cat',
      color: '#10B981',
      isLeader: true,
      ready: true,
      connected: true,
      score: 400,
      tournamentScore: 400,
      stats: { holeInOnes: 1, saves: 2, swishes: 3 },
    },
  ];
  assert.ok(computePodiumAwards(players, 'golf').some((a) => a.title === 'Hole-in-One!'));
  assert.ok(computePodiumAwards(players, 'soccer').some((a) => a.title === 'Tembok Pertahanan'));
  assert.ok(computePodiumAwards(players, 'basketball').some((a) => a.title === 'Tangan Dingin Swish'));
});

test('computeSmashMoveFromTilt applies 6-deg deadzone and smooth clamping for portrait & landscape', () => {
  assert.equal(computeSmashMoveFromTilt(0, 0), 0);
  assert.equal(computeSmashMoveFromTilt(5, 0), 0);
  assert.equal(computeSmashMoveFromTilt(-5.5, 0), 0);
  assert.equal(computeSmashMoveFromTilt(35, 0), 1);
  assert.equal(computeSmashMoveFromTilt(-45, 0), -1);
  const mid = computeSmashMoveFromTilt(19, 0);
  assert.ok(mid > 0.4 && mid < 0.6);
  // Fallback to beta when gamma is near zero
  assert.equal(computeSmashMoveFromTilt(0, -32), -1);
});

test('every game in GAMES_CATALOG has at least 3 maps and resolves cleanly', () => {
  const defaults = getDefaultSelectedMaps();
  for (const game of GAMES_CATALOG) {
    const maps = GAME_MAPS[game.id];
    assert.ok(Array.isArray(maps) && maps.length >= 3, `${game.id} should have >= 3 maps`);
    assert.equal(defaults[game.id], maps[0].id);
    assert.equal(resolveMapId(game.id, maps[1].id), maps[1].id);
    assert.equal(resolveMapId(game.id, 'nonexistent_map'), maps[0].id);
  }
});
