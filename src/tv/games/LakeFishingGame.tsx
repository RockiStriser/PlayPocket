import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { updateFishingTension } from '../../shared/gameLogic';
import type { Player, SensorEventPayload } from '../../shared/types';
import { soundEngine } from '../../utils/sound';
import {
  createCompositeCharacter,
  createParticlePool,
  createPineTreeInstanced,
  createStudioScene,
  createWoodPlankTexture,
} from '../three/threeHelpers';

interface LakeFishingGameProps {
  players: Player[];
  mapId?: string;
  latestSensorEvent: SensorEventPayload | null;
  onFinishGame: (finalScores: Record<string, { score: number; stats?: Record<string, number> }>) => void;
  onTriggerHaptic: (playerId: string, pattern: number | number[]) => void;
  onFishingBite: (playerId: string, biting: boolean) => void;
}

interface FisherState {
  id: string;
  name: string;
  color: string;
  phase: 'idle' | 'waiting' | 'biting' | 'reeling';
  waitTimer: number;
  biteTimeout: number;
  tension: number;
  progress: number;
  isReeling: boolean;
  reelingHoldTimer: number;
  fishPull: number;
  fishName: string;
  fishWeight: number;
  score: number;
  biggestKg: number;
  banner: string;
  bannerTimer: number;
  catchLeapTimer: number;
}

const FISH_SPECIES = [
  { name: 'Ikan Mas', minKg: 1.2, maxKg: 3.5, pull: 0.35, pts: 120 },
  { name: 'Gurame Jumbo', minKg: 2.5, maxKg: 5.5, pull: 0.52, pts: 200 },
  { name: 'Kakap Perak', minKg: 4.0, maxKg: 8.0, pull: 0.68, pts: 320 },
  { name: 'Lele Raksasa', minKg: 7.5, maxKg: 14.0, pull: 0.85, pts: 500 },
];

const MATCH_SECONDS = 45;

function createFishGroup(colorHex: string, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.2 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32 * scale, 12, 10), bodyMat);
  body.scale.set(1.9, 0.72, 0.58);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24 * scale, 0.42 * scale, 4), bodyMat);
  tail.rotation.z = -Math.PI / 2;
  tail.position.x = -0.68 * scale;
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.14 * scale, 0.25 * scale, 3), bodyMat);
  dorsal.position.set(-0.05 * scale, 0.26 * scale, 0);
  g.add(body, tail, dorsal);
  return g;
}

