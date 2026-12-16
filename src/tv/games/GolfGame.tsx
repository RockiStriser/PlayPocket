import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Player, SensorEventPayload } from '../../shared/types';
import { soundEngine } from '../../utils/sound';
import {
  createContactShadow,
  createParticlePool,
  createPineTreeInstanced,
  createRadialShadowTexture,
  createStudioScene,
  createTurfTexture,
} from '../three/threeHelpers';

interface GolfGameProps {
  players: Player[];
  latestSensorEvent: SensorEventPayload | null;
  onSyncTurn: (activePlayerId: string | null, scores: Record<string, number>) => void;
  onFinishGame: (finalScores: Record<string, { score: number; stats?: Record<string, number> }>) => void;
  onTriggerHaptic: (playerId: string, pattern: number | number[]) => void;
}

interface GolfCourseHole {
  par: number;
  tee: { x: number; y: number };
  cup: { x: number; y: number };
  bunkers: { x: number; y: number; rx: number; ry: number }[];
  walls: { x: number; y: number; w: number; h: number }[];
  windX: number;
}

const HOLES: GolfCourseHole[] = [
  {
    par: 2,
    tee: { x: 500, y: 515 },
    cup: { x: 500, y: 120 },
    bunkers: [{ x: 365, y: 270, rx: 68, ry: 42 }],
    walls: [{ x: 420, y: 340, w: 160, h: 16 }],
    windX: 0,
  },
  {
    par: 3,
    tee: { x: 250, y: 505 },
    cup: { x: 750, y: 135 },
    bunkers: [
      { x: 510, y: 310, rx: 75, ry: 48 },
      { x: 640, y: 195, rx: 52, ry: 34 },
    ],
    walls: [{ x: 460, y: 165, w: 18, h: 155 }],
    windX: 16,
  },
  {
    par: 3,
    tee: { x: 760, y: 510 },
    cup: { x: 250, y: 125 },
    bunkers: [{ x: 470, y: 260, rx: 85, ry: 52 }],
    walls: [
      { x: 340, y: 365, w: 190, h: 16 },
      { x: 520, y: 175, w: 180, h: 16 },
    ],
    windX: -20,
  },
];

const COURSE_SCALE = 0.04;
function gx(nx: number): number {
  return (nx - 500) * COURSE_SCALE;
}
function gz(ny: number): number {
  return (ny - 300) * COURSE_SCALE;
}

