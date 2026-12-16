import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CheckCircle2, Clock } from 'lucide-react';
import { AvatarIcon } from '../../components/AvatarIcon';
import type { RoomState } from '../../shared/types';
import { soundEngine } from '../../utils/sound';
import {
  createCompositeCharacter,
  createParticlePool,
  createStudioScene,
} from '../three/threeHelpers';

interface FamilyQuizGameProps {
  room: RoomState;
  mapId?: string;
  onSoloAnswer?: (optionIndex: 0 | 1 | 2 | 3) => void;
}

const OPTION_STYLES = [
  { label: 'A', shape: '▲', bg: 'bg-rose-600/95', border: 'border-rose-400' },
  { label: 'B', shape: '◆', bg: 'bg-sky-600/95', border: 'border-sky-400' },
  { label: 'C', shape: '●', bg: 'bg-amber-500/95 text-slate-950', border: 'border-amber-300' },
  { label: 'D', shape: '■', bg: 'bg-emerald-600/95', border: 'border-emerald-400' },
];

export function FamilyQuizGame({ room, mapId = 'studio', onSoloAnswer }: FamilyQuizGameProps) {
  const qs = room.quizState;
  const [secondsLeft, setSecondsLeft] = useState(15);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    players: room.players,
    answers: qs?.answers ?? {},
    revealed: Boolean(qs?.revealed),
    questionIndex: qs?.questionIndex ?? 0,
  });
  stateRef.current = {
    players: room.players,
    answers: qs?.answers ?? {},
    revealed: Boolean(qs?.revealed),
    questionIndex: qs?.questionIndex ?? 0,
  };

  useEffect(() => {
    if (!qs) return;
    if (qs.revealed) {
      soundEngine.playCorrect();
    }
  }, [qs?.revealed]);

  useEffect(() => {
    if (!qs) return;
    const timer = setInterval(() => {
      const elapsed = Date.now() - qs.startedAt;
      const rem = Math.max(0, Math.ceil((qs.durationMs - elapsed) / 1000));
      setSecondsLeft(rem);
    }, 200);
    return () => clearInterval(timer);
  }, [qs?.startedAt, qs?.durationMs]);

  // Live 3D TV Game Show Studio Stage
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const theme =
      mapId === 'cyber'
        ? {
            bgColor: 0x05131f,
            hemiSky: 0x67e8f9,
            hemiGround: 0x0f172a,
            rimColor: 0x22d3ee,
            floorColor: '#061523',
            stageColor: '#0f172a',
            ringColor: '#22d3ee',
            ringEmissive: '#06b6d4',
            crystalColor: '#22d3ee',
            haloColor: '#c084fc',
            haloEmissive: '#9333ea',
            beamColor: '#22d3ee',
            deskColor: '#0f172a',
            pillarColor: '#06b6d4',
          }
        : mapId === 'royal'
        ? {
            bgColor: 0x1c0818,
            hemiSky: 0xfda4af,
            hemiGround: 0x2e1065,
            rimColor: 0xfb7185,
            floorColor: '#1b0917',
            stageColor: '#2e1065',
            ringColor: '#fbbf24',
            ringEmissive: '#d97706',
            crystalColor: '#fb7185',
            haloColor: '#fde047',
            haloEmissive: '#ca8a04',
            beamColor: '#fda4af',
            deskColor: '#3b0764',
            pillarColor: '#f59e0b',
          }
        : {
            bgColor: 0x090f24,
            hemiSky: 0x93c5fd,
            hemiGround: 0x1e1b4b,
            rimColor: 0x38bdf8,
            floorColor: '#0b1020',
            stageColor: '#1e293b',
            ringColor: '#f59e0b',
            ringEmissive: '#d97706',
            crystalColor: '#f59e0b',
            haloColor: '#38bdf8',
            haloEmissive: '#0284c7',
            beamColor: '#60a5fa',
            deskColor: '#1e293b',
            pillarColor: '#38bdf8',
          };

    const studio = createStudioScene(mount, {
      fov: 46,
      bgColor: theme.bgColor,
      fogNear: 18,
      fogFar: 55,
      exposure: 1.15,
      testId: 'quiz-3d-canvas',
    });
    const { scene, camera } = studio;

    const hemi = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfef3c7, 1.7);
    keyLight.position.set(6, 12, 8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(theme.rimColor, 4, 24);
    rimLight.position.set(0, 6, -7);
    scene.add(rimLight);

    // Circular Studio Floor & Glowing Stage Plinth
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: theme.floorColor, roughness: 0.78, metalness: 0.18 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const stageBase = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 9.2, 0.45, 36),
      new THREE.MeshStandardMaterial({ color: theme.stageColor, roughness: 0.35, metalness: 0.4 }),
    );
    stageBase.position.set(0, 0.22, -2);
    stageBase.receiveShadow = true;
    scene.add(stageBase);

    const stageRing = new THREE.Mesh(
      new THREE.TorusGeometry(8.55, 0.09, 10, 48),
      new THREE.MeshStandardMaterial({
        color: theme.ringColor,
        emissive: theme.ringEmissive,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      }),
    );
    stageRing.rotation.x = Math.PI / 2;
    stageRing.position.set(0, 0.46, -2);
    scene.add(stageRing);

    // Decorative Backdrop Columns for Cyber / Royal Arenas
    for (const px of [-8.8, -5.2, 5.2, 8.8]) {
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.34, 8.5, 10),
        new THREE.MeshStandardMaterial({ color: theme.stageColor, roughness: 0.4, metalness: 0.5 }),
      );
      col.position.set(px, 4.25, -8.5);
      const colStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 7.6, 0.14),
        new THREE.MeshStandardMaterial({
          color: theme.pillarColor,
          emissive: theme.pillarColor,
          emissiveIntensity: mapId === 'studio' ? 0.4 : 1.3,
        }),
      );
      colStrip.position.set(px, 4.2, -8.15);
      scene.add(col, colStrip);
    }

    // Central Floating Quiz Crystal Trophy
    const crystalGroup = new THREE.Group();
    crystalGroup.position.set(0, 4.4, -3.5);
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      new THREE.MeshPhysicalMaterial({
        color: theme.crystalColor,
        roughness: 0.12,
        metalness: 0.4,
        clearcoat: 1.0,
      }),
    );
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.05, 8, 32),
      new THREE.MeshStandardMaterial({
        color: theme.haloColor,
        emissive: theme.haloEmissive,
        emissiveIntensity: 1.2,
      }),
    );
    halo.rotation.x = Math.PI * 0.35;
    crystalGroup.add(crystal, halo);
    scene.add(crystalGroup);

    // Sweeping Overhead Stage Spotlights
    const beamMat = new THREE.MeshBasicMaterial({
      color: theme.beamColor,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });
    const beams: THREE.Mesh[] = [];
    for (const bx of [-5.5, 0, 5.5]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.8, 12, 16, 1, true), beamMat);
      cone.position.set(bx, 6.2, -4);
      scene.add(cone);
      beams.push(cone);
    }

    // Up to 8 Contestant 3D Pedestals in Semicircle
    const maxSlots = 8;
    const pedestals = Array.from({ length: maxSlots }, (_, i) => {
      const angle = ((i - (maxSlots - 1) / 2) / maxSlots) * Math.PI * 0.88;
      const px = Math.sin(angle) * 6.4;
      const pz = -2 + Math.cos(angle) * 2.6 - 2.4;

      const pod = new THREE.Group();
      pod.position.set(px, 0.45, pz);

      const desk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.72, 1.1, 14),
        new THREE.MeshStandardMaterial({ color: theme.deskColor, roughness: 0.35, metalness: 0.45 }),
      );
      desk.position.y = 0.55;
      desk.castShadow = true;

      const buzzerMat = new THREE.MeshStandardMaterial({
        color: '#334155',
        emissive: '#0f172a',
        emissiveIntensity: 0.4,
        roughness: 0.25,
      });
      const buzzer = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.06, 8, 22), buzzerMat);
      buzzer.rotation.x = Math.PI / 2;
      buzzer.position.y = 1.12;

      const char = createCompositeCharacter('#94a3b8');
      char.group.scale.setScalar(0.68);
      char.group.position.set(0, 0.2, -0.55);

      pod.add(desk, buzzer, char.group);
      pod.visible = false;
      scene.add(pod);
      return { pod, buzzerMat, char };
    });

    const particles = createParticlePool(scene, 90);
    let wasRevealed = false;

    camera.position.set(0, 4.2, 10.5);
    camera.lookAt(0, 2.2, -2.5);

    studio.startLoop((dt, elapsed) => {
      const st = stateRef.current;

      crystal.rotation.y += dt * 0.9;
      crystal.position.y = Math.sin(elapsed * 2) * 0.2;
      halo.rotation.z += dt * 1.2;

      beams.forEach((b, idx) => {
        b.rotation.z = Math.sin(elapsed * 0.8 + idx * 1.4) * 0.25;
      });

      if (st.revealed && !wasRevealed) {
        particles.burst(0, 3.6, -2.5, '#fde047', 26, 7.5);
      }
      wasRevealed = st.revealed;

      const count = Math.min(maxSlots, st.players.length);
      for (let i = 0; i < maxSlots; i++) {
        const slot = pedestals[i];
        if (i < count) {
          const p = st.players[i];
          const answered = Boolean(st.answers[p.id]);
          slot.pod.visible = true;
          slot.buzzerMat.color.set(answered ? '#10b981' : p.color);
          slot.buzzerMat.emissive.set(answered ? '#10b981' : p.color);
          slot.buzzerMat.emissiveIntensity = answered ? 1.8 : 0.45;
          slot.char.group.position.y = 0.2 + (answered ? Math.abs(Math.sin(elapsed * 6 + i)) * 0.22 : 0);
        } else {
          slot.pod.visible = false;
        }
      }

      camera.position.x = Math.sin(elapsed * 0.35) * 0.9;
      camera.lookAt(0, 2.2, -2.5);

      particles.update(dt);
    });

    return () => {
      studio.dispose();
    };
  }, [mapId]);

  if (!qs) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#0B1020] text-slate-300">
        Menyiapkan pertanyaan kuis...
      </div>
    );
  }

  const progressPct = Math.max(0, Math.min(100, (secondsLeft / 15) * 100));

  return (
    <div data-testid="quiz-stage" className="relative w-full h-full bg-[#090F24] text-[#F8FAFC] overflow-hidden">
      {/* Live 3D Game Show Studio Backdrop */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Semantic Quiz HUD Overlay */}
      <div className="relative z-10 w-full h-full flex flex-col justify-between p-6 lg:p-10 pointer-events-none">
        {/* Top Quiz Header */}
        <div className="flex items-center justify-between gap-6 pr-44 sm:pr-48">
          <div className="bg-[#0B1020]/85 border border-slate-700/80 rounded-2xl px-4 py-3">
            <div className="text-sm font-semibold text-amber-400">
              Soal {qs.questionIndex + 1} dari {qs.totalQuestions} · {qs.question.category}
            </div>
            <div className="w-64 h-2.5 bg-slate-800 rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-amber-400 transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 bg-[#12192E]/95 border border-slate-700 rounded-xl px-4 py-2">
            <Clock className="w-5 h-5 text-amber-400" />
            <span className="font-mono text-2xl font-bold tabular-nums text-white">
              {qs.revealed ? 'Selesai' : `${secondsLeft}s`}
            </span>
          </div>
        </div>

        {/* Question Stage */}
        <div className="max-w-5xl w-full mx-auto text-center my-4 bg-[#0B1020]/78 border border-slate-700/70 rounded-3xl px-8 py-6">
          {qs.question.visualClue && (
            <div className="text-4xl lg:text-5xl mb-3" aria-hidden="true">
              {qs.question.visualClue}
            </div>
          )}
          <h2 className="font-display text-3xl lg:text-4xl font-extrabold text-white leading-tight text-balance">
            {qs.question.prompt}
          </h2>
        </div>

        {/* 4 High-Contrast Option Tiles */}
        <div className="max-w-5xl w-full mx-auto grid grid-cols-1 md:grid-cols-2 gap-4 pointer-events-auto">
          {qs.question.options.map((opt, idx) => {
            const style = OPTION_STYLES[idx];
            const isCorrect = idx === qs.question.correctIndex;
            const dimmed = qs.revealed && !isCorrect;
            const highlighted = qs.revealed && isCorrect;

            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSoloAnswer?.(idx as 0 | 1 | 2 | 3)}
                disabled={qs.revealed}
                className={`flex items-center justify-between gap-4 p-5 rounded-2xl border-2 text-left transition-all ${
                  style.bg
                } ${
                  highlighted
                    ? 'border-white scale-[1.02] shadow-2xl'
                    : dimmed
                    ? 'opacity-35 border-transparent'
                    : `${style.border} hover:brightness-110`
                }`}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-xl bg-black/25 flex items-center justify-center font-mono font-bold text-xl shrink-0">
                    {style.shape}
                  </span>
                  <span className="font-display text-xl lg:text-2xl font-bold leading-snug">
                    {style.label}. {opt}
                  </span>
                </div>
                {highlighted && <CheckCircle2 className="w-7 h-7 shrink-0 text-white" />}
              </button>
            );
          })}
        </div>

        {/* Player Lock-in & Live Score Strip */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
          {room.players.map((p) => {
            const answered = Boolean(qs.answers[p.id]);
            const ansPts = qs.answers[p.id]?.points ?? 0;
            return (
              <div
                key={p.id}
                className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border ${
                  answered
                    ? 'bg-emerald-950/90 border-emerald-400/70'
                    : 'bg-slate-900/90 border-slate-700'
                }`}
              >
                <AvatarIcon avatar={p.avatar} color={p.color} size={32} />
                <div>
                  <div className="text-xs font-bold text-white">{p.nickname}</div>
                  <div className="font-mono text-xs text-slate-300 tabular-nums">
                    {p.score} pts {qs.revealed && answered ? `(+${ansPts})` : answered ? '· Terkunci' : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
