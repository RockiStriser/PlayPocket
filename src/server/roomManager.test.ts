import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from './roomManager.ts';

test('RoomManager creates isolated 4-letter rooms and handles player joins & leader assignment', () => {
  const mgr = new RoomManager();
  const r1 = mgr.createRoom('tv_1', 'KLMN');
  const r2 = mgr.createRoom('tv_2', 'WXYZ');

  assert.equal(r1.state.roomCode, 'KLMN');
  assert.equal(r2.state.roomCode, 'WXYZ');

  const j1 = mgr.joinPlayer({
    roomCode: 'klmn',
    socketId: 's1',
    nickname: 'Ayah',
    avatar: 'lion',
  });
  assert.equal(j1.ok, true);
  if (j1.ok) {
    assert.equal(j1.player.isLeader, true);
  }

  const j2 = mgr.joinPlayer({
    roomCode: 'KLMN',
    socketId: 's2',
    nickname: 'Adik',
    avatar: 'dino',
  });
  assert.equal(j2.ok, true);
  if (j2.ok) {
    assert.equal(j2.player.isLeader, false);
  }

  // Room 2 remains completely isolated
  assert.equal(r2.state.players.length, 0);

  // Invalid room fails gracefully
  const bad = mgr.joinPlayer({
    roomCode: 'ZZZZ',
    socketId: 's3',
    nickname: 'Tamu',
    avatar: 'fox',
  });
  assert.equal(bad.ok, false);
});

test('RoomManager handles reconnection via playerId and leader promotion on disconnect', () => {
  const mgr = new RoomManager();
  mgr.createRoom('tv_1', 'ABCD');

  const p1Res = mgr.joinPlayer({ roomCode: 'ABCD', socketId: 's1', nickname: 'Ibu', avatar: 'cat' });
  const p2Res = mgr.joinPlayer({ roomCode: 'ABCD', socketId: 's2', nickname: 'Kakak', avatar: 'owl' });
  assert.ok(p1Res.ok && p2Res.ok);

  // P1 disconnects -> P2 promoted to leader
  mgr.disconnectPlayer('ABCD', p1Res.player.id);
  const room = mgr.getRoom('ABCD')!;
  assert.equal(room.state.players[0].connected, false);
  assert.equal(room.state.players[1].isLeader, true);

  // P1 reconnects seamlessly
  const recon = mgr.joinPlayer({
    roomCode: 'ABCD',
    socketId: 's1_new',
    nickname: 'Ibu',
    avatar: 'cat',
    reconnectPlayerId: p1Res.player.id,
  });
  assert.equal(recon.ok, true);
  assert.equal(room.state.players[0].connected, true);
});

test('RoomManager executes Family Quiz round lifecycle and podium awards', () => {
  const mgr = new RoomManager();
  mgr.createRoom('tv_1', 'QUIZ');
  const p1 = mgr.joinPlayer({ roomCode: 'QUIZ', socketId: 's1', nickname: 'Budi', avatar: 'fox' });
  assert.ok(p1.ok);

  mgr.selectGame('QUIZ', 'quiz');
  mgr.startTutorial('QUIZ', true);
  const room = mgr.getRoom('QUIZ')!;
  assert.equal(room.state.phase, 'IN_GAME');
  assert.ok(room.state.quizState);

  const correctIdx = room.state.quizState.question.correctIndex;
  const ans = mgr.submitQuizAnswer('QUIZ', p1.player.id, correctIdx);
  assert.ok(ans && ans.allAnswered);
  assert.ok(room.state.players[0].score >= 500);

  mgr.finishGame('QUIZ');
  assert.equal(room.state.phase, 'PODIUM');
  assert.ok(room.state.podiumAwards.length >= 1);
});

test('RoomManager tracks selectedMaps per game and supports smashSport pong', () => {
  const mgr = new RoomManager();
  const room = mgr.createRoom('tv_1', 'MAPS');
  assert.equal(room.state.selectedMaps.bowling, 'classic');
  assert.equal(room.state.selectedMaps.racing, 'meadow');

  mgr.selectGame('MAPS', 'smash', { smashSport: 'pong', mapId: 'midnight' });
  assert.equal(room.state.selectedGame, 'smash');
  assert.equal(room.state.smashSport, 'pong');
  assert.equal(room.state.selectedMaps.smash, 'midnight');

  mgr.selectGame('MAPS', 'racing', { mapId: 'frost' });
  assert.equal(room.state.selectedMaps.racing, 'frost');
  // Previous game's selected map remains preserved
  assert.equal(room.state.selectedMaps.smash, 'midnight');
});
