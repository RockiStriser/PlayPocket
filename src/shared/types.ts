export type GameId =
  | 'bowling'
  | 'smash'
  | 'racing'
  | 'fishing'
  | 'quiz'
  | 'golf'
  | 'soccer'
  | 'basketball';

export type SmashSport = 'tennis' | 'badminton' | 'pong';

export interface GameMapOption {
  id: string;
  name: string;
  tagline: string;
  accentHex: string;
}

export const GAME_MAPS: Record<GameId, GameMapOption[]> = {
  bowling: [
    { id: 'classic', name: 'Maple Lounge', tagline: 'Lintasan kayu maple klasik & neon biru', accentHex: '#F59E0B' },
    { id: 'cyber', name: 'Cyber Neon Alley', tagline: 'Arena malam futuristik dengan lampu magenta-cyan', accentHex: '#06B6D4' },
    { id: 'bamboo', name: 'Zen Bamboo Alley', tagline: 'Nuansa bambu hangat & lentera giok', accentHex: '#10B981' },
  ],
  smash: [
    { id: 'emerald', name: 'Emerald Stadium', tagline: 'Lapangan hijau turnamen di tengah taman pinus', accentHex: '#10B981' },
    { id: 'clay', name: 'Sunset Clay Arena', tagline: 'Lapangan tanah liat merah di bawah cahaya senja', accentHex: '#F97316' },
    { id: 'midnight', name: 'Midnight Neon Court', tagline: 'Arena gelap bercahaya neon ideal untuk Pong & Smash', accentHex: '#38BDF8' },
  ],
  racing: [
    { id: 'meadow', name: 'Emerald GP Circuit', tagline: 'Sirkuit lembah hijau klasik dengan tikungan cepat', accentHex: '#22C55E' },
    { id: 'canyon', name: 'Sunset Canyon Loop', tagline: 'Sirkuit ngarai gurun cepat dengan tikungan lebar', accentHex: '#F97316' },
    { id: 'frost', name: 'Alpine Frost Peak', tagline: 'Trek pegunungan bersalju dengan S-curve teknis', accentHex: '#38BDF8' },
  ],
  fishing: [
    { id: 'sunset', name: 'Golden Sunset Lake', tagline: 'Danau senja keemasan dengan dermaga kayu hangat', accentHex: '#F59E0B' },
    { id: 'mist', name: 'Misty Alpine Fjord', tagline: 'Teluk kabut pegunungan batu & air safir dalam', accentHex: '#0EA5E9' },
    { id: 'sakura', name: 'Sakura Twilight Pond', tagline: 'Kolam malam bunga sakura & cahaya lentera', accentHex: '#F43F5E' },
  ],
  quiz: [
    { id: 'studio', name: 'Prime-Time Studio', tagline: 'Panggung TV malam bernuansa biru & emas', accentHex: '#0EA5E9' },
    { id: 'cyber', name: 'Cyber Trivia Dome', tagline: 'Kubah kuis neon ungu-cyan berenergi tinggi', accentHex: '#8B5CF6' },
    { id: 'royal', name: 'Royal Golden Hall', tagline: 'Aula megah beludru merah & panggung emas', accentHex: '#F59E0B' },
  ],
  golf: [
    { id: 'parkland', name: 'Green Parkland', tagline: 'Padang rumput hijau dengan kolam & pepohonan pinus', accentHex: '#22C55E' },
    { id: 'desert', name: 'Oasis Dunes', tagline: 'Padang gurun pasir keemasan dengan rintangan oasis', accentHex: '#F59E0B' },
    { id: 'night', name: 'Neon Glow Links', tagline: 'Lapangan golf malam dengan rel & bendera bercahaya', accentHex: '#06B6D4' },
  ],
  soccer: [
    { id: 'night', name: 'Championship Night', tagline: 'Stadion malam berstandar juara di bawah sorot lampu', accentHex: '#38BDF8' },
    { id: 'day', name: 'Sunny Derby Pitch', tagline: 'Pertandingan sore cerah di rumput stadion terbuka', accentHex: '#84CC16' },
    { id: 'street', name: 'Rooftop Street Cage', tagline: 'Arena futsal atap kota dengan pagar & lampu senja', accentHex: '#F97316' },
  ],
  basketball: [
    { id: 'pro', name: 'Hardwood Pro Arena', tagline: 'Arena indoor kayu parket standar kejuaraan', accentHex: '#F97316' },
    { id: 'street', name: 'Sunset Streetball', tagline: 'Lapangan beton atap gedung di sore keemasan', accentHex: '#F59E0B' },
    { id: 'neon', name: 'Cyber Dunk Dome', tagline: 'Lapangan hitam glossy dengan garis & ring neon LED', accentHex: '#06B6D4' },
  ],
};

