import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Player, SensorEventPayload } from '../../shared/types';
import { soundEngine } from '../../utils/sound';
import {
  createBasketballTexture,
  createContactShadow,
  createParticlePool,
  createRadialShadowTexture,
  createStudioScene,
  createWoodPlankTexture,
} from '../three/threeHelpers';

interface BasketballGameProps {
  players: Player[];
  mapId?: string;
  latestSensorEvent: SensorEventPayload | null;
  onFinishGame: (finalScores: Record<string, { score: number; stats?: Record<string, number> }>) => void;
  onTriggerHaptic: (playerId: string, pattern: number | number[]) => void;
}

interface BasketballLane {
  id: string;
  name: string;
  color: string;
  aimX: number;
  score: number;
  streak: number;
  swishes: number;
  banner: string;
  bannerTimer: number;
  hoopXOffset: number;
  netPulse: number;
  ball: {
    flying: boolean;
    x: number;
    y: number; // 0.14 .. ~1
    vx: number;
    vy: number;
    power: number;
    scoredThisFlight: boolean;
  };
}

const MATCH_SECONDS = 45;

export function BasketballGame({
  players,
  mapId = 'pro',
  latestSensorEvent,
  onFinishGame,
  onTriggerHaptic,
}: BasketballGameProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const roster =
    players.length > 0
      ? players.slice(0, 4)
      : [
          {
            id: 'solo',
            nickname: 'Pemain TV',
            avatar: 'fox' as const,
            color: '#F97316',
            isLeader: true,
            ready: true,
            connected: true,
            score: 0,
            tournamentScore: 0,
            stats: {},
          },
        ];

  const [timeLeft, setTimeLeft] = useState(MATCH_SECONDS);
  const [hudLanes, setHudLanes] = useState(
    roster.map((p) => ({
      id: p.id,
      name: p.nickname,
      color: p.color,
      score: 0,
      streak: 0,
      banner: 'Siap Tembak!',
    })),
  );

  const simRef = useRef({
    timeLeft: MATCH_SECONDS,
    done: false,
    lanes: roster.map((p): BasketballLane => ({
      id: p.id,
      name: p.nickname,
      color: p.color,
      aimX: 0,
      score: 0,
      streak: 0,
      swishes: 0,
      banner: 'Siap Tembak!',
      bannerTimer: 1.5,
      hoopXOffset: 0,
      netPulse: 0,
      ball: {
        flying: false,
        x: 0,
        y: 0.14,
        vx: 0,
        vy: 0,
        power: 0.72,
        scoredThisFlight: false,
      },
    })),
  });

  const callbacksRef = useRef({ onFinishGame, onTriggerHaptic });
  callbacksRef.current = { onFinishGame, onTriggerHaptic };

  const shootBall = (lane: BasketballLane, aimX: number, power: number) => {
    if (lane.ball.flying) return;
    lane.ball.flying = true;
    lane.ball.scoredThisFlight = false;
    lane.ball.x = aimX * 0.45;
    lane.ball.y = 0.14;
    lane.ball.power = power;
    const targetDelta = lane.hoopXOffset - lane.ball.x;
    lane.ball.vx = targetDelta * 1.45 + aimX * 0.18;
    lane.ball.vy = 1.28 + power * 0.48;
    soundEngine.playGolfPutt();
    if (lane.id !== 'solo') {
      callbacksRef.current.onTriggerHaptic(lane.id, 35);
    }
  };

  useEffect(() => {
    if (!latestSensorEvent) return;
    const lane = simRef.current.lanes.find((l) => l.id === latestSensorEvent.playerId);
    if (!lane) return;
    if (latestSensorEvent.type === 'basketball_aim') {
      lane.aimX = Math.max(-1, Math.min(1, latestSensorEvent.aimX ?? 0));
    } else if (latestSensorEvent.type === 'basketball_shoot') {
      shootBall(lane, latestSensorEvent.aimX ?? lane.aimX, latestSensorEvent.power ?? 0.72);
    }
  }, [latestSensorEvent]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const lane = simRef.current.lanes[0];
      if (!lane) return;
      if (e.key === 'ArrowLeft' || e.key === 'a') lane.aimX = Math.max(-1, lane.aimX - 0.15);
      else if (e.key === 'ArrowRight' || e.key === 'd') lane.aimX = Math.min(1, lane.aimX + 0.15);
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        shootBall(lane, lane.aimX, 0.72);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const theme =
      mapId === 'street'
        ? {
            bgColor: 0x7c2d12,
            hemiSky: 0xfdba74,
            hemiGround: 0x1e293b,
            floorColor: '#334155',
            courtA: '#475569',
            courtB: '#64748b',
            arcColor: '#fbbf24',
            rimColor: '#cbd5e1',
            targetColor: '#f97316',
            boardGlowColor: '#fb923c',
          }
        : mapId === 'neon'
        ? {
            bgColor: 0x050816,
            hemiSky: 0x67e8f9,
            hemiGround: 0x0f172a,
            floorColor: '#050816',
            courtA: '#0f172a',
            courtB: '#1e1b4b',
            arcColor: '#22d3ee',
            rimColor: '#ec4899',
            targetColor: '#22d3ee',
            boardGlowColor: '#22d3ee',
          }
        : {
            bgColor: 0x161210,
            hemiSky: 0xfef3c7,
            hemiGround: 0x292524,
            floorColor: '#1c1917',
            courtA: '#b45309',
            courtB: '#78350f',
            arcColor: '#fef3c7',
            rimColor: '#f97316',
            targetColor: '#f43f5e',
            boardGlowColor: '#f59e0b',
          };

    const studio = createStudioScene(mount, {
      fov: 48,
      bgColor: theme.bgColor,
      fogNear: 26,
      fogFar: 85,
      exposure: 1.16,
      testId: 'basketball-canvas',
    });
    const { scene, camera, maxAnisotropy } = studio;

    const hemi = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, 0.85);
    scene.add(hemi);

    const arenaSun = new THREE.DirectionalLight(0xfff1d6, 1.9);
    arenaSun.position.set(8, 16, 10);
    arenaSun.castShadow = true;
    arenaSun.shadow.mapSize.set(1024, 1024);
    arenaSun.shadow.camera.left = -16;
    arenaSun.shadow.camera.right = 16;
    arenaSun.shadow.camera.top = 14;
    arenaSun.shadow.camera.bottom = -14;
    arenaSun.shadow.bias = -0.0005;
    scene.add(arenaSun);

    const shadowTex = createRadialShadowTexture();
    const woodTex = createWoodPlankTexture(maxAnisotropy, theme.courtA, theme.courtB, 8, 2, 4);
    const ballTex = createBasketballTexture(maxAnisotropy);

    // Arena / Streetball Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 80),
      new THREE.MeshStandardMaterial({ color: theme.floorColor, roughness: 0.78 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    if (mapId === 'street') {
      // Sunset Streetball Fence & City Skyline
      const fenceMat = new THREE.MeshBasicMaterial({
        color: '#cbd5e1',
        wireframe: true,
        transparent: true,
        opacity: 0.35,
      });
      const backFence = new THREE.Mesh(new THREE.PlaneGeometry(36, 4.5, 24, 4), fenceMat);
      backFence.position.set(0, 2.25, -8.5);
      scene.add(backFence);

      const bldgMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 });
      for (let i = -3; i <= 3; i++) {
        const h = 7 + (Math.abs(i) % 3) * 4;
        const tower = new THREE.Mesh(new THREE.BoxGeometry(5, h, 4), bldgMat);
        tower.position.set(i * 6.5, h / 2, -16);
        scene.add(tower);
      }
    } else {
      const wallMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(48, 12, 1.2), wallMat);
      backWall.position.set(0, 6, -13.5);
      scene.add(backWall);

      const tierColors =
        mapId === 'neon' ? ['#0f172a', '#7c3aed', '#1e1b4b'] : ['#334155', '#1d4ed8', '#475569'];
      for (let t = 0; t < 3; t++) {
        const endTier = new THREE.Mesh(
          new THREE.BoxGeometry(36, 1.4, 2.2),
          new THREE.MeshStandardMaterial({ color: tierColors[t], roughness: 0.72 }),
        );
        endTier.position.set(0, 0.7 + t * 1.1, -9.2 - t * 1.5);
        scene.add(endTier);

        for (const side of [-1, 1]) {
          const sideTier = new THREE.Mesh(
            new THREE.BoxGeometry(2.2, 1.4, 20),
            new THREE.MeshStandardMaterial({ color: tierColors[t], roughness: 0.72 }),
          );
          sideTier.position.set(side * (11.5 + t * 1.5), 0.7 + t * 1.1, -1);
          scene.add(sideTier);
        }
      }

      const arenaBoard = new THREE.Mesh(
        new THREE.BoxGeometry(9.5, 1.6, 0.5),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35 }),
      );
      arenaBoard.position.set(0, 6.8, -11.5);
      const boardGlow = new THREE.Mesh(
        new THREE.BoxGeometry(8.8, 0.9, 0.55),
        new THREE.MeshStandardMaterial({
          color: theme.boardGlowColor,
          emissive: theme.boardGlowColor,
          emissiveIntensity: 1.2,
        }),
      );
      boardGlow.position.set(0, 6.8, -11.45);
      scene.add(arenaBoard, boardGlow);

      const rafterMat = new THREE.MeshStandardMaterial({
        color: mapId === 'neon' ? '#22d3ee' : '#334155',
        emissive: mapId === 'neon' ? '#06b6d4' : '#000000',
        emissiveIntensity: mapId === 'neon' ? 0.65 : 0,
        roughness: 0.5,
        metalness: 0.5,
      });
      for (const rz of [-4, 2]) {
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(28, 0.35, 0.45), rafterMat);
        rafter.position.set(0, 8.6, rz);
        scene.add(rafter);
      }
    }

    const laneCount = simRef.current.lanes.length;
    const laneW = laneCount === 1 ? 7.2 : Math.min(5.2, 20 / laneCount);
    const laneGap = 0.55;
    const totalW = laneCount * laneW + (laneCount - 1) * laneGap;
    const startX = -totalW / 2 + laneW / 2;

    const ballGeo = new THREE.SphereGeometry(0.28, 20, 16);
    const ballMat = new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.45, metalness: 0.05 });

    const laneRigList = simRef.current.lanes.map((l, idx) => {
      const cx = startX + idx * (laneW + laneGap);

      // Lane Court
      const court = new THREE.Mesh(
        new THREE.BoxGeometry(laneW, 0.14, 14.5),
        new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.35, metalness: 0.05 }),
      );
      court.position.set(cx, 0.07, 0);
      court.receiveShadow = true;
      scene.add(court);

      // Painted Key + 3-Point Arc
      const paint = new THREE.Mesh(
        new THREE.PlaneGeometry(laneW * 0.46, 5.2),
        new THREE.MeshStandardMaterial({
          color: l.color,
          roughness: 0.65,
          transparent: true,
          opacity: 0.25,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
      );
      paint.rotation.x = -Math.PI / 2;
      paint.position.set(cx, 0.15, -3.4);
      scene.add(paint);

      const arc = new THREE.Mesh(
        new THREE.RingGeometry(laneW * 0.36, laneW * 0.39, 28, 1, 0, Math.PI),
        new THREE.MeshBasicMaterial({ color: theme.arcColor, side: THREE.DoubleSide }),
      );
      arc.rotation.x = -Math.PI / 2;
      arc.position.set(cx, 0.155, -5.2);
      scene.add(arc);

      // Composite 3D Hoop Assembly
      const hoopGroup = new THREE.Group();
      hoopGroup.position.set(cx, 0.14, -5.8);

      const stanchion = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.15, 4.3, 12),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.65 }),
      );
      stanchion.position.set(0, 2.15, -0.75);
      stanchion.castShadow = true;

      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.18, 0.85),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.65 }),
      );
      arm.position.set(0, 3.65, -0.38);

      const boardFrame = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 1.65, 0.12),
        new THREE.MeshStandardMaterial({
          color: mapId === 'neon' ? '#22d3ee' : l.color,
          emissive: mapId === 'neon' ? '#06b6d4' : '#000000',
          emissiveIntensity: mapId === 'neon' ? 0.9 : 0,
          roughness: 0.35,
        }),
      );
      boardFrame.position.set(0, 3.85, 0);
      boardFrame.castShadow = true;

      const boardFace = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 1.45, 0.14),
        new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.15, clearcoat: 0.8 }),
      );
      boardFace.position.set(0, 3.85, 0.01);

      const targetSquare = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.62, 0.16),
        new THREE.MeshStandardMaterial({ color: theme.targetColor, roughness: 0.35 }),
      );
      targetSquare.position.set(0, 3.62, 0.015);

      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.055, 10, 24),
        new THREE.MeshStandardMaterial({
          color: theme.rimColor,
          emissive: mapId === 'neon' ? theme.rimColor : '#000000',
          emissiveIntensity: mapId === 'neon' ? 0.8 : 0,
          roughness: 0.25,
          metalness: 0.45,
        }),
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 3.25, 0.58);
      rim.castShadow = true;

      const net = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.26, 0.68, 12, 3, true),
        new THREE.MeshBasicMaterial({
          color: mapId === 'street' ? '#cbd5e1' : '#f8fafc',
          wireframe: true,
          transparent: true,
          opacity: 0.72,
        }),
      );
      net.position.set(0, 2.9, 0.58);

      hoopGroup.add(stanchion, arm, boardFrame, boardFace, targetSquare, rim, net);
      scene.add(hoopGroup);

      // Basketball + Ground Contact Shadow
      const ball = new THREE.Mesh(ballGeo, ballMat);
      ball.castShadow = true;
      ball.position.set(cx, 0.45, 5.2);
      scene.add(ball);

      const bShadow = createContactShadow(0.36, 0.45, shadowTex);
      bShadow.position.set(cx, 0.16, 5.2);
      scene.add(bShadow);

      return { cx, hoopGroup, net, ball, bShadow };
    });

    const particles = createParticlePool(scene, 90);

    camera.position.set(0, laneCount > 2 ? 7.4 : 5.4, laneCount > 2 ? 17.5 : 15.8);
    camera.lookAt(0, 1.7, -2.2);

    let timerAccum = 0;

    studio.startLoop((dt, elapsed) => {
      const sim = simRef.current;

      if (!sim.done) {
        sim.timeLeft = Math.max(0, sim.timeLeft - dt);

        if (sim.timeLeft <= 0) {
          sim.done = true;
          const finalScores: Record<string, { score: number; stats?: Record<string, number> }> = {};
          sim.lanes.forEach((l) => {
            finalScores[l.id] = {
              score: l.score,
              stats: { swishes: l.swishes },
            };
          });
          callbacksRef.current.onFinishGame(finalScores);
        }

        const moveHoop = sim.timeLeft <= 20;

        sim.lanes.forEach((l, idx) => {
          l.bannerTimer = Math.max(0, l.bannerTimer - dt);
          l.netPulse = Math.max(0, l.netPulse - dt * 2.5);
          if (moveHoop) {
            l.hoopXOffset = Math.sin(elapsed * 2.4) * 0.28;
          }

          if (l.ball.flying) {
            const b = l.ball;
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.vy -= 1.85 * dt;

            if (!b.scoredThisFlight && b.vy < 0 && Math.abs(b.y - 0.68) < 0.06) {
              const hoopDist = Math.abs(b.x - l.hoopXOffset);
              const sweetPower = Math.abs(b.power - 0.72) < 0.22;
              if (hoopDist < 0.22 && sweetPower) {
                b.scoredThisFlight = true;
                l.streak += 1;
                l.netPulse = 1;
                const isSwish = hoopDist < 0.11;
                if (isSwish) l.swishes += 1;
                const base = isSwish ? 30 : 20;
                const mult = Math.min(3, l.streak);
                const pts = base * mult;
                l.score += pts;
                l.banner = isSwish
                  ? `SWISH! +${pts}${mult > 1 ? ` (${mult}x)` : ''}`
                  : `MASUK! +${pts}`;
                l.bannerTimer = 1.1;
                soundEngine.playBasketballSwish();
                const rig = laneRigList[idx];
                particles.burst(rig.cx + l.hoopXOffset * 2.4, 3.25, -5.22, '#fde047', 16, 6);
                if (l.id !== 'solo') {
                  callbacksRef.current.onTriggerHaptic(l.id, isSwish ? [40, 30, 60] : 40);
                }
              }
            }

            if (b.y <= 0.12 && b.vy < 0) {
              if (!b.scoredThisFlight) {
                l.streak = 0;
              }
              b.flying = false;
              b.y = 0.14;
              b.x = l.aimX * 0.45;
            }
          } else {
            l.ball.x = l.aimX * 0.45;
          }
        });
      }

      // Sync 3D Lanes
      sim.lanes.forEach((l, idx) => {
        const rig = laneRigList[idx];
        const hoopOffsetWorld = l.hoopXOffset * (laneW * 0.36);
        rig.hoopGroup.position.x = rig.cx + hoopOffsetWorld;
        rig.net.scale.set(1 + l.netPulse * 0.25, 1 - l.netPulse * 0.15, 1 + l.netPulse * 0.25);

        const bx = rig.cx + l.ball.x * (laneW * 0.38);
        // Map l.ball.y (0.14 .. ~0.95) to depth & parabolic arc height
        const progress = l.ball.flying ? Math.min(1, Math.max(0, (l.ball.y - 0.14) / 0.58)) : 0;
        const bz = 5.2 * (1 - progress) + -5.22 * progress;
        const by = l.ball.flying ? 0.9 + l.ball.y * 3.8 : 0.44 + Math.abs(Math.sin(elapsed * 4 + idx)) * 0.12;

        rig.ball.position.set(bx, by, bz);
        if (l.ball.flying) {
          rig.ball.rotation.x -= dt * 12;
          rig.ball.rotation.z += l.ball.vx * dt * 4;
        }
        rig.bShadow.position.set(bx, 0.16, bz);
        rig.bShadow.scale.setScalar(Math.max(0.4, 1 - (by - 0.44) * 0.15));
      });

      timerAccum += dt;
      if (timerAccum >= 0.2) {
        timerAccum = 0;
        setTimeLeft(Math.ceil(sim.timeLeft));
        setHudLanes(
          sim.lanes.map((l) => ({
            id: l.id,
            name: l.name,
            color: l.color,
            score: l.score,
            streak: l.streak,
            banner: l.bannerTimer > 0 ? l.banner : '',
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
        <div className="text-xs text-slate-400">Swish Hoops Basket</div>
        <div className="font-mono text-2xl font-bold text-amber-400 tabular-nums">{timeLeft}s</div>
      </div>

      {/* Per-Player Score & Swish Streak Strip */}
      <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex justify-around gap-3">
        {hudLanes.map((l) => (
          <div
            key={l.id}
            className="flex-1 max-w-[220px] bg-[#12192E]/90 border border-slate-700/80 rounded-xl px-3.5 py-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: l.color }} />
                <span className="text-xs font-bold text-white truncate">{l.name}</span>
              </div>
              <span className="font-mono text-base font-bold text-amber-300 tabular-nums">
                {l.score}
              </span>
            </div>
            {(l.banner || l.streak > 1) && (
              <div className="mt-1 text-xs font-bold text-emerald-300">
                {l.banner || `Streak ${Math.min(3, l.streak)}x`}
              </div>
            )}
          </div>
        ))}
      </div>

      {players.length === 0 && (
        <div className="pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 bg-[#12192E]/90 border border-slate-700 rounded-xl px-4 py-2 text-xs text-slate-300">
          Mode Latihan Solo: Panah Kiri/Kanan posisi · Spasi tembak bola!
        </div>
      )}
    </div>
  );
}