export function LakeFishingGame({
  players,
  mapId = 'sunset',
  latestSensorEvent,
  onFinishGame,
  onTriggerHaptic,
  onFishingBite,
}: LakeFishingGameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const roster =
    players.length > 0
      ? players.slice(0, 4)
      : [
          {
            id: 'solo',
            nickname: 'Pemain TV',
            avatar: 'fox' as const,
            color: '#38BDF8',
            isLeader: true,
            ready: true,
            connected: true,
            score: 0,
            tournamentScore: 0,
            stats: {},
          },
        ];

  const [timeLeft, setTimeLeft] = useState(MATCH_SECONDS);
  const [hudFishers, setHudFishers] = useState(
    roster.map((p) => ({
      id: p.id,
      name: p.nickname,
      color: p.color,
      phase: 'idle' as FisherState['phase'],
      score: 0,
      progress: 0,
      tension: 0,
      banner: 'Lempar Kail!',
    })),
  );

  const simRef = useRef({
    timeLeft: MATCH_SECONDS,
    done: false,
    fishers: roster.map((p): FisherState => ({
      id: p.id,
      name: p.nickname,
      color: p.color,
      phase: 'idle',
      waitTimer: 0,
      biteTimeout: 0,
      tension: 0,
      progress: 0,
      isReeling: false,
      reelingHoldTimer: 0,
      fishPull: 0.4,
      fishName: '',
      fishWeight: 0,
      score: 0,
      biggestKg: 0,
      banner: 'Lempar Kail!',
      bannerTimer: 2,
      catchLeapTimer: 0,
    })),
    swimmingFish: Array.from({ length: 10 }, (_, i) => ({
      x: -18 + (i % 5) * 9,
      z: -3 - Math.floor(i / 5) * 7,
      vx: (i % 2 === 0 ? 1 : -1) * (1.8 + (i % 4) * 0.7),
      scale: 0.7 + (i % 3) * 0.28,
    })),
  });

  const callbacksRef = useRef({ onFinishGame, onTriggerHaptic, onFishingBite });
  callbacksRef.current = { onFinishGame, onTriggerHaptic, onFishingBite };

  const triggerCast = (fisher: FisherState) => {
    if (fisher.phase !== 'idle') return;
    fisher.phase = 'waiting';
    fisher.waitTimer = 1.6 + Math.random() * 2.4;
    fisher.tension = 0;
    fisher.progress = 0;
    fisher.banner = 'Menunggu ikan...';
    fisher.bannerTimer = 1.2;
    soundEngine.playSplash();
  };

  const triggerYank = (fisher: FisherState) => {
    if (fisher.phase !== 'biting') return;
    const spec = FISH_SPECIES[Math.floor(Math.random() * FISH_SPECIES.length)];
    fisher.phase = 'reeling';
    fisher.fishName = spec.name;
    fisher.fishWeight = Number((spec.minKg + Math.random() * (spec.maxKg - spec.minKg)).toFixed(1));
    fisher.fishPull = spec.pull;
    fisher.tension = 28;
    fisher.progress = 15;
    fisher.banner = `${spec.name} Menyambar! Gulung!`;
    fisher.bannerTimer = 1.5;
    if (fisher.id !== 'solo') {
      callbacksRef.current.onFishingBite(fisher.id, false);
    }
    soundEngine.playRacketHit(true);
  };

  useEffect(() => {
    if (!latestSensorEvent) return;
    const fisher = simRef.current.fishers.find((f) => f.id === latestSensorEvent.playerId);
    if (!fisher) return;

    if (latestSensorEvent.type === 'fishing_cast') {
      triggerCast(fisher);
    } else if (latestSensorEvent.type === 'fishing_yank') {
      triggerYank(fisher);
    } else if (latestSensorEvent.type === 'fishing_reel') {
      fisher.isReeling = Boolean(latestSensorEvent.reeling);
      if (fisher.isReeling) {
        fisher.reelingHoldTimer = 0.25;
      }
    }
  }, [latestSensorEvent]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        const f = simRef.current.fishers[0];
        if (!f) return;
        if (f.phase === 'idle') triggerCast(f);
        else if (f.phase === 'biting') triggerYank(f);
        else if (f.phase === 'reeling') {
          f.isReeling = true;
          f.reelingHoldTimer = 0.25;
        }
      }
    };
    window.addEventListener('keydown', onDown);
    return () => window.removeEventListener('keydown', onDown);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isMist = mapId === 'mist';
    const isSakura = mapId === 'sakura';

    const studio = createStudioScene(mount, {
      fov: 48,
      bgColor: isMist ? 0x334155 : isSakura ? 0x1e1b4b : 0x1e3a5f,
      fogNear: isMist ? 20 : 28,
      fogFar: isMist ? 72 : 92,
      exposure: 1.12,
      testId: 'fishing-canvas',
    });
    const { scene, camera, maxAnisotropy } = studio;

    const hemi = new THREE.HemisphereLight(
      isMist ? 0xe2e8f0 : isSakura ? 0xfbcfe8 : 0xfde68a,
      isMist ? 0x0f172a : isSakura ? 0x1e1b4b : 0x0c4a6e,
      0.85,
    );
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(
      isMist ? 0xe2e8f0 : isSakura ? 0xf9a8d4 : 0xffedd5,
      1.85,
    );
    sunLight.position.set(12, 16, -24);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.left = -20;
    sunLight.shadow.camera.right = 20;
    sunLight.shadow.camera.top = 20;
    sunLight.shadow.camera.bottom = -20;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    // Sun or Full Moon Disc
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 20, 16),
      new THREE.MeshBasicMaterial({
        color: isMist ? '#e2e8f0' : isSakura ? '#fef08a' : '#fbbf24',
      }),
    );
    sunDisc.position.set(8, 12, -74);
    scene.add(sunDisc);

    // Animated Lake Surface
    const waterGeo = new THREE.PlaneGeometry(140, 100, 28, 20);
    waterGeo.rotateX(-Math.PI / 2);
    const waterBaseY = new Float32Array(waterGeo.attributes.position.count);
    for (let i = 0; i < waterBaseY.length; i++) {
      waterBaseY[i] = waterGeo.attributes.position.getY(i);
    }
    const waterMat = new THREE.MeshStandardMaterial({
      color: isMist ? '#0369a1' : isSakura ? '#0d9488' : '#0284c7',
      roughness: 0.18,
      metalness: 0.35,
      transparent: true,
      opacity: 0.86,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.set(0, 0, -24);
    water.receiveShadow = true;
    scene.add(water);

    // Lakebed beneath translucent water
    const lakeBed = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 100),
      new THREE.MeshStandardMaterial({
        color: isSakura ? '#042f2e' : '#082f49',
        roughness: 0.95,
      }),
    );
    lakeBed.rotation.x = -Math.PI / 2;
    lakeBed.position.set(0, -1.8, -24);
    scene.add(lakeBed);

    // Far Shoreline & Map-Specific Shoreline Flora / Cliffs
    const shore = new THREE.Mesh(
      new THREE.BoxGeometry(140, 2.5, 18),
      new THREE.MeshStandardMaterial({
        color: isMist ? '#334155' : isSakura ? '#1e293b' : '#14532d',
        roughness: 0.92,
      }),
    );
    shore.position.set(0, 0.5, -44);
    scene.add(shore);

    if (isMist) {
      const cliffMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 });
      for (let i = -8; i <= 8; i++) {
        const h = 4 + (Math.abs(i * 3) % 5) * 1.8;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(3.2, h, 6), cliffMat);
        spire.position.set(i * 5.2, 1.2 + h / 2, -41 - (Math.abs(i) % 3) * 2.2);
        scene.add(spire);
      }
    } else if (isSakura) {
      const trunkMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.9 });
      const blossomMat = new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.8 });
      for (let i = -8; i <= 8; i++) {
        const tx = i * 5.0 + (i % 2);
        const tz = -39 - (Math.abs(i) % 3) * 2.2;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.4, 7), trunkMat);
        trunk.position.set(tx, 2.2, tz);
        const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.75, 10, 8), blossomMat);
        canopy.scale.set(1.25, 0.85, 1.15);
        canopy.position.set(tx, 3.8, tz);
        scene.add(trunk, canopy);
      }
    } else {
      const trees: { x: number; y: number; z: number; scale?: number }[] = [];
      for (let i = -10; i <= 10; i++) {
        trees.push({ x: i * 4.2 + (i % 2) * 1.1, y: 1.5, z: -40 - (i % 3) * 2.5, scale: 1.2 + (Math.abs(i) % 3) * 0.35 });
      }
      createPineTreeInstanced(scene, trees);
    }

    // Composite 3D Wooden Dock in Foreground
    const dockTex = createWoodPlankTexture(
      maxAnisotropy,
      isMist ? '#475569' : isSakura ? '#5c2810' : '#92400e',
      isMist ? '#1e293b' : '#451a03',
      10,
      4,
      1,
    );
    const dockGroup = new THREE.Group();
    const dockDeck = new THREE.Mesh(
      new THREE.BoxGeometry(24, 0.35, 5.2),
      new THREE.MeshStandardMaterial({ map: dockTex, roughness: 0.82 }),
    );
    dockDeck.position.set(0, 0.85, 6.2);
    dockDeck.receiveShadow = true;
    dockDeck.castShadow = true;
    dockGroup.add(dockDeck);

    const pilingMat = new THREE.MeshStandardMaterial({
      color: isMist ? '#334155' : '#451a03',
      roughness: 0.9,
    });
    for (const px of [-10, -5, 0, 5, 10]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 3.2, 10), pilingMat);
      post.position.set(px, 0.2, 3.8);
      post.castShadow = true;
      dockGroup.add(post);

      if (isSakura && Math.abs(px) === 10) {
        const lantern = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 0.55, 0.45),
          new THREE.MeshStandardMaterial({
            color: '#fde68a',
            emissive: '#f59e0b',
            emissiveIntensity: 1.4,
          }),
        );
        lantern.position.set(px, 2.05, 3.8);
        dockGroup.add(lantern);
      }
    }
    scene.add(dockGroup);

    // Swimming 3D Fish
    const swimMeshes = simRef.current.swimmingFish.map((sf) => {
      const m = createFishGroup('#38bdf8', sf.scale);
      m.position.set(sf.x, -0.55, sf.z);
      scene.add(m);
      return m;
    });

    // Per-Player Angler Station (Character + Bending Rod + Line + Bobber + Bite Ring + Caught Leaping Fish)
    const count = simRef.current.fishers.length;
    const spacing = Math.min(5.2, 18 / Math.max(1, count));
    const startX = -((count - 1) * spacing) / 2;

    const stations = simRef.current.fishers.map((f, idx) => {
      const sx = startX + idx * spacing;
      const char = createCompositeCharacter(f.color);
      char.group.position.set(sx, 1.02, 5.4);
      char.group.rotation.y = Math.PI; // face lake (-Z)
      scene.add(char.group);

      const rodPivot = new THREE.Group();
      rodPivot.position.set(sx + 0.36, 2.0, 5.1);
      const rodMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.06, 3.4, 8),
        new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.35, metalness: 0.25 }),
      );
      rodMesh.rotation.x = -Math.PI * 0.32;
      rodMesh.position.set(0, 0.8, -1.2);
      rodPivot.add(rodMesh);
      scene.add(rodPivot);

      // 3D Bobber
      const bobberGroup = new THREE.Group();
      const bTop = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.2 }),
      );
      const bBot = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 12, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2 }),
      );
      bobberGroup.add(bTop, bBot);
      bobberGroup.position.set(sx, 0.05, -2.5);
      scene.add(bobberGroup);

      // Bite Alert Ring
      const biteRing = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.68, 24),
        new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide }),
      );
      biteRing.rotation.x = -Math.PI / 2;
      biteRing.position.set(sx, 0.06, -2.5);
      biteRing.visible = false;
      scene.add(biteRing);

      // Fishing Line
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(sx + 0.36, 3.5, 2.6),
        new THREE.Vector3(sx, 0.1, -2.5),
      ]);
      const line = new THREE.Line(
        lineGeo,
        new THREE.LineBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.75 }),
      );
      scene.add(line);

      // Leaping Catch Fish
      const leapFish = createFishGroup('#fbbf24', 1.15);
      leapFish.visible = false;
      scene.add(leapFish);

      return { sx, rodPivot, bobberGroup, biteRing, line, leapFish };
    });

    const particles = createParticlePool(scene, 75);

    camera.position.set(0, 5.2, 11.8);
    camera.lookAt(0, 0.6, -4.5);

    let hudAccum = 0;

    studio.startLoop((dt, elapsed) => {
      const sim = simRef.current;

      if (!sim.done) {
        sim.timeLeft = Math.max(0, sim.timeLeft - dt);

        if (sim.timeLeft <= 0) {
          sim.done = true;
          const finalScores: Record<string, { score: number; stats?: Record<string, number> }> = {};
          sim.fishers.forEach((f) => {
            finalScores[f.id] = {
              score: f.score,
              stats: { biggestFishKg: f.biggestKg },
            };
          });
          callbacksRef.current.onFinishGame(finalScores);
        }

        // Update swimming fish
        sim.swimmingFish.forEach((fish, i) => {
          fish.x += fish.vx * dt;
          if (fish.x > 24) fish.x = -24;
          if (fish.x < -24) fish.x = 24;
          const m = swimMeshes[i];
          m.position.set(fish.x, -0.55 + Math.sin(elapsed * 2 + i) * 0.08, fish.z);
          m.rotation.y = fish.vx >= 0 ? 0 : Math.PI;
          m.rotation.y += Math.sin(elapsed * 7 + i) * 0.08;
        });

        sim.fishers.forEach((f, idx) => {
          f.bannerTimer = Math.max(0, f.bannerTimer - dt);
          f.catchLeapTimer = Math.max(0, f.catchLeapTimer - dt);

          if (f.phase === 'waiting') {
            f.waitTimer -= dt;
            if (f.waitTimer <= 0) {
              f.phase = 'biting';
              f.biteTimeout = 2.6;
              f.banner = 'ADA GIGITAN! SENTAK!';
              f.bannerTimer = 2.5;
              soundEngine.playBiteAlert();
              if (f.id !== 'solo') {
                callbacksRef.current.onFishingBite(f.id, true);
                callbacksRef.current.onTriggerHaptic(f.id, [90, 40, 90, 40, 90]);
              }
            }
          } else if (f.phase === 'biting') {
            f.biteTimeout -= dt;
            if (f.biteTimeout <= 0) {
              f.phase = 'idle';
              f.banner = 'Ikan kabur! Lempar lagi';
              f.bannerTimer = 1.4;
              if (f.id !== 'solo') {
                callbacksRef.current.onFishingBite(f.id, false);
              }
            }
          } else if (f.phase === 'reeling') {
            if (f.reelingHoldTimer > 0) {
              f.reelingHoldTimer -= dt;
              if (f.reelingHoldTimer <= 0) f.isReeling = false;
            }
            const next = updateFishingTension({
              tension: f.tension,
              progress: f.progress,
              isReeling: f.isReeling,
              fishPullForce: f.fishPull,
              dt,
            });
            f.tension = next.tension;
            f.progress = next.progress;

            if (next.snapped) {
              f.phase = 'idle';
              f.isReeling = false;
              f.banner = 'Senar Putus!';
              f.bannerTimer = 1.5;
              soundEngine.playWrong();
              if (f.id !== 'solo') callbacksRef.current.onTriggerHaptic(f.id, 150);
            } else if (next.caught) {
              f.phase = 'idle';
              f.isReeling = false;
              const pts = Math.round(f.fishWeight * 65);
              f.score += pts;
              if (f.fishWeight > f.biggestKg) f.biggestKg = f.fishWeight;
              f.banner = `Dapat ${f.fishName} (${f.fishWeight} kg)! +${pts}`;
              f.bannerTimer = 2.2;
              f.catchLeapTimer = 1.1;
              soundEngine.playStrike();
              particles.burst(stations[idx].sx, 0.5, -2.5, '#fde047', 16, 6);
              if (f.id !== 'solo') callbacksRef.current.onTriggerHaptic(f.id, [60, 40, 120]);
            }
          }
        });
      }

      // Animate 3D Lake Surface Waves
      const wPos = waterGeo.attributes.position;
      for (let i = 0; i < wPos.count; i++) {
        const wx = wPos.getX(i);
        const wz = wPos.getZ(i);
        wPos.setY(i, waterBaseY[i] + Math.sin(wx * 0.25 + elapsed * 1.8) * 0.09 + Math.cos(wz * 0.3 + elapsed * 1.4) * 0.07);
      }
      wPos.needsUpdate = true;
      waterGeo.computeVertexNormals();

      // Sync Stations
      sim.fishers.forEach((f, idx) => {
        const st = stations[idx];
        const targetRodX = f.phase === 'reeling' ? 0.38 : f.phase === 'biting' ? -0.18 : 0.05;
        st.rodPivot.rotation.x = THREE.MathUtils.damp(st.rodPivot.rotation.x, targetRodX, 8, dt);

        const bx = f.phase === 'idle' ? st.sx + 0.36 : st.sx;
        const bz = f.phase === 'idle' ? 2.65 : -2.6;
        const by =
          f.phase === 'idle'
            ? 2.25 + Math.sin(elapsed * 2.5 + idx) * 0.06
            : 0.04 + Math.sin(elapsed * (f.phase === 'biting' ? 14 : 3) + idx) * (f.phase === 'biting' ? 0.22 : 0.07);
        st.bobberGroup.position.set(bx, by, bz);

        st.biteRing.visible = f.phase === 'biting';
        if (st.biteRing.visible) {
          const s = 1 + Math.sin(elapsed * 10) * 0.35;
          st.biteRing.scale.setScalar(s);
        }

        const lPos = st.line.geometry.attributes.position;
        lPos.setXYZ(0, st.sx + 0.36, 3.2 + st.rodPivot.rotation.x * 1.4, 2.7);
        lPos.setXYZ(1, bx, by, bz);
        lPos.needsUpdate = true;

        if (f.catchLeapTimer > 0) {
          const u = 1 - f.catchLeapTimer / 1.1;
          st.leapFish.visible = true;
          st.leapFish.position.set(st.sx, Math.sin(u * Math.PI) * 3.4, -2.5 + u * 5.2);
          st.leapFish.rotation.z = Math.cos(u * Math.PI) * 0.8;
        } else {
          st.leapFish.visible = false;
        }
      });

      hudAccum += dt;
      if (hudAccum >= 0.2) {
        hudAccum = 0;
        setTimeLeft(Math.ceil(sim.timeLeft));
        setHudFishers(
          sim.fishers.map((f) => ({
            id: f.id,
            name: f.name,
            color: f.color,
            phase: f.phase,
            score: f.score,
            progress: Math.round(f.progress),
            tension: Math.round(f.tension),
            banner: f.bannerTimer > 0 ? f.banner : '',
          })),
        );
      }

      particles.update(dt);
    });

    return () => {
      studio.dispose();
    };
  }, [mapId]);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />

      <div className="pointer-events-none absolute top-4 left-4 bg-[#12192E]/90 border border-slate-700/80 rounded-xl px-4 py-2.5">
        <div className="text-xs text-slate-400">Lake Master Fishing</div>
        <div className="font-mono text-2xl font-bold text-amber-400 tabular-nums">{timeLeft}s</div>
      </div>

      {/* Fisher Lane HUD Strip along dock bottom */}
      <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex justify-around gap-3">
        {hudFishers.map((f) => (
          <div
            key={f.id}
            className="flex-1 max-w-[230px] bg-[#12192E]/90 border border-slate-700/80 rounded-xl px-3.5 py-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: f.color }} />
                <span className="text-xs font-bold text-white truncate">{f.name}</span>
              </div>
              <span className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                {f.score} pts
              </span>
            </div>

            {f.phase === 'reeling' && (
              <div className="mt-2 space-y-1">
                <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500" style={{ width: `${f.progress}%` }} />
                </div>
                <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${f.tension > 78 ? 'bg-rose-500' : 'bg-amber-400'}`}
                    style={{ width: `${f.tension}%` }}
                  />
                </div>
              </div>
            )}

            {f.banner && (
              <div className={`mt-1.5 text-xs font-bold ${f.phase === 'biting' ? 'text-amber-300' : 'text-sky-200'}`}>
                {f.banner}
              </div>
            )}
          </div>
        ))}
      </div>

      {players.length === 0 && (
        <div className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 bg-[#12192E]/90 border border-slate-700 rounded-xl px-4 py-2 text-xs text-slate-300">
          Mode Latihan Solo: Tekan Spasi untuk Lempar, Sentak & Gulung!
        </div>
      )}
    </div>
  );
}