export type RoomPhase = 'LOBBY' | 'TUTORIAL_OVERLAY' | 'IN_GAME' | 'PODIUM';

export type AvatarId =
  | 'fox'
  | 'cat'
  | 'panda'
  | 'frog'
  | 'lion'
  | 'owl'
  | 'octo'
  | 'dino';

export interface PlayerColor {
  id: string;
  name: string;
  hex: string;
  softBg: string;
}

export const PLAYER_COLORS: PlayerColor[] = [
  { id: 'coral', name: 'Merah Koral', hex: '#F43F5E', softBg: 'rgba(244,63,94,0.16)' },
  { id: 'sky', name: 'Biru Langit', hex: '#0EA5E9', softBg: 'rgba(14,165,233,0.16)' },
  { id: 'amber', name: 'Kuning Emas', hex: '#F59E0B', softBg: 'rgba(245,158,11,0.16)' },
  { id: 'emerald', name: 'Hijau Daun', hex: '#10B981', softBg: 'rgba(16,185,129,0.16)' },
  { id: 'violet', name: 'Ungu Anggur', hex: '#8B5CF6', softBg: 'rgba(139,92,246,0.16)' },
  { id: 'orange', name: 'Jingga Jeruk', hex: '#F97316', softBg: 'rgba(249,115,22,0.16)' },
];

export const AVATAR_LIST: { id: AvatarId; label: string }[] = [
  { id: 'fox', label: 'Rubah' },
  { id: 'cat', label: 'Kucing' },
  { id: 'panda', label: 'Panda' },
  { id: 'frog', label: 'Katak' },
  { id: 'lion', label: 'Singa' },
  { id: 'owl', label: 'Burung Hantu' },
  { id: 'octo', label: 'Gurita' },
  { id: 'dino', label: 'Dino' },
];

export interface GameCatalogItem {
  id: GameId;
  title: string;
  subtitle: string;
  playersLabel: string;
  sensorLabel: string;
  safetyWarning: boolean;
  tutorialSteps: string[];
  accentHex: string;
}

