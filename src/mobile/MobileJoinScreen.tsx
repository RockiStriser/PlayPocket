import { useState, type FormEvent } from 'react';
import { Smartphone } from 'lucide-react';
import { AvatarIcon } from '../components/AvatarIcon';
import { normalizeRoomCode, sanitizeNickname } from '../shared/gameLogic';
import { AVATAR_LIST, PLAYER_COLORS, type AvatarId } from '../shared/types';

interface MobileJoinScreenProps {
  initialRoomCode: string;
  joining: boolean;
  errorMsg: string | null;
  onJoin: (payload: {
    roomCode: string;
    nickname: string;
    avatar: AvatarId;
    color: string;
    sensorGranted: boolean;
  }) => void;
}

export function MobileJoinScreen({
  initialRoomCode,
  joining,
  errorMsg,
  onJoin,
}: MobileJoinScreenProps) {
  const [roomCode, setRoomCode] = useState(normalizeRoomCode(initialRoomCode));
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<AvatarId>('fox');
  const [color, setColor] = useState<string>(PLAYER_COLORS[0].hex);
  const [localError, setLocalError] = useState<string | null>(null);

  const requestMotionPermission = async (): Promise<boolean> => {
    try {
      const dm = DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      const dor = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      let granted = true;
      if (typeof dm?.requestPermission === 'function') {
        const res = await dm.requestPermission();
        granted = granted && res === 'granted';
      }
      if (typeof dor?.requestPermission === 'function') {
        const res = await dor.requestPermission();
        granted = granted && res === 'granted';
      }
      return granted;
    } catch {
      return false;
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizeRoomCode(roomCode);
    const cleanName = sanitizeNickname(nickname);
    if (cleanCode.length !== 4) {
      setLocalError('Masukkan 4 huruf Kode Ruangan yang tampil di layar TV.');
      return;
    }
    if (!cleanName) {
      setLocalError('Masukkan nama panggilan Anda (maks. 12 karakter).');
      return;
    }
    setLocalError(null);
    const sensorGranted = await requestMotionPermission();
    onJoin({
      roomCode: cleanCode,
      nickname: cleanName,
      avatar,
      color,
      sensorGranted,
    });
  };

  const displayError = localError || errorMsg;

  return (
    <div className="min-h-screen w-full bg-[#0B1020] text-[#F8FAFC] flex items-center justify-center p-4 sm:p-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-[#12192E] border border-slate-800 rounded-3xl p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-white leading-none">
              PocketParty Kontroler
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Masuk instan tanpa login · HP Anda adalah stik game
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <div>
            <label htmlFor="room-code-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Kode Ruangan TV (4 Huruf)
            </label>
            <input
              id="room-code-input"
              type="text"
              maxLength={4}
              value={roomCode}
              onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
              placeholder="Contoh: KLMN"
              className="w-full h-12 px-4 rounded-xl bg-slate-900 border border-slate-700 font-mono text-xl font-bold tracking-[0.25em] uppercase text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label htmlFor="nickname-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Nama Panggilan (Maks. 12 huruf)
            </label>
            <input
              id="nickname-input"
              type="text"
              maxLength={12}
              value={nickname}
              onChange={(e) => setNickname(e.target.value.slice(0, 12))}
              placeholder="Misal: Ayah, Budi, Adik"
              className="w-full h-12 px-4 rounded-xl bg-slate-900 border border-slate-700 text-base font-medium text-white focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {/* Avatar Picker */}
        <div>
          <span className="block text-xs font-semibold text-slate-300 mb-2">
            Pilih Karakter
          </span>
          <div className="grid grid-cols-4 gap-2">
            {AVATAR_LIST.map((item) => {
              const selected = avatar === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAvatar(item.id)}
                  aria-label={item.label}
                  aria-pressed={selected}
                  className={`min-h-[54px] rounded-xl border flex flex-col items-center justify-center p-1.5 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-slate-800 border-amber-400'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <AvatarIcon avatar={item.id} color={color} size={34} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Color Swatches */}
        <div>
          <span className="block text-xs font-semibold text-slate-300 mb-2">
            Warna Pemain
          </span>
          <div className="flex items-center justify-between gap-1.5">
            {PLAYER_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setColor(c.hex)}
                aria-label={c.name}
                aria-pressed={color === c.hex}
                className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer"
              >
                <span
                  className={`w-8 h-8 rounded-full transition-transform ${
                    color === c.hex
                      ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#12192E]'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              </button>
            ))}
          </div>
        </div>

        {displayError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs font-medium text-rose-200"
          >
            {displayError}
          </div>
        )}

        <button
          type="submit"
          disabled={joining}
          className="w-full min-h-[52px] rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.98] disabled:opacity-60 text-slate-950 font-display font-extrabold text-base transition-all cursor-pointer"
        >
          {joining ? 'Menghubungkan...' : 'Izinkan Sensor & Gabung'}
        </button>
      </form>
    </div>
  );
}
