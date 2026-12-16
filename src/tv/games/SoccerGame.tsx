import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Player, SensorEventPayload } from '../../shared/types';
import { soundEngine } from '../../utils/sound';
import {
  createCompositeCharacter,
  createContactShadow,
  createParticlePool,
  createRadialShadowTexture,
  createSoccerBallTexture,
  createStudioScene,
  createTurfTexture,
} from '../three/threeHelpers';

interface SoccerGameProps {
  players: Player[];
  mapId?: string;
  latestSensorEvent: SensorEventPayload | null;
  onSyncTurn: (activePlayerId: string | null, scores: Record<string, number>) => void;
  onFinishGame: (finalScores: Record<string, { score: number; stats?: Record<string, number> }>) => void;
  onTriggerHaptic: (playerId: string, pattern: number | number[]) => void;
}

const TOTAL_ROUNDS = 3;
const SCALE_X = 0.018; // 520px goal mouth -> ~9.36m wide

function toGoalX(nx: number): number {
  return (nx - 500) * SCALE_X;
}
function toGoalY(ny: number): number {
  return Math.max(0.24, (325 - ny) * SCALE_X);
}

export function SoccerGame({
  players,
  mapId = 'night',
  latestSensorEvent,
  onSyncTurn,
  onFinishGame,
  onTriggerHaptic,
}: SoccerGameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const roster =
    players.length > 0
      ? players
      : [
          {
            id: 'solo',
            nickname: 'Pemain TV',
            avatar: 'fox' as const,
            color: '#84CC16',
            isLeader: true,
            ready: true,
            connected: true,
            score: 0,
            tournamentScore: 0,
            stats: {},
          },
        ];

  const [hud, setHud] = useState({
    round: 1,
    activePlayerName: roster[0].nickname,
    activePlayerColor: roster[0].color,
    bannerText: 'Bidik Sudut Gawang & Tendang!',
    scores: Object.fromEntries(roster.map((p) => [p.id, 0])) as Record<string, number>,
  });

  const simRef = useRef({
    round: 1,
    kickerIdx: 0,
    phase: 'aiming' as 'aiming' | 'kicking' | 'result' | 'done',
    resultTimer: 0,
    aimX: 0,
    aimY: 0.6,
    keeperDive: 0 as -1 | 0 | 1,
    keeperX: 500,
    keeperTargetX: 500,
    keeperId: roster.length > 1 ? roster[1].id : null,
    targetZoneX: 330,
    targetDir: 1,
    ball: {
      x: 500,
      y: 515,
      scale: 1,
      startX: 500,
      startY: 515,
      endX: 500,
      endY: 220,
      curve: 0,
      t: 0,
      dur: 0.55,
    },
    bannerText: 'Bidik Sudut Gawang & Tendang!',
    scores: Object.fromEntries(roster.map((p) => [p.id, 0])) as Record<string, number>,
    goals: Object.fromEntries(roster.map((p) => [p.id, 0])) as Record<string, number>,
    saves: Object.fromEntries(roster.map((p) => [p.id, 0])) as Record<string, number>,
  });

  const callbacksRef = useRef({ onSyncTurn, onFinishGame, onTriggerHaptic });
  callbacksRef.current = { onSyncTurn, onFinishGame, onTriggerHaptic };

  const launchKick = (aimX: number, aimY: number, power: number, curve: number) => {
    const sim = simRef.current;
    if (sim.phase !== 'aiming') return;
    sim.phase = 'kicking';
    sim.ball.startX = 500;
    sim.ball.startY = 515;
    sim.ball.endX = 500 + Math.max(-1, Math.min(1, aimX)) * 235;
    sim.ball.endY = 305 - Math.max(0, Math.min(1, aimY)) * 135;
    sim.ball.curve = curve * 95;
    sim.ball.t = 0;
    sim.ball.dur = 0.65 - power * 0.22;
    sim.bannerText = '';
    setHud((prev) => ({ ...prev, bannerText: '' }));

    const dir =
      roster.length > 1 && sim.keeperDive !== 0
        ? sim.keeperDive
        : Math.random() < 0.35
        ? -1
        : Math.random() < 0.7
        ? 1
        : 0;
    sim.keeperTargetX = 500 + dir * 165;

    soundEngine.playSoccerKick();
    const kicker = roster[sim.kickerIdx];
    if (kicker && kicker.id !== 'solo') {
      callbacksRef.current.onTriggerHaptic(kicker.id, 55);
    }
  };

  useEffect(() => {
    if (!latestSensorEvent) return;
    const sim = simRef.current;
    const kicker = roster[sim.kickerIdx];
    if (!kicker) return;

    if (latestSensorEvent.playerId === kicker.id) {
      if (latestSensorEvent.type === 'soccer_aim' && sim.phase === 'aiming') {
        sim.aimX = Math.max(-1, Math.min(1, latestSensorEvent.aimX ?? 0));
        if (typeof latestSensorEvent.aimY === 'number') {
          sim.aimY = Math.max(0, Math.min(1, latestSensorEvent.aimY));
        }
      } else if (latestSensorEvent.type === 'soccer_kick' && sim.phase === 'aiming') {
        launchKick(
          latestSensorEvent.aimX ?? sim.aimX,
          latestSensorEvent.aimY ?? sim.aimY,
          latestSensorEvent.power ?? 0.8,
          latestSensorEvent.curve ?? 0,
        );
      }
    } else if (latestSensorEvent.type === 'soccer_dive' && sim.phase === 'aiming') {
      sim.keeperDive = latestSensorEvent.diveDir ?? 0;
    }
  }, [latestSensorEvent]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const sim = simRef.current;
      if (sim.phase !== 'aiming') return;
      if (e.key === 'ArrowLeft' || e.key === 'a') sim.aimX = Math.max(-1, sim.aimX - 0.16);
      else if (e.key === 'ArrowRight' || e.key === 'd') sim.aimX = Math.min(1, sim.aimX + 0.16);
      else if (e.key === 'ArrowUp' || e.key === 'w') sim.aimY = Math.min(1, sim.aimY + 0.15);
      else if (e.key === 'ArrowDown' || e.key === 's') sim.aimY = Math.max(0.1, sim.aimY - 0.15);
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        launchKick(sim.aimX, sim.aimY, 0.85, 0.25);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const theme =
      mapId === 'day'
        ? {
            bgColor: 0x38bdf8,
            hemiSky: 0xe0f2fe,
            hemiGround: 0x15803d,
            turfA: '#16a34a',
            turfB: '#22c55e',
            seatColors: ['#dc2626', '#f8fafc', '#991b1b'],
            roofColor: '#065f46',
            adColor: '#eab308',
            adEmissive: '#ca8a04',
            postColor: '#f8fafc',
          }
        : mapId === 'street'
        ? {
            bgColor: 0x1e1b4b,
            hemiSky: 0xfb923c,
            hemiGround: 0x1e293b,
            turfA: '#1e293b',
            turfB: '#334155',
            seatColors: ['#312e81', '#4338ca', '#1e1b4b'],
            roofColor: '#0f172a',
            adColor: '#f97316',
            adEmissive: '#ea580c',
            postColor: '#fb923c',
          }
        : {
            bgColor: 0x0b162a,
            hemiSky: 0x93c5fd,
            hemiGround: 0x14532d,
            turfA: '#15803d',
            turfB: '#16a34a',
            seatColors: ['#334155', '#2563eb', '#475569'],
            roofColor: '#1e293b',
            adColor: '#0284c7',
            adEmissive: '#0369a1',
            postColor: '#f8fafc',
          };

    const studio = createStudioScene(mount, {
      fov: 48,
      bgColor: theme.bgColor,
      fogNear: 28,
      fogFar: 90,
      exposure: 1.15,
      testId: 'soccer-canvas',
    });
    const { scene, camera, maxAnisotropy } = studio;

    const hemi = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, 0.9);
    scene.add(hemi);

    const floodLight = new THREE.DirectionalLight(0xfff7ed, 2.0);
    floodLight.position.set(10, 18, 12);
    floodLight.castShadow = true;
    floodLight.shadow.mapSize.set(1024, 1024);
    floodLight.shadow.camera.left = -14;
    floodLight.shadow.camera.right = 14;
    floodLight.shadow.camera.top = 14;
    floodLight.shadow.camera.bottom = -14;
    floodLight.shadow.bias = -0.0005;
    scene.add(floodLight);

    const shadowTex = createRadialShadowTexture();
    const turfTex = createTurfTexture(maxAnisotropy, theme.turfA, theme.turfB, 10, 4, 4);
    const ballTex = createSoccerBallTexture(maxAnisotropy);

    // Striped Stadium / Rooftop Pitch
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 70),
      new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.85 }),
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.receiveShadow = true;
    scene.add(pitch);

    if (mapId === 'street') {
      // Rooftop Cage Fence & Skyline Silhouette
      const cageMat = new THREE.MeshBasicMaterial({
        color: '#94a3b8',
        wireframe: true,
        transparent: true,
        opacity: 0.35,
      });
      const backCage = new THREE.Mesh(new THREE.PlaneGeometry(36, 5.5, 24, 5), cageMat);
      backCage.position.set(0, 2.75, -8.5);
      scene.add(backCage);

      const cityMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 });
      const winMat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 0.9,
      });
      for (let i = -3; i <= 3; i++) {
        const h = 8 + (Math.abs(i) % 3) * 4.5;
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(5.2, h, 4), cityMat);
        bldg.position.set(i * 6.5, h / 2, -16 - (Math.abs(i) % 2) * 3);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 4.1), winMat);
        strip.position.set(i * 6.5, h - 1.5, -16 - (Math.abs(i) % 2) * 3);
        scene.add(bldg, strip);
      }
    } else {
      // Stepped 3-Tier Stadium Grandstands & Floodlight Towers
      const standMat = new THREE.MeshStandardMaterial({ color: theme.roofColor, roughness: 0.78 });
      for (let tier = 0; tier < 3; tier++) {
        const tierMesh = new THREE.Mesh(
          new THREE.BoxGeometry(46, 1.8 + tier * 1.8, 2.6),
          new THREE.MeshStandardMaterial({ color: theme.seatColors[tier], roughness: 0.75 }),
        );
        tierMesh.position.set(0, (1.8 + tier * 1.8) / 2, -13 - tier * 2.5);
        scene.add(tierMesh);
      }
      const stadiumRoof = new THREE.Mesh(new THREE.BoxGeometry(48, 0.5, 6), standMat);
      stadiumRoof.position.set(0, 7.6, -17.5);
      scene.add(stadiumRoof);

      for (const lx of [-14, 14]) {
        const tower = new THREE.Mesh(
          new THREE.CylinderGeometry(0.25, 0.35, 13, 10),
          new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.6, roughness: 0.3 }),
        );
        tower.position.set(lx, 6.5, -13);
        const lamp = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.9, 0.4),
          new THREE.MeshBasicMaterial({ color: '#fef9c3' }),
        );
        lamp.position.set(lx, 12.8, -12.6);
        scene.add(tower, lamp);
      }
    }

    const adBoard = new THREE.Mesh(
      new THREE.BoxGeometry(36, 1.1, 0.4),
      new THREE.MeshStandardMaterial({
        color: theme.adColor,
        emissive: theme.adEmissive,
        emissiveIntensity: 0.6,
      }),
    );
    adBoard.position.set(0, 0.55, -8);
    scene.add(adBoard);

    // White Penalty Box Markings & Penalty Spot
    const chalkMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -1 });
    const addLine = (w: number, l: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, l), chalkMat);
      m.position.set(x, 0.015, z);
      scene.add(m);
    };
    addLine(22, 0.14, 0, 0);
    addLine(14, 0.14, 0, 12.5);
    addLine(0.14, 12.5, -7, 6.25);
    addLine(0.14, 12.5, 7, 6.25);

    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), chalkMat);
    spot.rotation.x = -Math.PI / 2;
    spot.position.set(0, 0.02, 10.2);
    scene.add(spot);

    // 3D Goal Frame & Net
    const goalW = 520 * SCALE_X;
    const goalH = 175 * SCALE_X;
    const postMat = new THREE.MeshStandardMaterial({ color: theme.postColor, roughness: 0.25, metalness: 0.35 });
    const goalGroup = new THREE.Group();

    const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, goalH, 12), postMat);
    leftPost.position.set(-goalW / 2, goalH / 2, 0);
    leftPost.castShadow = true;
    const rightPost = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, goalH, 12), postMat);
    rightPost.position.set(goalW / 2, goalH / 2, 0);
    rightPost.castShadow = true;
    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, goalW + 0.22, 12), postMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, goalH, 0);
    crossbar.castShadow = true;
    goalGroup.add(leftPost, rightPost, crossbar);

    // Back Net Mesh
    const netMat = new THREE.MeshBasicMaterial({
      color: '#e2e8f0',
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });
    const backNet = new THREE.Mesh(new THREE.PlaneGeometry(goalW, goalH, 18, 7), netMat);
    backNet.position.set(0, goalH / 2, -2.0);
    const sideNetL = new THREE.Mesh(new THREE.PlaneGeometry(2.0, goalH, 4, 7), netMat);
    sideNetL.rotation.y = Math.PI / 2;
    sideNetL.position.set(-goalW / 2, goalH / 2, -1.0);
    const sideNetR = new THREE.Mesh(new THREE.PlaneGeometry(2.0, goalH, 4, 7), netMat);
    sideNetR.rotation.y = Math.PI / 2;
    sideNetR.position.set(goalW / 2, goalH / 2, -1.0);
    const topNet = new THREE.Mesh(new THREE.PlaneGeometry(goalW, 2.0, 18, 4), netMat);
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(0, goalH, -1.0);
    goalGroup.add(backNet, sideNetL, sideNetR, topNet);
    scene.add(goalGroup);

    // Moving Golden 2X Bonus Ring inside Goal Mouth
    const bonusRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.075, 10, 24),
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#eab308',
        emissiveIntensity: 1.4,
        roughness: 0.2,
      }),
    );
    bonusRing.position.set(toGoalX(330), toGoalY(195), -0.15);
    scene.add(bonusRing);

    // 3D Aim Reticle inside Goal Mouth
    const aimReticleMat = new THREE.MeshBasicMaterial({ color: roster[0].color });
    const aimReticle = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 8, 22), aimReticleMat);
    aimReticle.position.set(0, 1.5, 0.05);
    scene.add(aimReticle);

    // Articulated 3D Goalkeeper with Gloves
    const keeper = createCompositeCharacter('#f43f5e', { withGloves: true });
    keeper.group.position.set(0, 0, 0.25);
    keeper.group.add(createContactShadow(0.65, 0.45, shadowTex));
    scene.add(keeper.group);

    // Textured 3D Soccer Ball + Ground Shadow
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 22, 18),
      new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.35, metalness: 0.05 }),
    );
    ballMesh.castShadow = true;
    ballMesh.position.set(0, 0.28, 10.2);
    scene.add(ballMesh);

    const ballShadow = createContactShadow(0.38, 0.48, shadowTex);
    ballShadow.position.set(0, 0.02, 10.2);
    scene.add(ballShadow);

    const particles = createParticlePool(scene, 80);

    callbacksRef.current.onSyncTurn(roster[0].id, simRef.current.scores);

    camera.position.set(0, 3.85, 17.8);
    camera.lookAt(0, 1.25, 0);

    studio.startLoop((dt) => {
      const sim = simRef.current;

      sim.targetZoneX += sim.targetDir * 110 * dt;
      if (sim.targetZoneX > 700) {
        sim.targetZoneX = 700;
        sim.targetDir = -1;
      } else if (sim.targetZoneX < 300) {
        sim.targetZoneX = 300;
        sim.targetDir = 1;
      }
      bonusRing.position.set(toGoalX(sim.targetZoneX), toGoalY(195), -0.15);
      bonusRing.rotation.z += dt * 1.4;

      if (sim.phase === 'kicking') {
        const b = sim.ball;
        b.t = Math.min(1, b.t + dt / b.dur);
        const ease = 1 - Math.pow(1 - b.t, 2);
        const arcCurve = Math.sin(b.t * Math.PI) * b.curve;
        b.x = b.startX + (b.endX - b.startX) * ease + arcCurve;
        b.y = b.startY + (b.endY - b.startY) * ease - Math.sin(b.t * Math.PI) * 55;
        b.scale = 1 - 0.45 * ease;

        sim.keeperX += (sim.keeperTargetX - sim.keeperX) * Math.min(1, dt * 8);

        if (b.t >= 1) {
          sim.phase = 'result';
          sim.resultTimer = 1.5;
          const kicker = roster[sim.kickerIdx];
          const keeperSaved = Math.abs(b.x - sim.keeperX) < 62 && b.y > 175;
          const hitBonus = Math.hypot(b.x - sim.targetZoneX, b.y - 195) < 42;

          if (keeperSaved) {
            sim.bannerText = 'DITEPIS KIPER!';
            soundEngine.playWrong();
            particles.burst(toGoalX(sim.keeperX), 1.4, 0.25, '#f43f5e', 14, 5.5);
            if (sim.keeperId && roster.length > 1) {
              sim.scores[sim.keeperId] += 120;
              sim.saves[sim.keeperId] += 1;
              callbacksRef.current.onTriggerHaptic(sim.keeperId, [50, 30, 80]);
            }
          } else {
            const pts = hitBonus ? 300 : 150;
            sim.scores[kicker.id] += pts;
            sim.goals[kicker.id] += 1;
            sim.bannerText = hitBonus ? `GOL SUPER POJOK! +${pts}` : `GOOOL! +${pts}`;
            soundEngine.playStrike();
            particles.burst(toGoalX(b.x), toGoalY(b.y), -0.4, '#fde047', 24, 7.5);
            if (kicker.id !== 'solo') {
              callbacksRef.current.onTriggerHaptic(kicker.id, [70, 40, 120]);
            }
          }
          setHud((prev) => ({
            ...prev,
            bannerText: sim.bannerText,
            scores: { ...sim.scores },
          }));
        }
      } else if (sim.phase === 'result') {
        sim.resultTimer -= dt;
        if (sim.resultTimer <= 0) {
          sim.ball.x = 500;
          sim.ball.y = 515;
          sim.ball.scale = 1;
          sim.ball.t = 0;
          sim.keeperX = 500;
          sim.keeperTargetX = 500;
          sim.keeperDive = 0;

          if (sim.kickerIdx + 1 < roster.length) {
            sim.kickerIdx += 1;
            sim.keeperId = roster[(sim.kickerIdx + 1) % roster.length]?.id ?? null;
            sim.phase = 'aiming';
            sim.bannerText = `Giliran ${roster[sim.kickerIdx].nickname}`;
          } else if (sim.round < TOTAL_ROUNDS) {
            sim.round += 1;
            sim.kickerIdx = 0;
            sim.keeperId = roster.length > 1 ? roster[1].id : null;
            sim.phase = 'aiming';
            sim.bannerText = `Tendangan ${sim.round}/${TOTAL_ROUNDS}`;
          } else {
            sim.phase = 'done';
            const finalScores: Record<string, { score: number; stats?: Record<string, number> }> = {};
            roster.forEach((p) => {
              finalScores[p.id] = {
                score: sim.scores[p.id],
                stats: { goals: sim.goals[p.id], saves: sim.saves[p.id] },
              };
            });
            callbacksRef.current.onFinishGame(finalScores);
          }

          if (sim.phase !== 'done') {
            const cur = roster[sim.kickerIdx];
            aimReticleMat.color.set(cur.color);
            callbacksRef.current.onSyncTurn(cur.id, sim.scores);
            setHud({
              round: sim.round,
              activePlayerName: cur.nickname,
              activePlayerColor: cur.color,
              bannerText: sim.bannerText,
              scores: { ...sim.scores },
            });
          }
        }
      }

      // Sync Goalkeeper 3D Position & Dive Tilt
      const kx = toGoalX(sim.keeperX);
      const diveDelta = sim.keeperTargetX - 500;
      const targetTilt = sim.phase === 'kicking' || sim.phase === 'result' ? -(diveDelta / 165) * 0.65 : 0;
      keeper.group.position.set(kx, Math.abs(targetTilt) * 0.35, 0.25);
      keeper.group.rotation.z = THREE.MathUtils.damp(keeper.group.rotation.z, targetTilt, 10, dt);

      // Sync Aim Reticle
      aimReticle.visible = sim.phase === 'aiming';
      if (aimReticle.visible) {
        aimReticle.position.set(
          toGoalX(500 + sim.aimX * 235),
          toGoalY(305 - sim.aimY * 135),
          0.08,
        );
      }

      // Sync 3D Ball Flight
      const bProgress = sim.phase === 'aiming' ? 0 : sim.ball.t;
      const ballWorldX = toGoalX(sim.ball.x);
      const ballWorldZ = 10.2 * (1 - bProgress) - 0.6 * bProgress;
      const targetEndHeight = toGoalY(sim.ball.endY);
      const ballWorldY =
        sim.phase === 'aiming'
          ? 0.28
          : 0.28 + (targetEndHeight - 0.28) * bProgress + Math.sin(bProgress * Math.PI) * 1.15;

      ballMesh.position.set(ballWorldX, ballWorldY, ballWorldZ);
      if (sim.phase === 'kicking') {
        ballMesh.rotation.x -= dt * 16;
        ballMesh.rotation.y += sim.ball.curve * dt * 0.08;
      }
      ballShadow.position.set(ballWorldX, 0.02, ballWorldZ);
      ballShadow.scale.setScalar(Math.max(0.4, 1 - (ballWorldY - 0.28) * 0.16));

      particles.update(dt);
    });

    return () => {
      studio.dispose();
    };
  }, [mapId]);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-4 left-4 flex items-center gap-3 bg-[#12192E]/90 border border-slate-700/80 rounded-xl px-4 py-2.5">
        <span
          className="w-3.5 h-3.5 rounded-full shrink-0"
          style={{ backgroundColor: hud.activePlayerColor }}
        />
        <div>
          <div className="text-xs text-slate-400">
            Penalti {hud.round}/{TOTAL_ROUNDS}
          </div>
          <div className="font-display font-bold text-base text-white">
            Penendang: {hud.activePlayerName}
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute top-4 right-52 flex items-center gap-2">
        {roster.map((p) => (
          <div
            key={p.id}
            className="bg-[#12192E]/90 border border-slate-700/80 rounded-xl px-3.5 py-2 text-right"
          >
            <div className="text-xs font-medium text-slate-300 truncate max-w-[90px]">
              {p.nickname}
            </div>
            <div className="font-mono text-lg font-bold text-white tabular-nums">
              {hud.scores[p.id] ?? 0}
            </div>
          </div>
        ))}
      </div>

      {hud.bannerText && (
        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 bg-[#0B1020]/85 border border-amber-400/40 rounded-xl px-5 py-1.5 font-display text-lg font-extrabold text-amber-300">
          {hud.bannerText}
        </div>
      )}

      {players.length === 0 && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 bg-[#12192E]/90 border border-slate-700 rounded-xl px-4 py-2 text-xs text-slate-300">
          Mode Latihan Solo: Panah bidik sudut gawang · Spasi tendang
        </div>
      )}
    </div>
  );
}