export const GAMES_CATALOG: GameCatalogItem[] = [
  {
    id: 'bowling',
    title: 'Pin Party Bowling',
    subtitle: 'Ayunkan HP seperti melempar bola boling untuk merobohkan 10 pin.',
    playersLabel: '1–4 Pemain Bergantian',
    sensorLabel: 'Tahan & Ayun HP',
    safetyWarning: true,
    tutorialSteps: [
      'Pilih arah lemparan menggunakan geser kiri/kanan di layar HP.',
      'Tahan tombol LEMPAR dengan ibu jari, ayunkan HP dari bawah ke atas.',
      'Lepaskan tombol tepat di puncak ayunan untuk meluncurkan bola!',
    ],
    accentHex: '#F59E0B',
  },
  {
    id: 'smash',
    title: 'Smash Court',
    subtitle: 'Duel Tennis, Badminton, atau Pong 3D! Miringkan HP untuk bergerak & ayun raket.',
    playersLabel: '1–4 Pemain (1v1 / 2v2)',
    sensorLabel: 'Miring HP & Ayun',
    safetyWarning: true,
    tutorialSteps: [
      'Miringkan HP ke kiri atau kanan (atau tekan panah) untuk menggeser pemain/paddle.',
      'Di Tennis & Badminton, ayunkan HP saat bola masuk lingkaran target untuk Smash!',
      'Di mode Pong, pantulkan bola dengan paddle dan ayun HP untuk pukulan turbo!',
    ],
    accentHex: '#10B981',
  },
  {
    id: 'racing',
    title: 'Pocket GP Racing',
    subtitle: 'Balapan sirkuit keluarga! Miringkan HP sebagai setir + pedal Gas/Rem.',
    playersLabel: '1–4 Pemain Split-View',
    sensorLabel: 'Setir Miring Landscape',
    safetyWarning: false,
    tutorialSteps: [
      'Pegang HP secara horizontal (landscape) layaknya setir mobil.',
      'Miringkan kiri atau kanan untuk berbelok melewati tikungan.',
      'Tekan pedal GAS di kanan dan REM/DRIFT di kiri.',
    ],
    accentHex: '#0EA5E9',
  },
  {
    id: 'fishing',
    title: 'Lake Master Fishing',
    subtitle: 'Lempar kail, tunggu getaran ikan, sentak ke atas dan gulung senar!',
    playersLabel: '1–4 Pemain Bersamaan',
    sensorLabel: 'Lempar, Sentak & Gulung',
    safetyWarning: true,
    tutorialSteps: [
      'Ayunkan HP ke depan (atau geser ke atas) untuk melempar kail ke danau.',
      'Tunggu sampai pelampung bergetar & HP memberi sinyal gigitan!',
      'Sentak HP ke atas lalu putar / ketuk GULUNG sambil menjaga ketegangan senar.',
    ],
    accentHex: '#38BDF8',
  },
  {
    id: 'quiz',
    title: 'Family Brain Quiz',
    subtitle: 'Kuis cerdas cermat keluarga dengan bonus poin kecepatan.',
    playersLabel: '1–8 Pemain Serentak',
    sensorLabel: '4 Tombol Cepat',
    safetyWarning: false,
    tutorialSteps: [
      'Baca pertanyaan dan pilihan jawaban A, B, C, D yang muncul di layar TV.',
      'Tekan tombol warna & bentuk yang sesuai di layar HP secepat mungkin.',
      'Jawaban benar + lebih cepat memberi skor hingga 1.000 poin!',
    ],
    accentHex: '#F43F5E',
  },
  {
    id: 'golf',
    title: 'Sunset Fairway Golf',
    subtitle: 'Pukul bola golf melewati bunker pasir dan rintangan menuju lubang bendera.',
    playersLabel: '1–4 Pemain Bergantian',
    sensorLabel: 'Ayun Putter HP',
    safetyWarning: true,
    tutorialSteps: [
      'Atur arah pukulan ke kiri atau kanan di layar HP sambil memantau bunker.',
      'Tahan tombol PUTTER lalu ayunkan HP seperti stik golf (atau pilih kekuatan sentuh).',
      'Masukkan bola dengan pukulan sesedikit mungkin untuk skor tertinggi!',
    ],
    accentHex: '#22C55E',
  },
  {
    id: 'soccer',
    title: 'Striker Penalty Soccer',
    subtitle: 'Adu tendangan penalti! Bidik sudut gawang atau jadi kiper menepis bola.',
    playersLabel: '1–4 Pemain (Tendang & Tepis)',
    sensorLabel: 'Ayun Kaki / Tepis',
    safetyWarning: true,
    tutorialSteps: [
      'Penendang menggeser target sudut gawang lalu mengayun HP untuk menendang.',
      'Jika bermain beramai-ramai, pemain lain bisa menebak arah lompatan kiper!',
      'Incar target bonus di pojok atas gawang untuk poin tambahan.',
    ],
    accentHex: '#84CC16',
  },
  {
    id: 'basketball',
    title: 'Swish Hoops Basket',
    subtitle: 'Tembakan 3-poin cepat! Ayunkan HP ke atas dan raih combo Swish.',
    playersLabel: '1–4 Pemain Bersamaan',
    sensorLabel: 'Ayun Tembak ke Atas',
    safetyWarning: true,
    tutorialSteps: [
      'Arahkan sudut lemparan atau sesuaikan kekuatan tembakan di layar HP.',
      'Ayunkan HP ke atas seperti melempar bola basket (atau ketuk tombol Tembak).',
      'Masuk bersih tanpa menyentuh ring memberi bonus SWISH & pengali combo!',
    ],
    accentHex: '#F97316',
  },
];

