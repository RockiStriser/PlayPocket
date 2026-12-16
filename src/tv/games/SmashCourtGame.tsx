import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { computeSmashHitQuality } from '../../shared/gameLogic';
import type { Player, SensorEventPayload, SmashSport } from '../../shared/types';
import { soundEngine } from '../../utils/sound';
import {
  createCompositeCharacter,
  createContactShadow,
  createParticlePool,
  createPineTreeInstanced,
  createRadialShadowTexture,
  createStudioScene,
  createTurfTexture,
} from '../three/threeHelpers';

interface SmashCourtGameProps {
  players: Player[];
  sport: SmashSport;
  latestSensorEvent: SensorEventPayload | null;
  onFinishGame: (finalScores: Record<string, { score: number; stats?: Record<string, number> }>) => void;
  onTriggerHaptic: (playerId: string, pattern: number | number[]) => void;
}

const WIN_SCORE = 5;
const COURT_W = 10;
const COURT_L = 16;

function createShuttlecockGroup(): THREE.Group {
  const g = new THREE.Group();
  const cork = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 }),
  );
  cork.position.y = 0;
  const skirt = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.36, 14, 1, true),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, side: THREE.DoubleSide }),
  );
  skirt.rotation.x = Math.PI;
  skirt.position.y = 0.22;
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.12, 0.02, 6, 14),
    new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 }),
  );
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.08;
  g.add(cork, skirt, band);
  return g;
}

