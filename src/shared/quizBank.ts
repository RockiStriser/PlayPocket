import type { QuizQuestion } from './types.ts';

export const QUIZ_BANK: QuizQuestion[] = [
  {
    id: 'q1',
    category: 'Nusantara',
    prompt: 'Pulau manakah yang memiliki danau vulkanik terbesar di Indonesia, Danau Toba?',
    visualClue: '🌋🌊',
    options: ['Sumatera', 'Jawa', 'Kalimantan', 'Sulawesi'],
    correctIndex: 0,
  },
  {
    id: 'q2',
    category: 'Tebak Emoji',
    prompt: 'Gabungan emoji ini menggambarkan makanan khas Indonesia apa?',
    visualClue: '🍚🔥🍗🥚',
    options: ['Soto Ayam', 'Nasi Goreng Spesial', 'Rendang Padang', 'Gado-Gado'],
    correctIndex: 1,
  },
  {
    id: 'q3',
    category: 'Sains Seru',
    prompt: 'Planet manakah di Tata Surya kita yang dikenal sebagai Planet Merah?',
    visualClue: '🪐🔭',
    options: ['Venus', 'Jupiter', 'Mars', 'Saturnus'],
    correctIndex: 2,
  },
  {
    id: 'q4',
    category: 'Hewan & Alam',
    prompt: 'Hewan mamalia laut terbesar di dunia yang hidup di samudra adalah...',
    visualClue: '🌊🐋',
    options: ['Hiu Putih', 'Paus Biru', 'Lumba-lumba', 'Orca'],
    correctIndex: 1,
  },
  {
    id: 'q5',
    category: 'Logika Cepat',
    prompt: 'Jika ayah Budi memiliki 4 anak: Senin, Selasa, Rabu, siapakah nama anak keempat?',
    visualClue: '🧠💡',
    options: ['Kamis', 'Jumat', 'Budi', 'Minggu'],
    correctIndex: 2,
  },
  {
    id: 'q6',
    category: 'Olahraga',
    prompt: 'Berapa jumlah total pin standar yang disusun segitiga dalam permainan Bowling?',
    visualClue: '🎳',
    options: ['8 Pin', '9 Pin', '10 Pin', '12 Pin'],
    correctIndex: 2,
  },
  {
    id: 'q7',
    category: 'Nusantara',
    prompt: 'Alat musik tradisional Jawa Barat yang terbuat dari bambu dan digoyangkan adalah...',
    visualClue: '🎶🎋',
    options: ['Gamelan', 'Angklung', 'Sasando', 'Kolintang'],
    correctIndex: 1,
  },
  {
    id: 'q8',
    category: 'Sains Seru',
    prompt: 'Gas apakah yang paling banyak dihirup tumbuhan untuk berfotosintesis di siang hari?',
    visualClue: '🌿☀️',
    options: ['Oksigen', 'Nitrogen', 'Karbon Dioksida', 'Helium'],
    correctIndex: 2,
  },
  {
    id: 'q9',
    category: 'Tebak Emoji',
    prompt: 'Tebak judul film animasi keluarga dari petunjuk emoji berikut:',
    visualClue: '🦁👑🌅',
    options: ['Finding Nemo', 'The Lion King', 'Madagascar', 'Kung Fu Panda'],
    correctIndex: 1,
  },
  {
    id: 'q10',
    category: 'Logika Cepat',
    prompt: 'Sebuah balapan memiliki 5 mobil. Jika kamu menyalip mobil di posisi ke-2, posisi ke berapakah kamu sekarang?',
    visualClue: '🏎️💨',
    options: ['Posisi 1', 'Posisi 2', 'Posisi 3', 'Posisi 4'],
    correctIndex: 1,
  },
  {
    id: 'q11',
    category: 'Hewan & Alam',
    prompt: 'Bunglon terkenal memiliki kemampuan unik untuk mengubah warna kulitnya demi...',
    visualClue: '🦎🎨',
    options: ['Terbang tinggi', 'Kamulfase & komunikasi', 'Menarik mangsa dengan suara', 'Berenang lebih cepat'],
    correctIndex: 1,
  },
  {
    id: 'q12',
    category: 'Nusantara',
    prompt: 'Komodo, kadal purba raksasa terbesar di dunia, berasal dari provinsi...',
    visualClue: '🦎🏝️',
    options: ['Bali', 'Nusa Tenggara Timur', 'Papua Barat', 'Maluku'],
    correctIndex: 1,
  },
  {
    id: 'q13',
    category: 'Sains Seru',
    prompt: 'Air mendidih pada suhu berapa derajat Celsius di permukaan laut?',
    visualClue: '💧🔥',
    options: ['80 °C', '90 °C', '100 °C', '120 °C'],
    correctIndex: 2,
  },
  {
    id: 'q14',
    category: 'Tebak Emoji',
    prompt: 'Petunjuk emoji ini menggambarkan profesi yang sangat penting di dunia medis:',
    visualClue: '🩺🏥💊',
    options: ['Pilot', 'Koki', 'Dokter', 'Arsitek'],
    correctIndex: 2,
  },
  {
    id: 'q15',
    category: 'Olahraga',
    prompt: 'Bola berbulu yang dipukul menggunakan raket dalam permainan bulutangkis disebut...',
    visualClue: '🏸',
    options: ['Shuttlecock / Kok', 'Puck', 'Pingpong', 'Bola Kasti'],
    correctIndex: 0,
  },
];

export function pickQuizQuestions(count: number, seed = Date.now()): QuizQuestion[] {
  const pool = [...QUIZ_BANK];
  // Deterministic Fisher-Yates shuffle using seed
  let s = Math.abs(seed) % 2147483647 || 12345;
  for (let i = pool.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}