export interface Player {
  id: string;
  nickname: string;
  avatar: AvatarId;
  color: string;
  isLeader: boolean;
  ready: boolean;
  connected: boolean;
  score: number;
  tournamentScore: number;
  stats: {
    strikes?: number;
    gutters?: number;
    smashes?: number;
    fastestAnswerMs?: number;
    correctAnswers?: number;
    biggestFishKg?: number;
    raceRank?: number;
    holeInOnes?: number;
    goals?: number;
    saves?: number;
    swishes?: number;
  };
}

export interface AwardBadge {
  playerId: string;
  nickname: string;
  color: string;
  title: string;
  reason: string;
}

export interface QuizQuestion {
  id: string;
  category: string;
  prompt: string;
  visualClue?: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
}

export interface QuizRoundState {
  questionIndex: number;
  totalQuestions: number;
  question: QuizQuestion;
  startedAt: number;
  durationMs: number;
  revealed: boolean;
  answers: Record<string, { optionIndex: number; responseTimeMs: number; points: number }>;
}

export interface SensorEventPayload {
  type:
    | 'bowling_aim'
    | 'bowling_throw'
    | 'smash_move'
    | 'smash_swing'
    | 'racing_input'
    | 'fishing_cast'
    | 'fishing_yank'
    | 'fishing_reel'
    | 'quiz_answer'
    | 'golf_aim'
    | 'golf_swing'
    | 'soccer_aim'
    | 'soccer_kick'
    | 'soccer_dive'
    | 'basketball_aim'
    | 'basketball_shoot';
  playerId: string;
  roomCode: string;
  timestamp: number;
  // Bowling
  aimOffset?: number; // -1 to 1
  power?: number; // 0.3 to 1.0
  spin?: number; // -1 to 1
  // Smash
  moveDir?: number; // -1, 0, 1
  moveX?: number; // normalized 0..1 optional
  swingAccel?: number;
  shotType?: 'forehand' | 'smash' | 'lob';
  // Racing
  steer?: number; // -1 to 1
  throttle?: boolean;
  brake?: boolean;
  // Fishing
  castPower?: number;
  reeling?: boolean;
  // Quiz
  optionIndex?: 0 | 1 | 2 | 3;
  // Golf
  aimAngle?: number; // degrees -60..60
  // Soccer
  aimX?: number; // -1..1
  aimY?: number; // 0..1
  curve?: number; // -1..1
  diveDir?: -1 | 0 | 1;
  // Basketball
  arc?: number; // 0.4..1.0
}

export interface RoomState {
  roomCode: string;
  phase: RoomPhase;
  selectedGame: GameId;
  selectedMaps: Record<GameId, string>;
  smashSport: SmashSport;
  pentathlonMode: boolean;
  pentathlonQueue: GameId[];
  pentathlonIndex: number;
  players: Player[];
  activeTurnPlayerId: string | null;
  tutorialEndsAt: number | null;
  quizState: QuizRoundState | null;
  podiumAwards: AwardBadge[];
  roundSeed: number;
}