export function SmashCourtGame({
  players,
  sport,
  latestSensorEvent,
  onFinishGame,
  onTriggerHaptic,
}: SmashCourtGameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const roster =
    players.length > 0
      ? players
      : [
          {
            id: 'solo',
            nickname: 'Pemain TV',
            avatar: 'fox' as const,
            color: '#10B981',
            isLeader: true,
            ready: true,
            connected: true,
            score: 0,
            tournamentScore: 0,
            stats: {},
          },
        ];

  const teamA = roster.filter((_, i) => i % 2 === 0);
  const teamB = roster.filter((_, i) => i % 2 === 1);

  const [scoreHud, setScoreHud] = useState({ teamA: 0, teamB: 0, callout: 'Siap Servis!' });

  const simRef = useRef({
    teamAScore: 0,
    teamBScore: 0,
    hitstop: 0,
    shake: 0,
    callout: 'Siap!',
    calloutTimer: 1.2,
    paddles: {
      a: teamA.map((p, idx) => ({
        id: p.id,
        name: p.nickname,
        color: p.color,
        x: teamA.length === 1 ? 0 : idx === 0 ? -0.45 : 0.45,
        vx: 0,
        swingAnim: 0,
        smashes: 0,
      })),
      b:
        teamB.length > 0
          ? teamB.map((p, idx) => ({
              id: p.id,
              name: p.nickname,
              color: p.color,
              x: teamB.length === 1 ? 0 : idx === 0 ? -0.45 : 0.45,
              vx: 0,
              swingAnim: 0,
              smashes: 0,
              isAi: false,
            }))
          : [
              {
                id: 'bot',
                name: 'Robo-Raket',
                color: '#F43F5E',
                x: 0,
                vx: 0,
                swingAnim: 0,
                smashes: 0,
                isAi: true,
              },
            ],
    },
    ball: {
      x: 0,
      y: 0.65, // -1 (top/Team B) .. +1 (bottom/Team A)
      z: 0.35, // height arc
      vx: 0.25,
      vy: 0.85,
      vz: 0.4,
      lastHitter: 'b' as 'a' | 'b',
      flashTimer: 0,
    },
    pendingBurst: null as { x: number; y: number; z: number; color: string } | null,
    done: false,
  });

  const callbacksRef = useRef({ onFinishGame, onTriggerHaptic });
  callbacksRef.current = { onFinishGame, onTriggerHaptic };

  const attemptSwing = (playerId: string, swingAccel: number, shotType?: 'forehand' | 'smash' | 'lob') => {
    const sim = simRef.current;
    if (sim.done) return;

    const pA = sim.paddles.a.find((p) => p.id === playerId);
    const pB = sim.paddles.b.find((p) => p.id === playerId);
    const paddle = pA || pB;
    if (!paddle) return;

    paddle.swingAnim = 0.32;
    const isTeamA = Boolean(pA);
    const targetY = isTeamA ? 0.78 : -0.78;
    const distY = Math.abs(sim.ball.y - targetY);
    const distX = Math.abs(sim.ball.x - paddle.x);

    const headingToSide = isTeamA ? sim.ball.vy > 0 : sim.ball.vy < 0;
    if (headingToSide && distY < 0.38 && distX < 0.42) {
      const timingDeltaMs = (distY / Math.max(0.5, Math.abs(sim.ball.vy))) * 450;
      const { quality, speedMultiplier } = computeSmashHitQuality(timingDeltaMs, swingAccel);
      if (quality !== 'MISS') {
        const isSmash = quality === 'PERFECT' || shotType === 'smash';
        const dirY = isTeamA ? -1 : 1;
        const aimSpread = (paddle.x - sim.ball.x) * -0.9 + (Math.random() - 0.5) * 0.25;
        sim.ball.vy = dirY * (sport === 'badminton' ? 1.05 : 1.15) * speedMultiplier;
        sim.ball.vx = Math.max(-0.85, Math.min(0.85, aimSpread));
        sim.ball.vz = shotType === 'lob' ? 1.2 : isSmash ? 0.45 : 0.78;
        sim.ball.z = 0.32;
        sim.ball.lastHitter = isTeamA ? 'a' : 'b';
        sim.ball.flashTimer = 0.08;
        sim.pendingBurst = {
          x: sim.ball.x * (COURT_W * 0.46),
          y: 0.4 + sim.ball.z * 2.2,
          z: sim.ball.y * (COURT_L * 0.46),
          color: isSmash ? '#fde047' : '#ffffff',
        };

        if (isSmash) {
          paddle.smashes += 1;
          sim.hitstop = 0.045;
          sim.shake = 0.55;
          sim.callout = 'SMASH!';
          sim.calloutTimer = 0.7;
          soundEngine.playRacketHit(true);
        } else {
          sim.callout = quality === 'GOOD' ? 'Bagus!' : 'Masuk!';
          sim.calloutTimer = 0.5;
          soundEngine.playRacketHit(false);
        }
        setScoreHud((prev) => ({ ...prev, callout: sim.callout }));

        if (playerId !== 'solo' && playerId !== 'bot') {
          callbacksRef.current.onTriggerHaptic(playerId, isSmash ? [40, 30, 60] : 40);
        }
      }
    }
  };

  useEffect(() => {
    if (!latestSensorEvent) return;
    const sim = simRef.current;
    if (latestSensorEvent.type === 'smash_move') {
      const all = [...sim.paddles.a, ...sim.paddles.b];
      const p = all.find((item) => item.id === latestSensorEvent.playerId);
      if (p && typeof latestSensorEvent.moveDir === 'number') {
        p.vx = latestSensorEvent.moveDir * 1.45;
      }
    } else if (latestSensorEvent.type === 'smash_swing') {
      attemptSwing(
        latestSensorEvent.playerId,
        latestSensorEvent.swingAccel ?? 22,
        latestSensorEvent.shotType,
      );
    }
  }, [latestSensorEvent]);

  useEffect(() => {
    const keys = new Set<string>();
    const onDown = (e: KeyboardEvent) => {
      keys.add(e.key);
      const p = simRef.current.paddles.a[0];
      if (!p) return;
      if (e.key === 'ArrowLeft' || e.key === 'a') p.vx = -1.45;
      if (e.key === 'ArrowRight' || e.key === 'd') p.vx = 1.45;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        attemptSwing(p.id, 24, 'smash');
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keys.delete(e.key);
      const p = simRef.current.paddles.a[0];
      if (!p) return;
      if (!keys.has('ArrowLeft') && !keys.has('ArrowRight') && !keys.has('a') && !keys.has('d')) {
        p.vx = 0;
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const bgColor = sport === 'tennis' ? 0x0b2a22 : 0x0f253d;
    const studio = createStudioScene(mount, {
      fov: 48,
      bgColor,
      fogNear: 26,
      fogFar: 65,
      exposure: 1.12,
      testId: 'smash-canvas',
    });
    const { scene, camera, maxAnisotropy } = studio;

    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x1e293b, 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5db, 1.8);
    sun.position.set(10, 16, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const shadowTex = createRadialShadowTexture();
    const courtTex = createTurfTexture(
      maxAnisotropy,
      sport === 'tennis' ? '#15803d' : '#0d9488',
      sport === 'tennis' ? '#166534' : '#0f766e',
      8,
      1,
      2,
    );

    // Extended Arena Ground
    const surround = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 90),
      new THREE.MeshStandardMaterial({
        color: sport === 'tennis' ? '#0c3b2e' : '#102a43',
        roughness: 0.9,
      }),
    );
    surround.rotation.x = -Math.PI / 2;
    surround.position.y = -0.04;
    surround.receiveShadow = true;
    scene.add(surround);

    // Court Surface
    const court = new THREE.Mesh(
      new THREE.BoxGeometry(COURT_W, 0.08, COURT_L),
      new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.75, metalness: 0.05 }),
    );
    court.position.y = -0.04;
    court.receiveShadow = true;
    scene.add(court);

    // Crisp 3D White Court Boundary Lines
    const lineMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const addLine = (w: number, l: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, l), lineMat);
      m.position.set(x, 0.01, z);
      scene.add(m);
    };
    addLine(COURT_W, 0.14, 0, -COURT_L / 2);
    addLine(COURT_W, 0.14, 0, COURT_L / 2);
    addLine(0.14, COURT_L, -COURT_W / 2, 0);
    addLine(0.14, COURT_L, COURT_W / 2, 0);
    addLine(0.12, COURT_L * 0.56, 0, 0);
    addLine(COURT_W, 0.12, 0, -COURT_L * 0.28);
    addLine(COURT_W, 0.12, 0, COURT_L * 0.28);

    // 3D Net Assembly (Posts + Top Tape + Net Mesh)
    const netH = sport === 'badminton' ? 1.55 : 1.08;
    const postMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.6 });
    for (const sx of [-COURT_W / 2 - 0.35, COURT_W / 2 + 0.35]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, netH + 0.12, 12), postMat);
      post.position.set(sx, (netH + 0.12) / 2, 0);
      post.castShadow = true;
      scene.add(post);
    }
    const netMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(COURT_W + 0.7, netH * 0.65, 16, 4),
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        transparent: true,
        opacity: 0.38,
        wireframe: true,
      }),
    );
    netMesh.position.set(0, netH * 0.65, 0);
    scene.add(netMesh);

    const netTape = new THREE.Mesh(
      new THREE.BoxGeometry(COURT_W + 0.7, 0.08, 0.06),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 }),
    );
    netTape.position.set(0, netH, 0);
    scene.add(netTape);

    // Natural perimeter: Stepped 3-Tier Bleachers & Pine trees outside arena
    const bleacherColors = ['#334155', '#1e293b', '#475569'];
    for (const sx of [-1, 1]) {
      for (let t = 0; t < 3; t++) {
        const stand = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.85 + t * 0.85, 18),
          new THREE.MeshStandardMaterial({ color: bleacherColors[t], roughness: 0.72 }),
        );
        stand.position.set(sx * (8.8 + t * 1.35), (0.85 + t * 0.85) / 2, 0);
        stand.receiveShadow = true;
        scene.add(stand);
      }
    }
    createPineTreeInstanced(scene, [
      { x: -13, y: 0, z: -13 },
      { x: -11, y: 0, z: -16 },
      { x: 12, y: 0, z: -14 },
      { x: 14, y: 0, z: -10 },
      { x: -14, y: 0, z: 9 },
      { x: 14, y: 0, z: 10 },
    ]);

    // Composite 3D Athletes with Rackets
    const teamAMeshes = simRef.current.paddles.a.map((p) => {
      const char = createCompositeCharacter(p.color, { withRacket: true, sport });
      char.group.rotation.y = Math.PI; // face net (-Z)
      char.group.add(createContactShadow(0.55, 0.42, shadowTex));
      scene.add(char.group);
      return char;
    });
    const teamBMeshes = simRef.current.paddles.b.map((p) => {
      const char = createCompositeCharacter(p.color, { withRacket: true, sport });
      char.group.rotation.y = 0; // face net (+Z)
      char.group.add(createContactShadow(0.55, 0.42, shadowTex));
      scene.add(char.group);
      return char;
    });

    // 3D Ball or Shuttlecock + Ground Hit Telegraph Ring + Altitude Shadow
    const ballMesh =
      sport === 'badminton'
        ? createShuttlecockGroup()
        : new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 18, 16),
            new THREE.MeshStandardMaterial({ color: '#d9f99d', roughness: 0.55, emissive: '#365314', emissiveIntensity: 0.25 }),
          );
    ballMesh.castShadow = true;
    scene.add(ballMesh);

    const ballShadow = createContactShadow(0.32, 0.48, shadowTex);
    scene.add(ballShadow);

    const hitRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 24),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide }),
    );
    hitRing.rotation.x = -Math.PI / 2;
    hitRing.position.y = 0.03;
    scene.add(hitRing);

    const particles = createParticlePool(scene, 70);

    camera.position.set(0, 8.6, 13.8);
    camera.lookAt(0, 0.8, 0);

    studio.startLoop((rawDt) => {
      const sim = simRef.current;

      sim.shake = Math.max(0, sim.shake - rawDt * 2.2);
      sim.calloutTimer = Math.max(0, sim.calloutTimer - rawDt);

      if (sim.pendingBurst) {
        particles.burst(sim.pendingBurst.x, sim.pendingBurst.y, sim.pendingBurst.z, sim.pendingBurst.color, 14, 6);
        sim.pendingBurst = null;
      }

      if (sim.hitstop > 0) {
        sim.hitstop -= rawDt;
      } else if (!sim.done) {
        const dt = rawDt;

        for (const p of sim.paddles.a) {
          p.x = Math.max(-0.88, Math.min(0.88, p.x + p.vx * dt));
          p.swingAnim = Math.max(0, p.swingAnim - dt);
        }
        for (const p of sim.paddles.b) {
          if ('isAi' in p && p.isAi) {
            const diff = sim.ball.x - p.x;
            p.x += Math.sign(diff) * Math.min(Math.abs(diff), 1.05 * dt);
            if (sim.ball.vy < 0 && sim.ball.y < -0.58 && sim.ball.y > -0.9) {
              attemptSwing(p.id, 18, 'forehand');
            }
          } else {
            p.x = Math.max(-0.88, Math.min(0.88, p.x + p.vx * dt));
          }
          p.swingAnim = Math.max(0, p.swingAnim - dt);
        }

        const b = sim.ball;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.vz -= (sport === 'badminton' ? 2.1 : 1.6) * dt;
        b.flashTimer = Math.max(0, b.flashTimer - dt);

        if (sport === 'badminton') {
          b.vy *= 1 - 0.18 * dt;
        }

        if (b.z <= 0) {
          b.z = 0;
          b.vz = Math.abs(b.vz) * (sport === 'tennis' ? 0.72 : 0.22);
        }

        if (Math.abs(b.x) > 0.92) {
          b.x = Math.sign(b.x) * 0.92;
          b.vx *= -0.85;
        }

        if (b.y > 1.05 || b.y < -1.05) {
          const teamAPoint = b.y < -1.05;
          if (teamAPoint) {
            sim.teamAScore += 1;
            sim.callout = 'Poin Tim Bawah!';
          } else {
            sim.teamBScore += 1;
            sim.callout = 'Poin Tim Atas!';
          }
          sim.calloutTimer = 1.2;
          soundEngine.playCorrect();
          setScoreHud({ teamA: sim.teamAScore, teamB: sim.teamBScore, callout: sim.callout });

          if (sim.teamAScore >= WIN_SCORE || sim.teamBScore >= WIN_SCORE) {
            sim.done = true;
            const finalScores: Record<string, { score: number; stats?: Record<string, number> }> = {};
            sim.paddles.a.forEach((p) => {
              finalScores[p.id] = {
                score: sim.teamAScore * 100 + p.smashes * 25,
                stats: { smashes: p.smashes },
              };
            });
            sim.paddles.b.forEach((p) => {
              if (!('isAi' in p && p.isAi)) {
                finalScores[p.id] = {
                  score: sim.teamBScore * 100 + p.smashes * 25,
                  stats: { smashes: p.smashes },
                };
              }
            });
            callbacksRef.current.onFinishGame(finalScores);
          } else {
            b.x = 0;
            b.y = teamAPoint ? -0.45 : 0.45;
            b.z = 0.4;
            b.vx = (Math.random() - 0.5) * 0.35;
            b.vy = teamAPoint ? 0.85 : -0.85;
            b.vz = 0.5;
          }
        }
      }

      // Sync 3D Players
      sim.paddles.a.forEach((p, idx) => {
        const char = teamAMeshes[idx];
        char.group.position.set(p.x * (COURT_W * 0.45), 0, 0.85 * (COURT_L * 0.45));
        char.armPivot.rotation.x = p.swingAnim > 0 ? -Math.sin(p.swingAnim * 18) * 1.4 : 0;
      });
      sim.paddles.b.forEach((p, idx) => {
        const char = teamBMeshes[idx];
        char.group.position.set(p.x * (COURT_W * 0.45), 0, -0.85 * (COURT_L * 0.45));
        char.armPivot.rotation.x = p.swingAnim > 0 ? -Math.sin(p.swingAnim * 18) * 1.4 : 0;
      });

      // Sync 3D Ball / Shuttlecock
      const bx = sim.ball.x * (COURT_W * 0.45);
      const by = 0.25 + sim.ball.z * 2.4;
      const bz = sim.ball.y * (COURT_L * 0.45);
      ballMesh.position.set(bx, by, bz);
      if (sport === 'badminton') {
        ballMesh.rotation.x = sim.ball.vy > 0 ? Math.PI * 0.35 : -Math.PI * 0.35;
      } else {
        ballMesh.rotation.x += rawDt * 8;
        ballMesh.rotation.z += rawDt * 5;
      }
      ballShadow.position.set(bx, 0.02, bz);
      ballShadow.scale.setScalar(Math.max(0.45, 1 - sim.ball.z * 0.3));

      const inHitWindow = Math.abs(sim.ball.y) > 0.45 && Math.abs(sim.ball.y) < 0.96;
      hitRing.visible = inHitWindow;
      hitRing.position.set(bx, 0.03, bz);

      // Subtle damped camera follow + trauma shake
      const shakeAmt = sim.shake * sim.shake * 0.28;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, bx * 0.25, 4, rawDt) + (Math.random() - 0.5) * shakeAmt;
      camera.position.y = 8.4 + (Math.random() - 0.5) * shakeAmt;
      camera.position.z = 13.6;
      camera.lookAt(bx * 0.15, 0.6, 0);

      particles.update(rawDt);
    });

    return () => {
      studio.dispose();
    };
  }, [sport]);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-4 left-4 bg-[#12192E]/90 border border-slate-700/80 rounded-xl px-4 py-2.5">
        <div className="text-xs text-slate-400">
          Smash Court · {sport === 'tennis' ? 'Tennis' : 'Badminton'} (Target {WIN_SCORE} Poin)
        </div>
        <div className="font-mono text-xl font-bold text-white tabular-nums mt-0.5">
          Tim Bawah {scoreHud.teamA} — {scoreHud.teamB} Tim Atas
        </div>
      </div>

      {scoreHud.callout && (
        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 bg-[#0B1020]/85 border border-amber-400/40 rounded-xl px-5 py-1.5 font-display text-lg font-extrabold text-amber-300">
          {scoreHud.callout}
        </div>
      )}

      {players.length === 0 && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 bg-[#12192E]/90 border border-slate-700 rounded-xl px-4 py-2 text-xs text-slate-300">
          Mode Latihan Solo: Panah Kiri/Kanan bergerak · Spasi untuk Smash!
        </div>
      )}
    </div>
  );
}
