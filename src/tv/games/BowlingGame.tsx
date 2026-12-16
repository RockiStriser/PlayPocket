import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Player, SensorEventPayload } from '../../shared/types';
import { soundEngine } from '../../utils/sound';
import {
  createContactShadow,
  createParticlePool,
  createRadialShadowTexture,
  createStudioScene,
  createWoodPlankTexture,
} from '../three/threeHelpers';

interface BowlingGameProps {
  players: Player[];
  mapId?: string;
  latestSensorEvent: SensorEventPayload | null;
  onSyncTurn: (activePlayerId: string | null, scores: Record<string, number>) => void;
  onFinishGame: (finalScores: Record<string, { score: number; stats?: Record<string, number> }>) => void;
  onTriggerHaptic: (playerId: string, pattern: number | number[]) => void;
}

interface Pin {
  id: number;
  x: number; // normalized -1..1
  y: number; // normalized 0..1 near end of lane
  standing: boolean;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  fallTilt: number;
  fallYaw: number;
}

const TOTAL_FRAMES = 3;
const LANE_WIDTH = 3.2;
const LANE_HALF = LANE_WIDTH / 2;
const LANE_LEN = 22; // z from +6 (foul/release) to -16 (pin deck)

function laneToWorldX(nx: number): number {
  return nx * LANE_HALF;
}

function laneToWorldZ(ny: number): number {
  return 5.5 - ny * 19.5;
}

function createPinRack(): Pin[] {
  const pins: Pin[] = [];
  let id = 1;
  for (let row = 0; row < 4; row++) {
    const count = row + 1;
    for (let col = 0; col < count; col++) {
      const x = (col - (count - 1) / 2) * 0.24;
      const y = 0.85 + row * 0.042;
      pins.push({
        id: id++,
        x,
        y,
        standing: true,
        vx: 0,
        vy: 0,
        angle: 0,
        vAngle: 0,
        fallTilt: 0,
        fallYaw: (Math.random() - 0.5) * 2.2,
      });
    }
  }
  return pins;
}

function createBowlingPinGroup(shadowTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.22,
    metalness: 0.05,
  });
  const neckMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    roughness: 0.28,
    metalness: 0.08,
  });

  // Sculpted LatheGeometry bowling pin profile (grounded at y=0, height ~0.82m)
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.085, 0.0),
    new THREE.Vector2(0.135, 0.22),
    new THREE.Vector2(0.11, 0.42),
    new THREE.Vector2(0.062, 0.56),
    new THREE.Vector2(0.065, 0.65),
    new THREE.Vector2(0.085, 0.74),
    new THREE.Vector2(0.055, 0.81),
    new THREE.Vector2(0.0, 0.83),
  ];
  const pinGeo = new THREE.LatheGeometry(pts, 18);
  const pinMesh = new THREE.Mesh(pinGeo, bodyMat);
  pinMesh.castShadow = true;
  pinMesh.receiveShadow = true;
  g.add(pinMesh);

  // Red collar rings on neck
  const ring1 = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.064, 0.045, 16), neckMat);
  ring1.position.y = 0.59;
  const ring2 = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.066, 0.03, 16), neckMat);
  ring2.position.y = 0.65;
  g.add(ring1, ring2);

  const shadow = createContactShadow(0.18, 0.4, shadowTex);
  g.add(shadow);
  return g;
}