export function GolfGame({
  players,
  latestSensorEvent,
  onSyncTurn,
  onFinishGame,
  onTriggerHaptic,
}: GolfGameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const roster =
    players.length > 0
      ? players
      : [
          {
            id: 'solo',
            nickname: 'Pemain TV',
            avatar: 'fox' as const,
            color: '#22C55E',
            isLeader: true,
            ready: true,
            connected: true,
            score: 0,
            tournamentScore: 0,
            stats: {},
          },
        ];

  const [hud, setHud] = useState({
    hole: 1,
    par: HOLES[0].par,
    strokes: 0,
    activePlayerName: roster[0].nickname,
    activePlayerColor: roster[0].color,
    bannerText: 'Atur Arah & Ayun Putter!',
    scores: Object.fromEntries(roster.map((p) => [p.id, 0])) as Record<string, number>,
  });

  const simRef = useRef({
    holeIdx: 0,
    playerIdx: 0,
    aimAngle: 0,
    strokes: 0,
    phase: 'aiming' as 'aiming' | 'rolling' | 'holed' | 'done',
    holedTimer: 0,
    bannerText: 'Atur Arah & Ayun Putter!',
    ball: { x: HOLES[0].tee.x, y: HOLES[0].tee.y, vx: 0, vy: 0 },
    scores: Object.fromEntries(roster.map((p) => [p.id, 0])) as Record<string, number>,
    holeInOnes: Object.fromEntries(roster.map((p) => [p.id, 0])) as Record<string, number>,
    holeDirty: true,
  });

  const callbacksRef = useRef({ onSyncTurn, onFinishGame, onTriggerHaptic });
  callbacksRef.current = { onSyncTurn, onFinishGame, onTriggerHaptic };

  const strikeBall = (aimAngleDeg: number, power: number) => {
    const sim = simRef.current;
    if (sim.phase !== 'aiming') return;
    const hole = HOLES[sim.holeIdx];
    const baseAngle = Math.atan2(hole.cup.y - sim.ball.y, hole.cup.x - sim.ball.x);
    const rad = baseAngle + (aimAngleDeg * Math.PI) / 180;
    const speed = 190 + power * 520;
    sim.ball.vx = Math.cos(rad) * speed;
    sim.ball.vy = Math.sin(rad) * speed;
    sim.strokes += 1;
    sim.phase = 'rolling';
    sim.bannerText = '';
    soundEngine.playGolfPutt();

    const active = roster[sim.playerIdx];
    if (active && active.id !== 'solo') {
      callbacksRef.current.onTriggerHaptic(active.id, 45);
    }
    setHud((prev) => ({ ...prev, strokes: sim.strokes, bannerText: '' }));
  };

  useEffect(() => {
    if (!latestSensorEvent) return;
    const sim = simRef.current;
    const active = roster[sim.playerIdx];
    if (!active || latestSensorEvent.playerId !== active.id) return;

    if (latestSensorEvent.type === 'golf_aim' && sim.phase === 'aiming') {
      sim.aimAngle = Math.max(-75, Math.min(75, latestSensorEvent.aimAngle ?? 0));
    } else if (latestSensorEvent.type === 'golf_swing' && sim.phase === 'aiming') {
      strikeBall(latestSensorEvent.aimAngle ?? sim.aimAngle, latestSensorEvent.power ?? 0.68);
    }
  }, [latestSensorEvent]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const sim = simRef.current;
      if (sim.phase !== 'aiming') return;
      if (e.key === 'ArrowLeft' || e.key === 'a') sim.aimAngle = Math.max(-75, sim.aimAngle - 5);
      else if (e.key === 'ArrowRight' || e.key === 'd') sim.aimAngle = Math.min(75, sim.aimAngle + 5);
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        strikeBall(sim.aimAngle, 0.7);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const studio = createStudioScene(mount, {
      fov: 46,
      bgColor: 0x0f2e24,
      fogNear: 38,
      fogFar: 115,
      exposure: 1.15,
      testId: 'golf-canvas',
    });
    const { scene, camera, maxAnisotropy } = studio;

    const hemi = new THREE.HemisphereLight(0xfde68a, 0x064e3b, 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff3d1, 1.9);
    sun.position.set(16, 26, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -24;
    sun.shadow.camera.right = 24;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const shadowTex = createRadialShadowTexture();
    const fairwayTex = createTurfTexture(maxAnisotropy, '#15803d', '#16a34a', 10, 1, 2);

    // Outer Parkland Rough Terrain
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({ color: '#064e3b', roughness: 0.94 }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.06;
    outerGround.receiveShadow = true;
    scene.add(outerGround);

    // Fairway Lawn Base (30.8m x 20.4m)
    const fairway = new THREE.Mesh(
      new THREE.BoxGeometry(30.8, 0.16, 20.4),
      new THREE.MeshStandardMaterial({ map: fairwayTex, roughness: 0.8 }),
    );
    fairway.position.y = -0.08;
    fairway.receiveShadow = true;
    scene.add(fairway);

    // Fairway Border Rails (Beveled Wooden Trim around Course Perimeter)
    const borderMat = new THREE.MeshStandardMaterial({ color: '#a7f3d0', roughness: 0.5 });
    for (const [bw, bl, bx, bz] of [
      [31.2, 0.35, 0, -10.3],
      [31.2, 0.35, 0, 10.3],
      [0.35, 20.9, -15.5, 0],
      [0.35, 20.9, 15.5, 0],
    ]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.28, bl), borderMat);
      rail.position.set(bx, 0.12, bz);
      rail.castShadow = true;
      scene.add(rail);
    }

    // Perimeter Pine Grove
    const treeSpots: { x: number; y: number; z: number; scale?: number }[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      treeSpots.push({
        x: Math.cos(a) * 23,
        y: -0.05,
        z: Math.sin(a) * 16,
        scale: 1.0 + (i % 3) * 0.25,
      });
    }
    createPineTreeInstanced(scene, treeSpots);

    // Dynamic Hole Container (Putting Green, Bunkers, Wooden Bumpers, Cup & Flag)
    const holeGroup = new THREE.Group();
    scene.add(holeGroup);

    const flagCloth = new THREE.Group();

    const rebuildHoleGeometry = (hole: GolfCourseHole) => {
      while (holeGroup.children.length > 0) {
        const child = holeGroup.children[0];
        holeGroup.remove(child);
      }

      // Putting Green Circle
      const green = new THREE.Mesh(
        new THREE.CylinderGeometry(3.0, 3.05, 0.04, 28),
        new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.72 }),
      );
      green.position.set(gx(hole.cup.x), 0.015, gz(hole.cup.y));
      green.receiveShadow = true;
      holeGroup.add(green);

      // Cup Hole + White Rim Collar
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.52, 0.52, 0.06, 20),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 }),
      );
      cup.position.set(gx(hole.cup.x), 0.025, gz(hole.cup.y));
      holeGroup.add(cup);

      const cupRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.52, 0.04, 8, 22),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 }),
      );
      cupRim.rotation.x = Math.PI / 2;
      cupRim.position.set(gx(hole.cup.x), 0.045, gz(hole.cup.y));
      holeGroup.add(cupRim);

      // Flagstick + Fluttering Triangular Pennant
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.045, 2.7, 10),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.25, metalness: 0.4 }),
      );
      pole.position.set(gx(hole.cup.x), 1.35, gz(hole.cup.y));
      pole.castShadow = true;
      holeGroup.add(pole);

      while (flagCloth.children.length > 0) flagCloth.remove(flagCloth.children[0]);
      const pennant = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.95, 3),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.65 }),
      );
      pennant.rotation.z = -Math.PI / 2;
      pennant.scale.set(1, 1, 0.15);
      pennant.position.set(0.46, 0, 0);
      flagCloth.add(pennant);
      flagCloth.position.set(gx(hole.cup.x), 2.38, gz(hole.cup.y));
      holeGroup.add(flagCloth);

      // Sand Bunkers
      const sandMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.92 });
      const sandRimMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.88 });
      for (const s of hole.bunkers) {
        const bunker = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.04, 24), sandMat);
        bunker.scale.set(s.rx * COURSE_SCALE, 1, s.ry * COURSE_SCALE);
        bunker.position.set(gx(s.x), 0.015, gz(s.y));
        bunker.receiveShadow = true;
        holeGroup.add(bunker);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 24), sandRimMat);
        rim.rotation.x = Math.PI / 2;
        rim.scale.set(s.rx * COURSE_SCALE, s.ry * COURSE_SCALE, 1);
        rim.position.set(gx(s.x), 0.03, gz(s.y));
        holeGroup.add(rim);
      }

      // Beveled Wooden Wall Bumpers
      const wallMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.68 });
      const capMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.45 });
      for (const wall of hole.walls) {
        const w = wall.w * COURSE_SCALE;
        const l = wall.h * COURSE_SCALE;
        const cx = gx(wall.x + wall.w / 2);
        const cz = gz(wall.y + wall.h / 2);
        const block = new THREE.Mesh(new THREE.BoxGeometry(w, 0.52, l), wallMat);
        block.position.set(cx, 0.26, cz);
        block.castShadow = true;
        block.receiveShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.08, l + 0.06), capMat);
        cap.position.set(cx, 0.54, cz);
        holeGroup.add(block, cap);
      }
    };

    // 3D Golf Ball + Player Accent Ring + Contact Shadow
    const ballGroup = new THREE.Group();
    const ballR = 0.26;
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(ballR, 18, 16),
      new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.18, clearcoat: 1.0 }),
    );
    ballMesh.position.y = ballR;
    ballMesh.castShadow = true;
    const ballStripeMat = new THREE.MeshStandardMaterial({ color: roster[0].color, roughness: 0.35 });
    const ballStripe = new THREE.Mesh(new THREE.TorusGeometry(ballR * 0.96, 0.035, 8, 18), ballStripeMat);
    ballStripe.position.y = ballR;
    ballGroup.add(ballMesh, ballStripe, createContactShadow(0.36, 0.45, shadowTex));
    scene.add(ballGroup);

    // Dotted 3D Aim Line
    const aimDotGeo = new THREE.SphereGeometry(0.09, 10, 8);
    const aimDotMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    const aimDots = new THREE.InstancedMesh(aimDotGeo, aimDotMat, 10);
    aimDots.frustumCulled = false;
    scene.add(aimDots);
    const aimDummy = new THREE.Object3D();

    const particles = createParticlePool(scene, 70);

    callbacksRef.current.onSyncTurn(roster[0].id, simRef.current.scores);

    camera.position.set(0, 14, 17);
    camera.lookAt(0, 0, 0);
    const camPos = new THREE.Vector3(0, 14, 17);
    const camLook = new THREE.Vector3(0, 0, 0);

    studio.startLoop((dt, elapsed) => {
      const sim = simRef.current;
      const hole = HOLES[sim.holeIdx];

      if (sim.holeDirty) {
        rebuildHoleGeometry(hole);
        sim.holeDirty = false;
      }

      flagCloth.rotation.y = Math.sin(elapsed * 4.5) * 0.22 + (hole.windX > 0 ? 0.2 : hole.windX < 0 ? -0.2 : 0);

      if (sim.phase === 'rolling') {
        const b = sim.ball;
        b.vx += hole.windX * 0.65 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.x < 130) {
          b.x = 130;
          b.vx = Math.abs(b.vx) * 0.78;
        } else if (b.x > 870) {
          b.x = 870;
          b.vx = -Math.abs(b.vx) * 0.78;
        }
        if (b.y < 65) {
          b.y = 65;
          b.vy = Math.abs(b.vy) * 0.78;
        } else if (b.y > 545) {
          b.y = 545;
          b.vy = -Math.abs(b.vy) * 0.78;
        }

        for (const wall of hole.walls) {
          const nearX = Math.max(wall.x, Math.min(b.x, wall.x + wall.w));
          const nearY = Math.max(wall.y, Math.min(b.y, wall.y + wall.h));
          const dx = b.x - nearX;
          const dy = b.y - nearY;
          if (dx * dx + dy * dy < 100) {
            if (Math.abs(dx) > Math.abs(dy)) {
              b.vx *= -0.82;
              b.x += Math.sign(dx || 1) * 4;
            } else {
              b.vy *= -0.82;
              b.y += Math.sign(dy || 1) * 4;
            }
            soundEngine.playClick();
          }
        }

        let inSand = false;
        for (const s of hole.bunkers) {
          const norm = ((b.x - s.x) / s.rx) ** 2 + ((b.y - s.y) / s.ry) ** 2;
          if (norm <= 1) {
            inSand = true;
            break;
          }
        }
        const drag = inSand ? Math.pow(0.06, dt) : Math.pow(0.36, dt);
        b.vx *= drag;
        b.vy *= drag;

        const distToCup = Math.hypot(b.x - hole.cup.x, b.y - hole.cup.y);
        const speed = Math.hypot(b.vx, b.vy);
        if (distToCup < 19 && speed < 360) {
          b.x = hole.cup.x;
          b.y = hole.cup.y;
          b.vx = 0;
          b.vy = 0;
          sim.phase = 'holed';
          sim.holedTimer = 1.6;

          const active = roster[sim.playerIdx];
          const pts =
            sim.strokes === 1
              ? 400
              : sim.strokes <= hole.par
              ? 280
              : sim.strokes === hole.par + 1
              ? 180
              : 100;
          sim.scores[active.id] += pts;
          if (sim.strokes === 1) {
            sim.holeInOnes[active.id] += 1;
            sim.bannerText = `HOLE IN ONE! +${pts}`;
          } else if (sim.strokes < hole.par) {
            sim.bannerText = `BIRDIE! +${pts}`;
          } else {
            sim.bannerText = `MASUK! +${pts}`;
          }
          soundEngine.playGolfCup();
          particles.burst(gx(hole.cup.x), 0.5, gz(hole.cup.y), '#fde047', 22, 6.5);
          if (active.id !== 'solo') {
            callbacksRef.current.onTriggerHaptic(active.id, [60, 40, 100]);
          }
          setHud((prev) => ({
            ...prev,
            bannerText: sim.bannerText,
            scores: { ...sim.scores },
          }));
        } else if (speed < 12) {
          b.vx = 0;
          b.vy = 0;
          if (sim.strokes >= 6) {
            sim.phase = 'holed';
            sim.holedTimer = 1.2;
            const active = roster[sim.playerIdx];
            sim.scores[active.id] += 60;
            sim.bannerText = 'Maksimal Pukulan (+60)';
          } else {
            sim.phase = 'aiming';
            sim.aimAngle = 0;
            sim.bannerText = `Pukulan #${sim.strokes + 1}`;
          }
          setHud((prev) => ({ ...prev, bannerText: sim.bannerText, scores: { ...sim.scores } }));
        }
      } else if (sim.phase === 'holed') {
        sim.holedTimer -= dt;
        if (sim.holedTimer <= 0) {
          sim.strokes = 0;
          sim.aimAngle = 0;
          if (sim.playerIdx + 1 < roster.length) {
            sim.playerIdx += 1;
            const nextH = HOLES[sim.holeIdx];
            sim.ball = { x: nextH.tee.x, y: nextH.tee.y, vx: 0, vy: 0 };
            sim.phase = 'aiming';
            sim.bannerText = `Giliran ${roster[sim.playerIdx].nickname}`;
          } else if (sim.holeIdx + 1 < HOLES.length) {
            sim.holeIdx += 1;
            sim.playerIdx = 0;
            const nextH = HOLES[sim.holeIdx];
            sim.ball = { x: nextH.tee.x, y: nextH.tee.y, vx: 0, vy: 0 };
            sim.phase = 'aiming';
            sim.holeDirty = true;
            sim.bannerText = `Hole ${sim.holeIdx + 1} · Par ${nextH.par}`;
          } else {
            sim.phase = 'done';
            const finalScores: Record<string, { score: number; stats?: Record<string, number> }> = {};
            roster.forEach((p) => {
              finalScores[p.id] = {
                score: sim.scores[p.id],
                stats: { holeInOnes: sim.holeInOnes[p.id] },
              };
            });
            callbacksRef.current.onFinishGame(finalScores);
          }

          if (sim.phase !== 'done') {
            const cur = roster[sim.playerIdx];
            ballStripeMat.color.set(cur.color);
            callbacksRef.current.onSyncTurn(cur.id, sim.scores);
            setHud({
              hole: sim.holeIdx + 1,
              par: HOLES[sim.holeIdx].par,
              strokes: 0,
              activePlayerName: cur.nickname,
              activePlayerColor: cur.color,
              bannerText: sim.bannerText,
              scores: { ...sim.scores },
            });
          }
        }
      }

      // Sync 3D Ball & Aim Dots
      const bx = gx(sim.ball.x);
      const bz = gz(sim.ball.y);
      ballGroup.visible = sim.phase !== 'holed';
      ballGroup.position.set(bx, 0, bz);
      ballMesh.rotation.z -= sim.ball.vx * dt * 0.08;
      ballMesh.rotation.x += sim.ball.vy * dt * 0.08;

      aimDots.visible = sim.phase === 'aiming';
      if (aimDots.visible) {
        const baseAngle = Math.atan2(hole.cup.y - sim.ball.y, hole.cup.x - sim.ball.x);
        const rad = baseAngle + (sim.aimAngle * Math.PI) / 180;
        for (let k = 0; k < 10; k++) {
          const dist = 0.7 + k * 0.55;
          aimDummy.position.set(
            bx + Math.cos(rad) * dist,
            0.12,
            bz + Math.sin(rad) * dist,
          );
          aimDummy.scale.setScalar(1 - k * 0.05);
          aimDummy.updateMatrix();
          aimDots.setMatrixAt(k, aimDummy.matrix);
        }
        aimDots.instanceMatrix.needsUpdate = true;
      }

      // Smooth Damped 3D Camera Framing Fairway + Ball + Cup
      const cupX = gx(hole.cup.x);
      const cupZ = gz(hole.cup.y);
      const targetCamX = THREE.MathUtils.lerp(bx, cupX, 0.35);
      const targetCamZ = Math.max(bz + 10.5, 13.5);
      camPos.x = THREE.MathUtils.damp(camPos.x, targetCamX, 4.5, dt);
      camPos.y = THREE.MathUtils.damp(camPos.y, 13.2, 4.5, dt);
      camPos.z = THREE.MathUtils.damp(camPos.z, targetCamZ, 4.5, dt);
      camera.position.copy(camPos);
      camLook.x = THREE.MathUtils.damp(camLook.x, (bx + cupX) * 0.5, 5, dt);
      camLook.z = THREE.MathUtils.damp(camLook.z, (bz + cupZ) * 0.45, 5, dt);
      camera.lookAt(camLook);

      particles.update(dt);
    });

    return () => {
      studio.dispose();
    };
  }, []);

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
            Hole {hud.hole}/{HOLES.length} · Par {hud.par} · Pukulan {hud.strokes}
          </div>
          <div className="font-display font-bold text-base text-white">
            Giliran {hud.activePlayerName}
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
          Mode Latihan Solo: Panah Kiri/Kanan arah · Spasi pukul bola
        </div>
      )}
    </div>
  );
}
