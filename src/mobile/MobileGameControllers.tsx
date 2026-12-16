import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw, Home, Trophy, Smartphone } from 'lucide-react';
import {
  computeBasketballShot,
  computeBowlingThrow,
  computeGolfPutt,
  computeSmashMoveFromTilt,
  computeSoccerKick,
  computeSteeringFromTilt,
} from '../shared/gameLogic';
import type { Player, RoomState, SensorEventPayload } from '../shared/types';

interface MobileGameControllersProps {
  room: RoomState;
  me: Player;
  sensorActive: boolean;
  fishingBiting: boolean;
  onEmitSensor: (payload: Omit<SensorEventPayload, 'playerId' | 'roomCode' | 'timestamp'>) => void;
  onSkipTutorial: () => void;
  onPlayAgain: () => void;
  onNextPentathlon: () => void;
  onBackToLobby: () => void;
}

export function MobileGameControllers({
  room,
  me,
  sensorActive,
  fishingBiting,
  onEmitSensor,
  onSkipTutorial,
  onPlayAgain,
  onNextPentathlon,
  onBackToLobby,
}: MobileGameControllersProps) {
  // Bowling state
  const [aimOffset, setAimOffset] = useState(0);
  const [holdingBowl, setHoldingBowl] = useState(false);
  const peakAccelRef = useRef(0);
  const lastRollDegRef = useRef(0);

  // Racing state
  const [throttle, setThrottle] = useState(false);
  const [brake, setBrake] = useState(false);
  const [touchSteer, setTouchSteer] = useState(0);
  const gyroSteerRef = useRef(0);
  const [steerPreview, setSteerPreview] = useState(0);

  // Fishing state
  const [reeling, setReeling] = useState(false);
  const [casted, setCasted] = useState(false);

  // Smash swing & tilt state (Tennis, Badminton, Pong)
  const lastSwingRef = useRef(0);
  const [smashTouchDir, setSmashTouchDir] = useState(0);
  const [smashTiltEnabled, setSmashTiltEnabled] = useState(true);
  const smashGyroRef = useRef(0);
  const [smashTiltPreview, setSmashTiltPreview] = useState(0);
  const lastSentSmashDirRef = useRef(0);

  // Golf state
  const [golfAngle, setGolfAngle] = useState(0);
  const [holdingPutter, setHoldingPutter] = useState(false);

  // Soccer state
  const [soccerAimX, setSoccerAimX] = useState(0);
  const [soccerAimY, setSoccerAimY] = useState(0.6);

  // Basketball state
  const [basketAimX, setBasketAimX] = useState(0);
  const [basketPower, setBasketPower] = useState(0.72);

  // Reset fishing local phase when game changes
  useEffect(() => {
    setCasted(false);
    setReeling(false);
  }, [room.phase, room.selectedGame]);

  // Real DeviceMotion & DeviceOrientation sensor listener (throttled ~25Hz)
  useEffect(() => {
    if (room.phase !== 'IN_GAME') return;

    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity || e.acceleration;
      if (!acc) return;
      const mag = Math.hypot(acc.x ?? 0, acc.y ?? 0, acc.z ?? 0);

      if ((room.selectedGame === 'bowling' && holdingBowl) || (room.selectedGame === 'golf' && holdingPutter)) {
        if (mag > peakAccelRef.current) peakAccelRef.current = mag;
      }

      const now = Date.now();
      if (room.selectedGame === 'smash' && mag > 19 && now - lastSwingRef.current > 320) {
        lastSwingRef.current = now;
        navigator.vibrate?.(40);
        onEmitSensor({
          type: 'smash_swing',
          swingAccel: mag,
          shotType: mag > 26 ? 'smash' : 'forehand',
        });
      }

      if (room.selectedGame === 'soccer' && mag > 21 && now - lastSwingRef.current > 600) {
        lastSwingRef.current = now;
        const kick = computeSoccerKick(mag, soccerAimX, lastRollDegRef.current / 45);
        navigator.vibrate?.(55);
        onEmitSensor({
          type: 'soccer_kick',
          aimX: kick.aimX,
          aimY: soccerAimY,
          power: kick.power,
          curve: kick.curve,
        });
      }

      if (room.selectedGame === 'basketball' && mag > 19 && now - lastSwingRef.current > 500) {
        lastSwingRef.current = now;
        const shot = computeBasketballShot(mag, basketAimX);
        navigator.vibrate?.(35);
        onEmitSensor({
          type: 'basketball_shoot',
          aimX: shot.aimX,
          power: shot.power,
          arc: shot.arc,
        });
      }

      if (room.selectedGame === 'fishing' && mag > 20 && now - lastSwingRef.current > 450) {
        lastSwingRef.current = now;
        if (!casted) {
          setCasted(true);
          navigator.vibrate?.(45);
          onEmitSensor({ type: 'fishing_cast', castPower: 0.85 });
        } else if (fishingBiting) {
          navigator.vibrate?.(60);
          onEmitSensor({ type: 'fishing_yank' });
        }
      }
    };

    const onOrientation = (e: DeviceOrientationEvent) => {
      const gamma = e.gamma ?? 0;
      const beta = e.beta ?? 0;
      lastRollDegRef.current = gamma;
      if (room.selectedGame === 'racing') {
        // Landscape orientation uses beta as steering tilt, fallback gamma
        const tilt = Math.abs(beta) > 2 ? beta : gamma;
        const val = computeSteeringFromTilt(tilt);
        gyroSteerRef.current = val;
        setSteerPreview(val);
      } else if (room.selectedGame === 'smash') {
        const val = smashTiltEnabled ? computeSmashMoveFromTilt(gamma, beta) : 0;
        smashGyroRef.current = val;
        setSmashTiltPreview(val);
      } else if (room.selectedGame === 'golf') {
        const angle = Math.round(computeSteeringFromTilt(gamma, 4, 38) * 60);
        setGolfAngle(angle);
        onEmitSensor({ type: 'golf_aim', aimAngle: angle });
      } else if (room.selectedGame === 'bowling') {
        const aim = Number(computeSteeringFromTilt(gamma, 5, 35).toFixed(2));
        setAimOffset(aim);
        onEmitSensor({ type: 'bowling_aim', aimOffset: aim });
      } else if (room.selectedGame === 'soccer') {
        const ax = Number(computeSteeringFromTilt(gamma, 5, 35).toFixed(2));
        setSoccerAimX(ax);
        onEmitSensor({ type: 'soccer_aim', aimX: ax, aimY: soccerAimY });
      } else if (room.selectedGame === 'basketball') {
        const ax = Number(computeSteeringFromTilt(gamma, 5, 35).toFixed(2));
        setBasketAimX(ax);
        onEmitSensor({ type: 'basketball_aim', aimX: ax });
      }
    };

    window.addEventListener('devicemotion', onMotion);
    window.addEventListener('deviceorientation', onOrientation);
    return () => {
      window.removeEventListener('devicemotion', onMotion);
      window.removeEventListener('deviceorientation', onOrientation);
    };
  }, [
    room.phase,
    room.selectedGame,
    holdingBowl,
    holdingPutter,
    casted,
    fishingBiting,
    soccerAimX,
    soccerAimY,
    basketAimX,
    smashTiltEnabled,
    onEmitSensor,
  ]);

  // Smash Court (Tennis / Badminton / Pong) 25Hz tilt + touch movement emitter
  useEffect(() => {
    if (room.phase !== 'IN_GAME' || room.selectedGame !== 'smash') return;
    const interval = setInterval(() => {
      const dir =
        smashTouchDir !== 0 ? smashTouchDir : smashTiltEnabled ? smashGyroRef.current : 0;
      if (dir !== 0 || lastSentSmashDirRef.current !== 0) {
        lastSentSmashDirRef.current = dir;
        onEmitSensor({ type: 'smash_move', moveDir: dir });
      }
    }, 40);
    return () => clearInterval(interval);
  }, [room.phase, room.selectedGame, smashTouchDir, smashTiltEnabled, onEmitSensor]);

  // Racing 25Hz (40ms) throttled emitter
  useEffect(() => {
    if (room.phase !== 'IN_GAME' || room.selectedGame !== 'racing') return;
    const interval = setInterval(() => {
      const steer = touchSteer !== 0 ? touchSteer : gyroSteerRef.current;
      onEmitSensor({
        type: 'racing_input',
        steer,
        throttle,
        brake,
      });
    }, 40);
    return () => clearInterval(interval);
  }, [room.phase, room.selectedGame, throttle, brake, touchSteer, onEmitSensor]);

  // Fishing reeling 20Hz pulse while button held
  useEffect(() => {
    if (room.phase !== 'IN_GAME' || room.selectedGame !== 'fishing' || !reeling) return;
    const interval = setInterval(() => {
      onEmitSensor({ type: 'fishing_reel', reeling: true });
    }, 50);
    return () => clearInterval(interval);
  }, [room.phase, room.selectedGame, reeling, onEmitSensor]);

  // Tutorial screen controller
  if (room.phase === 'TUTORIAL_OVERLAY') {
    return (
      <div className="min-h-screen w-full bg-[#0B1020] text-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
        <h1 className="font-display text-2xl font-extrabold text-white">
          Lihat Layar TV!
        </h1>
        <p className="text-sm text-slate-300 mt-2">
          Permainan akan segera dimulai. Siapkan posisi HP Anda.
        </p>
        {me.isLeader && (
          <button
            type="button"
            onClick={onSkipTutorial}
            className="mt-6 min-h-[48px] px-6 rounded-2xl bg-amber-400 text-slate-950 font-display font-bold text-base cursor-pointer"
          >
            Lewati & Mulai Sekarang
          </button>
        )}
      </div>
    );
  }

  // Podium screen controller
  if (room.phase === 'PODIUM') {
    const isPentathlonOngoing =
      room.pentathlonMode && room.pentathlonIndex + 1 < room.pentathlonQueue.length;
    return (
      <div className="min-h-screen w-full bg-[#0B1020] text-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto space-y-5">
        <Trophy className="w-14 h-14 text-amber-400" />
        <div>
          <h1 className="font-display text-2xl font-extrabold text-white">
            Permainan Selesai!
          </h1>
          <p className="text-sm text-slate-300 mt-1">
            Skor Anda: <span className="font-mono font-bold text-amber-400">{me.score}</span> poin
          </p>
        </div>

        {me.isLeader ? (
          <div className="w-full space-y-3 pt-2">
            {isPentathlonOngoing ? (
              <button
                type="button"
                onClick={onNextPentathlon}
                className="w-full min-h-[52px] rounded-2xl bg-amber-400 text-slate-950 font-display font-extrabold text-base cursor-pointer"
              >
                Lanjut Game Berikutnya
              </button>
            ) : (
              <button
                type="button"
                onClick={onPlayAgain}
                className="w-full min-h-[52px] rounded-2xl bg-amber-400 text-slate-950 font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" />
                <span>Main Lagi</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToLobby}
              className="w-full min-h-[48px] rounded-2xl bg-slate-800 text-white border border-slate-700 font-semibold text-base flex items-center justify-center gap-2 cursor-pointer"
            >
              <Home className="w-5 h-5" />
              <span>Kembali ke Lobi</span>
            </button>
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            Menunggu Party Leader memilih langkah selanjutnya...
          </p>
        )}
      </div>
    );
  }

  // IN_GAME Controllers
  return (
    <div className="min-h-screen w-full bg-[#0B1020] text-[#F8FAFC] flex flex-col justify-between p-4 max-w-lg mx-auto select-none">
      {/* Compact Player Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <span
            className="w-3 h-3 rounded-full shrink-0"
            style={{ backgroundColor: me.color }}
          />
          <span className="font-display font-bold text-sm text-white">{me.nickname}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-sm font-bold text-amber-400 tabular-nums">
            {me.score} pts
          </span>
          {me.isLeader && (
            <button
              type="button"
              onClick={onBackToLobby}
              className="min-h-[36px] px-2.5 rounded-lg bg-slate-800 text-xs text-slate-300 border border-slate-700 cursor-pointer"
            >
              Lobi
            </button>
          )}
        </div>
      </div>

      {/* 1. BOWLING CONTROLLER */}
      {room.selectedGame === 'bowling' && (() => {
        const isMyTurn = !room.activeTurnPlayerId || room.activeTurnPlayerId === me.id;
        return (
          <div className="flex-1 flex flex-col justify-between py-4 gap-5">
            <div className="text-center">
              <h2 className="font-display text-xl font-bold text-white">
                {isMyTurn ? 'Giliran Anda Melempar!' : 'Tunggu Giliran Pemain Lain'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {sensorActive
                  ? 'Geser arah lalu tahan & ayun HP ke atas'
                  : 'Mode Sentuh: Geser arah lalu tekan Lempar'}
              </p>
            </div>

            <div className="bg-[#12192E] border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Kiri</span>
                <span className="font-semibold text-amber-400">Arah Bola</span>
                <span>Kanan</span>
              </div>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={aimOffset}
                disabled={!isMyTurn}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setAimOffset(val);
                  onEmitSensor({ type: 'bowling_aim', aimOffset: val });
                }}
                aria-label="Arah Lemparan Bowling"
                className="w-full accent-amber-400 h-10 cursor-pointer"
              />
            </div>

            <div className="space-y-3">
              <button
                type="button"
                disabled={!isMyTurn}
                onPointerDown={() => {
                  peakAccelRef.current = 16;
                  setHoldingBowl(true);
                }}
                onPointerUp={() => {
                  if (!holdingBowl) return;
                  setHoldingBowl(false);
                  const res = computeBowlingThrow(
                    peakAccelRef.current,
                    lastRollDegRef.current,
                    aimOffset,
                  );
                  navigator.vibrate?.(50);
                  onEmitSensor({
                    type: 'bowling_throw',
                    aimOffset: res.aimOffset,
                    power: res.power,
                    spin: res.spin,
                  });
                }}
                className={`w-full min-h-[160px] rounded-3xl font-display text-2xl font-extrabold transition-all cursor-pointer disabled:opacity-40 ${
                  holdingBowl
                    ? 'bg-emerald-400 text-slate-950 scale-[0.98]'
                    : 'bg-amber-400 text-slate-950'
                }`}
              >
                {holdingBowl ? 'AYUNKAN & LEPAS!' : 'TAHAN & AYUN BOLA'}
              </button>

              <button
                type="button"
                disabled={!isMyTurn}
                onClick={() => {
                  navigator.vibrate?.(45);
                  onEmitSensor({
                    type: 'bowling_throw',
                    aimOffset,
                    power: 0.85,
                    spin: aimOffset * 0.2,
                  });
                }}
                className="w-full min-h-[48px] rounded-xl bg-slate-800 border border-slate-700 text-sm font-semibold text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                Lempar Cepat (Mode Sentuh)
              </button>
            </div>
          </div>
        );
      })()}

      {/* 2. SMASH COURT CONTROLLER (TENNIS, BADMINTON, PONG) */}
      {room.selectedGame === 'smash' && (() => {
        const sportTitle =
          room.smashSport === 'tennis'
            ? 'Tennis'
            : room.smashSport === 'badminton'
            ? 'Badminton'
            : 'Pong';
        const activeTiltVal =
          smashTouchDir !== 0 ? smashTouchDir : smashTiltEnabled ? smashTiltPreview : 0;

        return (
          <div className="flex-1 flex flex-col justify-between py-4 gap-3.5">
            <div className="text-center space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-white">
                  Smash Court · {sportTitle}
                </h2>
                <button
                  type="button"
                  onClick={async () => {
                    if (!smashTiltEnabled) {
                      try {
                        const dor = DeviceOrientationEvent as unknown as {
                          requestPermission?: () => Promise<'granted' | 'denied'>;
                        };
                        if (typeof dor?.requestPermission === 'function') {
                          const res = await dor.requestPermission();
                          if (res !== 'granted') return;
                        }
                      } catch {
                        // Ignore unsupported platforms
                      }
                    }
                    setSmashTiltEnabled((prev) => {
                      const next = !prev;
                      if (!next) {
                        smashGyroRef.current = 0;
                        setSmashTiltPreview(0);
                      }
                      return next;
                    });
                  }}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                    smashTiltEnabled
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{smashTiltEnabled ? 'Miring HP: Aktif' : 'Miring HP: Mati'}</span>
                </button>
              </div>

              <p className="text-xs text-slate-400">
                {room.smashSport === 'pong'
                  ? 'Miringkan HP kiri/kanan untuk menggeser paddle! Ayun/ketuk untuk Power Smash.'
                  : 'Miringkan HP kiri/kanan untuk bergerak & ayunkan saat bola mendekat.'}
              </p>

              {/* Live Tilt Indicator Bar */}
              <div className="h-2.5 w-full bg-slate-800 rounded-full relative overflow-hidden">
                <div
                  className="w-6 h-full bg-emerald-400 rounded-full absolute top-0 -translate-x-1/2 transition-all duration-75"
                  style={{
                    left: `${50 + activeTiltVal * 44}%`,
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  navigator.vibrate?.(50);
                  onEmitSensor({ type: 'smash_swing', swingAccel: 26, shotType: 'smash' });
                }}
                className="min-h-[132px] rounded-3xl bg-emerald-500 active:scale-[0.97] text-slate-950 font-display text-xl font-extrabold cursor-pointer"
              >
                {room.smashSport === 'pong' ? 'POWER SMASH!' : 'SMASH!'}
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.vibrate?.(35);
                  onEmitSensor({ type: 'smash_swing', swingAccel: 18, shotType: 'lob' });
                }}
                className="min-h-[132px] rounded-3xl bg-sky-400 active:scale-[0.97] text-slate-950 font-display text-xl font-extrabold cursor-pointer"
              >
                {room.smashSport === 'pong' ? 'SPIN SHOT' : 'LOB / FOREHAND'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onPointerDown={() => setSmashTouchDir(-1)}
                onPointerUp={() => setSmashTouchDir(0)}
                onPointerLeave={() => setSmashTouchDir(0)}
                className="min-h-[72px] rounded-2xl bg-slate-800 active:bg-slate-700 border border-slate-700 flex items-center justify-center gap-2 font-bold text-lg cursor-pointer"
              >
                <ArrowLeft className="w-6 h-6" />
                <span>Kiri</span>
              </button>
              <button
                type="button"
                onPointerDown={() => setSmashTouchDir(1)}
                onPointerUp={() => setSmashTouchDir(0)}
                onPointerLeave={() => setSmashTouchDir(0)}
                className="min-h-[72px] rounded-2xl bg-slate-800 active:bg-slate-700 border border-slate-700 flex items-center justify-center gap-2 font-bold text-lg cursor-pointer"
              >
                <span>Kanan</span>
                <ArrowRight className="w-6 h-6" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* 3. POCKET GP RACING CONTROLLER */}
      {room.selectedGame === 'racing' && (
        <div className="flex-1 flex flex-col justify-between py-4 gap-4">
          <div className="text-center">
            <h2 className="font-display text-lg font-bold text-white">
              Setir Miring · Pocket GP
            </h2>
            <p className="text-xs text-slate-400">
              Miringkan HP kiri/kanan seperti setir (atau gunakan tombol panah)
            </p>
            <div className="mt-2 h-2.5 w-full bg-slate-800 rounded-full relative overflow-hidden">
              <div
                className="w-6 h-full bg-amber-400 rounded-full absolute top-0 transition-transform"
                style={{
                  left: '50%',
                  transform: `translateX(calc(-50% + ${(touchSteer || steerPreview) * 110}px))`,
                }}
              />
            </div>
          </div>

          {/* Touch Steer Fallback */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onPointerDown={() => setTouchSteer(-1)}
              onPointerUp={() => setTouchSteer(0)}
              onPointerLeave={() => setTouchSteer(0)}
              className="min-h-[60px] rounded-2xl bg-slate-800 active:bg-slate-700 border border-slate-700 flex items-center justify-center gap-2 font-bold cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
              <span>Belok Kiri</span>
            </button>
            <button
              type="button"
              onPointerDown={() => setTouchSteer(1)}
              onPointerUp={() => setTouchSteer(0)}
              onPointerLeave={() => setTouchSteer(0)}
              className="min-h-[60px] rounded-2xl bg-slate-800 active:bg-slate-700 border border-slate-700 flex items-center justify-center gap-2 font-bold cursor-pointer"
            >
              <span>Belok Kanan</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>

          {/* Gas & Brake Pedals */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onPointerDown={() => setBrake(true)}
              onPointerUp={() => setBrake(false)}
              onPointerLeave={() => setBrake(false)}
              className={`min-h-[140px] rounded-3xl font-display text-xl font-extrabold border transition-colors cursor-pointer ${
                brake
                  ? 'bg-rose-500 text-white border-rose-300'
                  : 'bg-rose-950/60 text-rose-200 border-rose-700/60'
              }`}
            >
              REM
            </button>
            <button
              type="button"
              onPointerDown={() => setThrottle(true)}
              onPointerUp={() => setThrottle(false)}
              onPointerLeave={() => setThrottle(false)}
              className={`min-h-[140px] rounded-3xl font-display text-2xl font-extrabold transition-colors cursor-pointer ${
                throttle
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-emerald-500 text-slate-950'
              }`}
            >
              GAS!
            </button>
          </div>
        </div>
      )}

      {/* 4. LAKE MASTER FISHING CONTROLLER */}
      {room.selectedGame === 'fishing' && (
        <div className="flex-1 flex flex-col justify-between py-4 gap-4">
          <div className="text-center">
            <h2 className="font-display text-xl font-bold text-white">
              Lake Master Fishing
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {fishingBiting
                ? 'IKAN MENGGIGIT! SENTAK SEKARANG!'
                : 'Lempar kail, tunggu getaran, lalu sentak & gulung!'}
            </p>
          </div>

          {fishingBiting && (
            <div className="p-4 rounded-2xl bg-amber-400 text-slate-950 font-display font-extrabold text-center text-lg animate-pulse">
              ADA GIGITAN! TEKAN SENTAK!
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                setCasted(true);
                navigator.vibrate?.(45);
                onEmitSensor({ type: 'fishing_cast', castPower: 0.85 });
              }}
              className="w-full min-h-[72px] rounded-2xl bg-sky-500 active:scale-[0.98] text-slate-950 font-display text-lg font-extrabold cursor-pointer"
            >
              LEMPAR KAIL
            </button>

            <button
              type="button"
              onClick={() => {
                navigator.vibrate?.(70);
                onEmitSensor({ type: 'fishing_yank' });
              }}
              className={`w-full min-h-[84px] rounded-2xl font-display text-xl font-extrabold cursor-pointer ${
                fishingBiting
                  ? 'bg-rose-500 text-white'
                  : 'bg-slate-800 text-slate-200 border border-slate-700'
              }`}
            >
              SENTAK KE ATAS!
            </button>

            <button
              type="button"
              onPointerDown={() => setReeling(true)}
              onPointerUp={() => setReeling(false)}
              onPointerLeave={() => setReeling(false)}
              className={`w-full min-h-[96px] rounded-3xl font-display text-xl font-extrabold transition-colors cursor-pointer ${
                reeling ? 'bg-emerald-400 text-slate-950' : 'bg-amber-400 text-slate-950'
              }`}
            >
              {reeling ? 'MENGGULUNG SENAR...' : 'TAHAN UNTUK GULUNG'}
            </button>
          </div>
        </div>
      )}

      {/* 5. FAMILY BRAIN QUIZ CONTROLLER */}
      {room.selectedGame === 'quiz' && (() => {
        const qs = room.quizState;
        const myAns = qs?.answers[me.id];
        const buttons = [
          { idx: 0 as const, label: 'A', shape: '▲', cls: 'bg-rose-600 border-rose-400' },
          { idx: 1 as const, label: 'B', shape: '◆', cls: 'bg-sky-600 border-sky-400' },
          { idx: 2 as const, label: 'C', shape: '●', cls: 'bg-amber-400 text-slate-950 border-amber-200' },
          { idx: 3 as const, label: 'D', shape: '■', cls: 'bg-emerald-600 border-emerald-400' },
        ];

        return (
          <div className="flex-1 flex flex-col justify-between py-4 gap-4">
            <div className="text-center">
              <div className="text-xs font-semibold text-amber-400">
                {qs ? `Soal ${qs.questionIndex + 1} / ${qs.totalQuestions}` : 'Kuis Keluarga'}
              </div>
              <h2 className="font-display text-xl font-bold text-white mt-1">
                {qs?.revealed
                  ? myAns
                    ? myAns.points > 0
                      ? `Benar! +${myAns.points} poin`
                      : 'Kurang tepat! Tetap semangat'
                    : 'Waktu habis!'
                  : myAns
                  ? 'Jawaban terkunci! Lihat layar TV'
                  : 'Pilih jawaban tercepat!'}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 flex-1 max-h-[380px]">
              {buttons.map((b) => {
                const picked = myAns?.optionIndex === b.idx;
                return (
                  <button
                    key={b.idx}
                    type="button"
                    disabled={Boolean(myAns) || Boolean(qs?.revealed)}
                    onClick={() => {
                      navigator.vibrate?.(40);
                      onEmitSensor({ type: 'quiz_answer', optionIndex: b.idx });
                    }}
                    className={`rounded-3xl border-2 flex flex-col items-center justify-center gap-2 font-display text-3xl font-extrabold transition-all cursor-pointer disabled:opacity-45 ${
                      b.cls
                    } ${picked ? 'ring-4 ring-white opacity-100!' : ''}`}
                  >
                    <span className="text-4xl">{b.shape}</span>
                    <span>{b.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* 6. SUNSET FAIRWAY GOLF CONTROLLER */}
      {room.selectedGame === 'golf' && (() => {
        const isMyTurn = !room.activeTurnPlayerId || room.activeTurnPlayerId === me.id;
        return (
          <div className="flex-1 flex flex-col justify-between py-4 gap-4">
            <div className="text-center">
              <h2 className="font-display text-xl font-bold text-white">
                {isMyTurn ? 'Giliran Anda Memukul!' : 'Tunggu Giliran Pemain Lain'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Atur arah lalu tahan & ayun HP seperti stik golf
              </p>
            </div>

            <div className="bg-[#12192E] border border-slate-800 rounded-2xl p-4 space-y-2">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Kiri (-60°)</span>
                <span className="font-semibold text-emerald-400">Arah: {golfAngle}°</span>
                <span>Kanan (+60°)</span>
              </div>
              <input
                type="range"
                min={-60}
                max={60}
                step={3}
                value={golfAngle}
                disabled={!isMyTurn}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setGolfAngle(val);
                  onEmitSensor({ type: 'golf_aim', aimAngle: val });
                }}
                aria-label="Arah Pukulan Golf"
                className="w-full accent-emerald-400 h-10 cursor-pointer"
              />
            </div>

            <div className="space-y-3">
              <button
                type="button"
                disabled={!isMyTurn}
                onPointerDown={() => {
                  peakAccelRef.current = 15;
                  setHoldingPutter(true);
                }}
                onPointerUp={() => {
                  if (!holdingPutter) return;
                  setHoldingPutter(false);
                  const res = computeGolfPutt(peakAccelRef.current, golfAngle);
                  navigator.vibrate?.(45);
                  onEmitSensor({
                    type: 'golf_swing',
                    aimAngle: res.aimAngle,
                    power: res.power,
                  });
                }}
                className={`w-full min-h-[140px] rounded-3xl font-display text-2xl font-extrabold transition-all cursor-pointer disabled:opacity-40 ${
                  holdingPutter
                    ? 'bg-emerald-400 text-slate-950 scale-[0.98]'
                    : 'bg-amber-400 text-slate-950'
                }`}
              >
                {holdingPutter ? 'AYUN PUTTER & LEPAS!' : 'TAHAN & AYUN PUTTER'}
              </button>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Pelan', power: 0.35 },
                  { label: 'Sedang', power: 0.65 },
                  { label: 'Kuat', power: 0.92 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={!isMyTurn}
                    onClick={() => {
                      navigator.vibrate?.(40);
                      onEmitSensor({
                        type: 'golf_swing',
                        aimAngle: golfAngle,
                        power: preset.power,
                      });
                    }}
                    className="min-h-[48px] rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    Pukul {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* 7. STRIKER PENALTY SOCCER CONTROLLER */}
      {room.selectedGame === 'soccer' && (() => {
        const isKicker = !room.activeTurnPlayerId || room.activeTurnPlayerId === me.id;
        return isKicker ? (
          <div className="flex-1 flex flex-col justify-between py-4 gap-4">
            <div className="text-center">
              <h2 className="font-display text-xl font-bold text-white">
                Giliran Anda Menendang!
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Bidik sudut gawang lalu ayun HP atau tekan tombol tendang
              </p>
            </div>

            <div className="bg-[#12192E] border border-slate-800 rounded-2xl p-4 space-y-3">
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Pojok Kiri</span>
                  <span className="font-semibold text-lime-400">Horizontal</span>
                  <span>Pojok Kanan</span>
                </div>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={soccerAimX}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setSoccerAimX(val);
                    onEmitSensor({ type: 'soccer_aim', aimX: val, aimY: soccerAimY });
                  }}
                  aria-label="Arah Horizontal Tendangan"
                  className="w-full accent-lime-400 h-9 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Bawah</span>
                  <span className="font-semibold text-lime-400">Tinggi Bola</span>
                  <span>Atas</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={soccerAimY}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setSoccerAimY(val);
                    onEmitSensor({ type: 'soccer_aim', aimX: soccerAimX, aimY: val });
                  }}
                  aria-label="Tinggi Tendangan"
                  className="w-full accent-lime-400 h-9 cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  navigator.vibrate?.(55);
                  onEmitSensor({
                    type: 'soccer_kick',
                    aimX: soccerAimX,
                    aimY: soccerAimY,
                    power: 0.9,
                    curve: 0,
                  });
                }}
                className="min-h-[120px] rounded-3xl bg-lime-400 active:scale-[0.97] text-slate-950 font-display text-xl font-extrabold cursor-pointer"
              >
                TENDANG KERAS!
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.vibrate?.(50);
                  onEmitSensor({
                    type: 'soccer_kick',
                    aimX: soccerAimX,
                    aimY: soccerAimY,
                    power: 0.78,
                    curve: soccerAimX > 0 ? -0.6 : 0.6,
                  });
                }}
                className="min-h-[120px] rounded-3xl bg-amber-400 active:scale-[0.97] text-slate-950 font-display text-xl font-extrabold cursor-pointer"
              >
                TENDANG LENGKUNG
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col justify-between py-4 gap-4">
            <div className="text-center">
              <h2 className="font-display text-xl font-bold text-white">
                Anda Jadi Kiper!
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Pilih arah lompatan untuk menepis bola lawan
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: 'Lompat Kiri', dir: -1 as const },
                { label: 'Tengah', dir: 0 as const },
                { label: 'Lompat Kanan', dir: 1 as const },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => {
                    navigator.vibrate?.(35);
                    onEmitSensor({ type: 'soccer_dive', diveDir: btn.dir });
                  }}
                  className="min-h-[150px] rounded-2xl bg-sky-500 active:bg-sky-400 text-slate-950 font-display font-extrabold text-base p-2 cursor-pointer"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      {/* 8. SWISH HOOPS BASKETBALL CONTROLLER */}
      {room.selectedGame === 'basketball' && (
        <div className="flex-1 flex flex-col justify-between py-4 gap-4">
          <div className="text-center">
            <h2 className="font-display text-xl font-bold text-white">
              Swish Hoops Basket
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Ayun HP ke atas atau atur kekuatan & tekan Tembak!
            </p>
          </div>

          <div className="bg-[#12192E] border border-slate-800 rounded-2xl p-4 space-y-3">
            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Kiri</span>
                <span className="font-semibold text-orange-400">Posisi Lempar</span>
                <span>Kanan</span>
              </div>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={basketAimX}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setBasketAimX(val);
                  onEmitSensor({ type: 'basketball_aim', aimX: val });
                }}
                aria-label="Posisi Tembakan Basket"
                className="w-full accent-orange-400 h-9 cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Pendek</span>
                <span className="font-semibold text-amber-400">
                  Kekuatan ({Math.round(basketPower * 100)}%)
                </span>
                <span>Jauh</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={1}
                step={0.02}
                value={basketPower}
                onChange={(e) => setBasketPower(Number(e.target.value))}
                aria-label="Kekuatan Tembakan Basket"
                className="w-full accent-amber-400 h-9 cursor-pointer"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              navigator.vibrate?.(40);
              onEmitSensor({
                type: 'basketball_shoot',
                aimX: basketAimX,
                power: basketPower,
                arc: 0.78,
              });
            }}
            className="w-full min-h-[150px] rounded-3xl bg-orange-500 active:scale-[0.97] text-slate-950 font-display text-2xl font-extrabold cursor-pointer"
          >
            TEMBAK KE RING!
          </button>
        </div>
      )}
    </div>
  );
}