export function BowlingGame({
  players,
  mapId = 'classic',
  latestSensorEvent,
  onSyncTurn,
  onFinishGame,
  onTriggerHaptic,
}: BowlingGameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const roster =
    players.length > 0
      ? players
      : [
          {
            id: 'solo',
            nickname: 'Pemain TV',
            avatar: 'fox' as const,
            color: '#F59E0B',
            isLeader: true,
            ready: true,
            connected: true,
            score: 0,
            tournamentScore: 0,
            stats: {},
          },
        ];

  const [hudState, setHudState] = useState({
    frame: 1,
    ballInFrame: 1,
    activePlayerName: roster[0].nickname,
    activePlayerColor: roster[0].color,
    bannerText: 'Arahkan & Ayunkan Bola!',
    scores: Object.fromEntries(roster.map((p) => [p.id, 0])) as Record<string, number>,
  });

  const simRef = useRef({
    frame: 1,
    playerIdx: 0,
    ballInFrame: 1,
    aimOffset: 0,
    phase: 'aiming' as 'aiming' | 'rolling' | 'settling' | 'done',
    settleTimer: 0,
    bannerText: 'Arahkan & Ayunkan Bola!',
    ball: {
      x: 0,
      y: 0.05,
      vx: 0,
      vy: 0,
      spin: 0,
      inGutter: false,
      rotX: 0,
      rotZ: 0,
    },
    pins: createPinRack(),
    pinsStandingBeforeThrow: 10,
    scores: Object.fromEntries(roster.map((p) => [p.id, 0])) as Record<string, number>,
    stats: Object.fromEntries(roster.map((p) => [p.id, { strikes: 0, gutters: 0 }])) as Record<
      string,
      { strikes: number; gutters: number }
    >,
    shakeTrauma: 0,
    pendingBursts: [] as { x: number; y: number; z: number; color: string; count: number }[],
  });

  const callbacksRef = useRef({ onSyncTurn, onFinishGame, onTriggerHaptic });
  callbacksRef.current = { onSyncTurn, onFinishGame, onTriggerHaptic };

  const launchBall = (aimOffset: number, power: number, spin: number) => {
    const sim = simRef.current;
    if (sim.phase !== 'aiming') return;
    sim.phase = 'rolling';
    sim.pinsStandingBeforeThrow = sim.pins.filter((p) => p.standing).length;
    sim.ball.x = Math.max(-0.82, Math.min(0.82, aimOffset * 0.78));
    sim.ball.y = 0.05;
    sim.ball.vx = spin * 0.14;
    sim.ball.vy = 0.65 + power * 0.58;
    sim.ball.spin = spin;
    sim.ball.inGutter = false;
    sim.bannerText = '';
    setHudState((prev) => ({ ...prev, bannerText: '' }));
    soundEngine.playBowlRelease();
    const activePlayer = roster[sim.playerIdx];
    if (activePlayer && activePlayer.id !== 'solo') {
      callbacksRef.current.onTriggerHaptic(activePlayer.id, 50);
    }
  };

  useEffect(() => {
    if (!latestSensorEvent) return;
    const sim = simRef.current;
    const activePlayer = roster[sim.playerIdx];
    if (!activePlayer || latestSensorEvent.playerId !== activePlayer.id) return;

    if (latestSensorEvent.type === 'bowling_aim' && sim.phase === 'aiming') {
      sim.aimOffset = Math.max(-1, Math.min(1, latestSensorEvent.aimOffset ?? 0));
    } else if (latestSensorEvent.type === 'bowling_throw' && sim.phase === 'aiming') {
      launchBall(
        latestSensorEvent.aimOffset ?? sim.aimOffset,
        latestSensorEvent.power ?? 0.75,
        latestSensorEvent.spin ?? 0,
      );
    }
  }, [latestSensorEvent]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const sim = simRef.current;
      if (sim.phase !== 'aiming') return;
      if (e.key === 'ArrowLeft' || e.key === 'a') {
        sim.aimOffset = Math.max(-1, sim.aimOffset - 0.12);
      } else if (e.key === 'ArrowRight' || e.key === 'd') {
        sim.aimOffset = Math.min(1, sim.aimOffset + 0.12);
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        launchBall(sim.aimOffset, 0.85, 0.08);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isCyber = mapId === 'cyber';
    const isBamboo = mapId === 'bamboo';

    const studio = createStudioScene(mount, {
      fov: 48,
      bgColor: isCyber ? 0x070312 : isBamboo ? 0x0f1a14 : 0x090d1b,
      fogNear: 20,
      fogFar: 46,
      exposure: 1.15,
      testId: 'bowling-canvas',
    });
    const { scene, camera, maxAnisotropy } = studio;

    // 3-Point Studio Alley Lighting
    const hemi = new THREE.HemisphereLight(
      isCyber ? 0xa5f3fc : isBamboo ? 0xa7f3d0 : 0x93c5fd,
      isCyber ? 0x3b0764 : 0x3b2314,
      0.8,
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(isCyber ? 0xe0f2fe : 0xfff1d6, 1.9);
    keyLight.position.set(5, 11, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 16;
    keyLight.shadow.camera.bottom = -16;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 36;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const deckLight = new THREE.PointLight(
      isCyber ? 0xc084fc : isBamboo ? 0x34d399 : 0xfef08a,
      3.8,
      18,
      1.5,
    );
    deckLight.position.set(0, 3.6, -13.2);
    scene.add(deckLight);

    const shadowTex = createRadialShadowTexture();
    const woodTex = createWoodPlankTexture(
      maxAnisotropy,
      isCyber ? '#1e1b4b' : isBamboo ? '#d6b36a' : '#e09142',
      isCyber ? '#312e81' : isBamboo ? '#8a6c2f' : '#9c521b',
      10,
      1,
      6,
    );

    // Arena Floor & Surrounding Lanes Backdrop (no empty void)
    const floorMat = new THREE.MeshStandardMaterial({
      color: isCyber ? '#09051a' : isBamboo ? '#14261c' : '#111827',
      roughness: 0.85,
      metalness: 0.1,
    });
    const arenaFloor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), floorMat);
    arenaFloor.rotation.x = -Math.PI / 2;
    arenaFloor.position.set(0, -0.04, -5);
    arenaFloor.receiveShadow = true;
    scene.add(arenaFloor);

    // Adjacent subtle decorative lanes for rich 3D bowling alley depth
    const sideLaneMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: isCyber ? 0x4c1d95 : isBamboo ? 0x6b7280 : 0x64748b,
      roughness: 0.35,
      metalness: 0.08,
    });
    for (const offsetX of [-5.4, 5.4]) {
      const sideLane = new THREE.Mesh(new THREE.BoxGeometry(LANE_WIDTH, 0.14, LANE_LEN), sideLaneMat);
      sideLane.position.set(offsetX, -0.07, -4.5);
      sideLane.receiveShadow = true;
      scene.add(sideLane);
    }

    // Main Bowling Lane
    const laneMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0xffffff,
      roughness: isCyber ? 0.14 : 0.22,
      metalness: isCyber ? 0.2 : 0.06,
    });
    const lane = new THREE.Mesh(new THREE.BoxGeometry(LANE_WIDTH, 0.18, LANE_LEN), laneMat);
    lane.position.set(0, -0.09, -4.5);
    lane.receiveShadow = true;
    scene.add(lane);

    // Foul line decal
    const foulLine = new THREE.Mesh(
      new THREE.PlaneGeometry(LANE_WIDTH, 0.09),
      new THREE.MeshStandardMaterial({
        color: isCyber ? '#22d3ee' : isBamboo ? '#f59e0b' : '#ef4444',
        emissive: isCyber ? '#0891b2' : '#000000',
        emissiveIntensity: isCyber ? 1.2 : 0,
        roughness: 0.4,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    foulLine.rotation.x = -Math.PI / 2;
    foulLine.position.set(0, 0.005, 4.9);
    scene.add(foulLine);

    // Recessed Gutters + Neon Rail Bumpers (Composite Parts)
    const gutterMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6, metalness: 0.3 });
    const railMat = new THREE.MeshStandardMaterial({
      color: isBamboo ? '#3f2e21' : '#334155',
      roughness: 0.35,
      metalness: 0.45,
    });
    for (const side of [-1, 1]) {
      const gx = side * (LANE_HALF + 0.34);
      const gutter = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, LANE_LEN), gutterMat);
      gutter.position.set(gx, -0.08, -4.5);
      gutter.receiveShadow = true;
      scene.add(gutter);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, LANE_LEN), railMat);
      rail.position.set(side * (LANE_HALF + 0.72), 0.1, -4.5);
      rail.castShadow = true;
      scene.add(rail);

      const neonHex = isCyber
        ? side < 0
          ? '#ec4899'
          : '#22d3ee'
        : isBamboo
        ? '#10b981'
        : '#38bdf8';
      const neon = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.06, LANE_LEN - 0.5),
        new THREE.MeshStandardMaterial({
          color: neonHex,
          emissive: neonHex,
          emissiveIntensity: 1.5,
          roughness: 0.2,
        }),
      );
      neon.position.set(side * (LANE_HALF + 0.6), 0.22, -4.5);
      scene.add(neon);

      if (isBamboo) {
        // Zen Bamboo Shoji Lantern Posts along outer lane edges
        for (const lz of [2, -4, -10]) {
          const post = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 1.4, 0.32),
            new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.75 }),
          );
          post.position.set(side * 2.8, 0.7, lz);
          const glow = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 0.45, 0.24),
            new THREE.MeshStandardMaterial({
              color: '#fde68a',
              emissive: '#f59e0b',
              emissiveIntensity: 1.2,
            }),
          );
          glow.position.set(side * 2.8, 1.55, lz);
          scene.add(post, glow);
        }
      }
    }

    // Pinsetter Hood, Neon Marquee & Overhead Alley Beams
    const hoodGroup = new THREE.Group();
    const hoodMat = new THREE.MeshStandardMaterial({
      color: isCyber ? '#1e1b4b' : isBamboo ? '#292524' : '#1e293b',
      roughness: 0.38,
      metalness: 0.5,
    });
    const hoodFront = new THREE.Mesh(new THREE.BoxGeometry(LANE_WIDTH + 1.4, 1.4, 1.6), hoodMat);
    hoodFront.position.set(0, 1.75, -14.8);
    const hoodBack = new THREE.Mesh(new THREE.BoxGeometry(LANE_WIDTH + 1.4, 2.5, 0.6), hoodMat);
    hoodBack.position.set(0, 1.2, -15.9);
    const trimColor = isCyber ? '#ec4899' : isBamboo ? '#fbbf24' : '#f59e0b';
    const trimBar = new THREE.Mesh(
      new THREE.BoxGeometry(LANE_WIDTH + 1.2, 0.14, 0.15),
      new THREE.MeshStandardMaterial({ color: trimColor, emissive: trimColor, emissiveIntensity: 1.3, roughness: 0.2 }),
    );
    trimBar.position.set(0, 1.2, -13.98);
    const marqueeColor = isCyber ? '#22d3ee' : isBamboo ? '#10b981' : '#38bdf8';
    const marqueeBar = new THREE.Mesh(
      new THREE.BoxGeometry(LANE_WIDTH + 0.8, 0.24, 0.15),
      new THREE.MeshStandardMaterial({ color: marqueeColor, emissive: marqueeColor, emissiveIntensity: 1.4, roughness: 0.2 }),
    );
    marqueeBar.position.set(0, 2.15, -13.98);
    hoodGroup.add(hoodFront, hoodBack, trimBar, marqueeBar);
    scene.add(hoodGroup);

    // Overhead Alley Ceiling Beams & Warm Light Strips + Side Ball Return
    const trussMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.4 });
    const stripMat = new THREE.MeshBasicMaterial({
      color: isCyber ? '#67e8f9' : isBamboo ? '#a7f3d0' : '#fde68a',
    });
    for (const bz of [0.5, -5.0, -10.5]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.25, 0.4), trussMat);
      beam.position.set(0, 4.35, bz);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.08, 0.22), stripMat);
      strip.position.set(0, 4.2, bz);
      scene.add(beam, strip);
    }
    const ballReturn = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.42, 2.4),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.45 }),
    );
    ballReturn.position.set(-2.35, 0.21, 4.2);
    scene.add(ballReturn);

    // 10 Composite 3D Pins
    const pinMeshes = simRef.current.pins.map((p) => {
      const m = createBowlingPinGroup(shadowTex);
      m.position.set(laneToWorldX(p.x), 0, laneToWorldZ(p.y));
      scene.add(m);
      return m;
    });

    // Composite 3D Bowling Ball (Clearcoat Sphere + Finger Holes + Contact Shadow)
    const ballGroup = new THREE.Group();
    const ballRadius = 0.24;
    const ballMat = new THREE.MeshPhysicalMaterial({
      color: roster[0].color,
      roughness: 0.12,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const ballCore = new THREE.Group();
    const ballSphere = new THREE.Mesh(new THREE.SphereGeometry(ballRadius, 24, 20), ballMat);
    ballSphere.castShadow = true;
    ballCore.add(ballSphere);

    const holeMat = new THREE.MeshStandardMaterial({ color: '#090d1b', roughness: 0.8 });
    for (const [hx, hy, hz] of [
      [-0.04, 0.22, 0.05],
      [0.04, 0.22, 0.05],
      [0.0, 0.225, -0.04],
    ]) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 10), holeMat);
      hole.position.set(hx, hy, hz);
      ballCore.add(hole);
    }
    ballCore.position.y = ballRadius;
    ballGroup.add(ballCore);
    const ballShadow = createContactShadow(ballRadius * 1.15, 0.48, shadowTex);
    ballGroup.add(ballShadow);
    scene.add(ballGroup);

    // Aiming Guide Markers (Instanced dotted trajectory spheres)
    const aimDotGeo = new THREE.SphereGeometry(0.045, 10, 8);
    const aimDotMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    const aimDots = new THREE.InstancedMesh(aimDotGeo, aimDotMat, 12);
    aimDots.frustumCulled = false;
    scene.add(aimDots);
    const aimDummy = new THREE.Object3D();

    const particles = createParticlePool(scene, 90);

    callbacksRef.current.onSyncTurn(roster[0].id, simRef.current.scores);

    camera.position.set(0, 2.28, 8.85);
    camera.lookAt(0, 0.45, -7.2);
    const camTarget = new THREE.Vector3(0, 0.45, -7.2);
    let camPosX = 0;
    let camPosY = 2.28;
    let camPosZ = 8.85;

    studio.startLoop((dt) => {
      const sim = simRef.current;
      const b = sim.ball;

      if (sim.phase === 'rolling') {
        b.y += b.vy * dt;
        if (!b.inGutter) {
          b.vx += b.spin * 0.36 * dt;
          b.x += b.vx * dt;
          if (Math.abs(b.x) > 0.94) {
            b.inGutter = true;
            b.x = Math.sign(b.x) * 1.07;
            b.vx = 0;
            sim.bannerText = 'Masuk Gutter!';
            setHudState((prev) => ({ ...prev, bannerText: 'Masuk Gutter!' }));
          }
        }
        b.rotX -= b.vy * 14 * dt;
        b.rotZ -= b.vx * 8 * dt;

        if (!b.inGutter && b.y >= 0.65) {
          for (let i = 0; i < sim.pins.length; i++) {
            const pin = sim.pins[i];
            if (!pin.standing) continue;
            const dx = pin.x - b.x;
            const dy = pin.y - b.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 0.22) {
              pin.standing = false;
              pin.vx = (dx / (dist || 0.01)) * 1.6 + b.vx * 0.6;
              pin.vy = 0.7 + b.vy * 0.35;
              pin.vAngle = (Math.random() - 0.5) * 14;
              sim.shakeTrauma = Math.min(1, sim.shakeTrauma + 0.35);
              soundEngine.playPinHit(1);
              particles.burst(laneToWorldX(pin.x), 0.45, laneToWorldZ(pin.y), '#fde047', 8, 5.5);
            }
          }
        }

        for (let i = 0; i < sim.pins.length; i++) {
          const p1 = sim.pins[i];
          if (p1.standing) continue;
          p1.x += p1.vx * dt;
          p1.y += p1.vy * dt;
          p1.angle += p1.vAngle * dt;
          p1.fallTilt = Math.min(Math.PI / 2, p1.fallTilt + dt * 6.5);
          p1.vx *= Math.pow(0.2, dt);
          p1.vy *= Math.pow(0.2, dt);

          for (let j = 0; j < sim.pins.length; j++) {
            const p2 = sim.pins[j];
            if (!p2.standing) continue;
            const d = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            if (d < 0.21) {
              p2.standing = false;
              p2.vx = (p2.x - p1.x) * 4 + (Math.random() - 0.5) * 0.5;
              p2.vy = 0.5;
              p2.vAngle = (Math.random() - 0.5) * 12;
              soundEngine.playPinHit(2);
              particles.burst(laneToWorldX(p2.x), 0.4, laneToWorldZ(p2.y), '#f8fafc', 5, 4.5);
            }
          }
        }

        if (b.y >= 1.04) {
          sim.phase = 'settling';
          sim.settleTimer = 1.15;
          const remaining = sim.pins.filter((p) => p.standing).length;
          const knockedThisThrow = sim.pinsStandingBeforeThrow - remaining;
          const activePlayer = roster[sim.playerIdx];

          sim.scores[activePlayer.id] += knockedThisThrow * 10;
          if (b.inGutter) {
            sim.stats[activePlayer.id].gutters += 1;
          }

          if (sim.ballInFrame === 1 && remaining === 0) {
            sim.scores[activePlayer.id] += 50;
            sim.stats[activePlayer.id].strikes += 1;
            sim.bannerText = 'STRIKE! +50 Bonus';
            soundEngine.playStrike();
            particles.burst(0, 0.8, -12, '#fde047', 24, 8);
            callbacksRef.current.onTriggerHaptic(activePlayer.id, [80, 40, 120]);
          } else if (sim.ballInFrame === 2 && remaining === 0) {
            sim.scores[activePlayer.id] += 25;
            sim.bannerText = 'SPARE! +25 Bonus';
            soundEngine.playStrike();
            particles.burst(0, 0.8, -12, '#38bdf8', 18, 7);
          } else if (knockedThisThrow > 0) {
            sim.bannerText = `${knockedThisThrow} Pin Tumbang!`;
          } else if (!b.inGutter) {
            sim.bannerText = 'Nyaris! Coba lagi';
          }
          setHudState((prev) => ({
            ...prev,
            bannerText: sim.bannerText,
            scores: { ...sim.scores },
          }));
        }
      } else if (sim.phase === 'settling') {
        sim.settleTimer -= dt;
        for (let i = 0; i < sim.pins.length; i++) {
          const p = sim.pins[i];
          if (!p.standing) {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.angle += p.vAngle * dt;
            p.fallTilt = Math.min(Math.PI / 2, p.fallTilt + dt * 6.5);
            p.vx *= Math.pow(0.15, dt);
            p.vy *= Math.pow(0.15, dt);
          }
        }

        if (sim.settleTimer <= 0) {
          const remaining = sim.pins.filter((p) => p.standing).length;
          if (sim.ballInFrame === 1 && remaining > 0) {
            sim.ballInFrame = 2;
            sim.phase = 'aiming';
            sim.bannerText = 'Lemparan ke-2!';
          } else {
            sim.ballInFrame = 1;
            sim.pins = createPinRack();
            if (sim.playerIdx + 1 < roster.length) {
              sim.playerIdx += 1;
              sim.phase = 'aiming';
              sim.bannerText = `Giliran ${roster[sim.playerIdx].nickname}!`;
            } else if (sim.frame < TOTAL_FRAMES) {
              sim.frame += 1;
              sim.playerIdx = 0;
              sim.phase = 'aiming';
              sim.bannerText = `Frame ${sim.frame}/${TOTAL_FRAMES}`;
            } else {
              sim.phase = 'done';
              const finalScores: Record<string, { score: number; stats?: Record<string, number> }> = {};
              roster.forEach((p) => {
                finalScores[p.id] = {
                  score: sim.scores[p.id],
                  stats: sim.stats[p.id],
                };
              });
              callbacksRef.current.onFinishGame(finalScores);
            }
          }

          if (sim.phase !== 'done') {
            const curP = roster[sim.playerIdx];
            ballMat.color.set(curP.color);
            callbacksRef.current.onSyncTurn(curP.id, sim.scores);
            setHudState({
              frame: sim.frame,
              ballInFrame: sim.ballInFrame,
              activePlayerName: curP.nickname,
              activePlayerColor: curP.color,
              bannerText: sim.bannerText,
              scores: { ...sim.scores },
            });
          }
        }
      }

      // Sync 3D pins
      for (let i = 0; i < sim.pins.length; i++) {
        const pin = sim.pins[i];
        const m = pinMeshes[i];
        if (!pin.standing && pin.y > 1.07) {
          m.visible = false;
        } else {
          m.visible = true;
          m.position.set(laneToWorldX(pin.x), pin.standing ? 0 : 0.08, laneToWorldZ(pin.y));
          m.rotation.set(pin.fallTilt, pin.fallYaw, pin.angle * 0.25);
        }
      }

      // Sync 3D ball
      const curBallX = sim.phase === 'aiming' ? sim.aimOffset * 0.78 : b.x;
      const curBallY = sim.phase === 'aiming' ? 0.08 : b.y;
      const worldBX = laneToWorldX(curBallX);
      const worldBZ = laneToWorldZ(curBallY);
      ballGroup.visible = sim.phase !== 'settling';
      ballGroup.position.set(worldBX, b.inGutter ? -0.05 : 0, worldBZ);
      ballCore.rotation.set(b.rotX, 0, b.rotZ);

      // Sync 3D Aiming guide dots
      aimDots.visible = sim.phase === 'aiming';
      if (aimDots.visible) {
        for (let k = 0; k < 12; k++) {
          const zStep = worldBZ - 0.8 - k * 1.1;
          aimDummy.position.set(worldBX, 0.04, zStep);
          aimDummy.scale.setScalar(1 - k * 0.04);
          aimDummy.updateMatrix();
          aimDots.setMatrixAt(k, aimDummy.matrix);
        }
        aimDots.instanceMatrix.needsUpdate = true;
      }

      // Camera smooth chase & trauma shake
      sim.shakeTrauma = Math.max(0, sim.shakeTrauma - dt * 1.8);
      const targetCamX = sim.phase === 'rolling' ? worldBX * 0.45 : worldBX * 0.25;
      const targetCamY = sim.phase === 'rolling' ? 1.85 : 2.28;
      const targetCamZ = sim.phase === 'rolling' ? Math.max(-4.5, worldBZ + 5.6) : 8.85;
      camPosX = THREE.MathUtils.damp(camPosX, targetCamX, 5.5, dt);
      camPosY = THREE.MathUtils.damp(camPosY, targetCamY, 5.5, dt);
      camPosZ = THREE.MathUtils.damp(camPosZ, targetCamZ, 4.5, dt);

      const shakeAmt = sim.shakeTrauma * sim.shakeTrauma * 0.22;
      camera.position.set(
        camPosX + (Math.random() - 0.5) * shakeAmt,
        camPosY + (Math.random() - 0.5) * shakeAmt,
        camPosZ,
      );
      camTarget.set(
        THREE.MathUtils.damp(camTarget.x, worldBX * 0.35, 6, dt),
        0.5,
        THREE.MathUtils.damp(camTarget.z, sim.phase === 'rolling' ? -11.5 : -7.2, 5, dt),
      );
      camera.lookAt(camTarget);

      particles.update(dt);
    });

    return () => {
      studio.dispose();
    };
  }, [mapId]);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />

      {/* Compact Top-Left Turn & Frame HUD */}
      <div className="pointer-events-none absolute top-4 left-4 flex items-center gap-3 bg-[#12192E]/90 border border-slate-700/80 rounded-xl px-4 py-2.5">
        <span
          className="w-3.5 h-3.5 rounded-full shrink-0"
          style={{ backgroundColor: hudState.activePlayerColor }}
        />
        <div>
          <div className="text-xs text-slate-400">
            Frame {hudState.frame}/{TOTAL_FRAMES} · Bola {hudState.ballInFrame}/2
          </div>
          <div className="font-display font-bold text-base text-white">
            Giliran {hudState.activePlayerName}
          </div>
        </div>
      </div>

      {/* Compact Top-Right Scoreboard Cluster */}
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
              {hudState.scores[p.id] ?? 0}
            </div>
          </div>
        ))}
      </div>

      {/* Center Status Callout */}
      {hudState.bannerText && (
        <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 bg-[#0B1020]/85 border border-amber-400/40 rounded-xl px-5 py-2 font-display text-xl font-extrabold text-amber-300 shadow-lg">
          {hudState.bannerText}
        </div>
      )}

      {/* Solo TV Play Hint */}
      {players.length === 0 && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 bg-[#12192E]/90 border border-slate-700 rounded-xl px-4 py-2 text-xs text-slate-300">
          Mode Latihan Solo: Tekan Panah Kiri/Kanan untuk mengarahkan · Spasi untuk melempar
        </div>
      )}
    </div>
  );
}
