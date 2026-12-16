# PocketParty TV

> **Turn any living-room TV or laptop into a 3D multiplayer party console—controlled entirely by family smartphones. Zero app installs. Zero logins. Scan the QR code and play.**

PocketParty TV pairs a full-screen **Three.js WebGL** big-screen host (`/`) with instant browser-based **motion & touch smartphone controllers** (`/play`) synced over **Socket.IO**. Up to 8 players can jump into the same 4-letter room in seconds—or practice solo straight from the TV keyboard.

---

## How Living-Room Play Works

```
  ┌──────────────────────────┐        QR / 4-Letter Code        ┌──────────────────────────┐
  │     TV Host Screen (/)   │ ◄──────────────────────────────► │   Phone Controller (/play)│
  │                          │                                  │                          │
  │  • 8 Three.js 3D Arenas  │      Real-Time Socket.IO         │  • Gyro / Accelerometer  │
  │  • Turn & Score Sync     │ ───────────────────────────────► │  • Touch Fallbacks       │
  │  • Podium & Awards       │ ◄─────────────────────────────── │  • Haptic Vibration      │
  └──────────────────────────┘    Haptics, Bite Alerts & Turns  └──────────────────────────┘
```

1. **Open the TV Host (`/`)** — A unique 4-letter room code and scannable QR code appear automatically.
2. **Scan from Any Phone (`/play?room=XXXX`)** — Pick an animal avatar, color, and nickname. Player 1 becomes the **Party Leader** and can pick games from their phone (or from the TV).
3. **Swing, Steer, Putt, or Tap** — Use real smartphone motion sensors (`DeviceMotion` / `DeviceOrientation` with built-in touch fallbacks) while the TV renders the live 3D arena, sound effects, and podium awards.

---

## The 8 Full-3D Games

Every game runs in a dedicated **Three.js WebGL** scene with procedural textures, studio lighting, contact shadows, and particle effects:

| Game | Players | Phone Motion / Touch | 3D Arena Highlight | Solo TV Controls |
| :--- | :--- | :--- | :--- | :--- |
| **Pin Party Bowling** | 1–4 Turn-Based | Hold & swing upward with spin | Maple lane, neon gutters, `LatheGeometry` pins & clearcoat ball | `←` `→` Aim · `Space` Bowl |
| **Smash Court** *(Tennis & Badminton)* | 1–4 (1v1 / 2v2) | Move laterally + racket swing | Stadium bleachers, woven net, articulated athletes & shuttle/ball arcs | `←` `→` Move · `Space` Smash |
| **Pocket GP Racing** | 1–4 Split/Chase | Tilt landscape steering + Gas/Brake | `CatmullRomCurve3` ribbon circuit, kerbs, gantry & 4 composite karts | `↑` Gas · `←` `→` Steer · `↓` Brake |
| **Lake Master Fishing** | 1–4 Simultaneous | Cast forward, yank on bite & reel | Sunset lake, vertex-animated waves, pier, bending rods & leaping catch | `Space` Cast / Yank / Reel |
| **Family Brain Quiz** | 1–8 Simultaneous | 4 fast color/shape buzzer buttons | Live 3D game-show studio, sweeping spotlights, crystal trophy & 8 pedestals | `1`–`4` Answer on TV |
| **Sunset Fairway Golf** | 1–4 Turn-Based | Aim left/right + hold & swing putter | Multi-hole mini-golf fairway, recessed sand bunkers, flagstick & follow cam | `←` `→` Aim · `Space` Putt |
| **Striker Penalty Soccer** | 1–4 (Kicker + Keeper) | Aim corner & kick · Guess keeper dive | Night floodlit stadium, tiered stands, 3D goal net, diving keeper & `2X` ring | `↑` `↓` `←` `→` Aim · `Space` Kick |
| **Swish Hoops Basket** | 1–4 Simultaneous | Aim angle & flick upward to shoot | Indoor hardwood arena, stepped bleachers, moving hoops (final 20s) & swishes | `←` `→` Aim · `Space` Shoot |

### Extras Built In
- **5-Game Pentathlon Mode** — Chains five games back-to-back with cumulative tournament scoring.
- **Contextual Family Podium** — Celebrates winners alongside fun awards (e.g., *Raja Strike*, *Kaki Emas*, *Tangan Dingin*) after each match.
- **Tactile Feedback & Audio** — Synthesized Web Audio sound effects (with TV mute toggle `M`) plus mobile `navigator.vibrate` haptics on strikes, fish bites, goals, and swishes.
- **Reconnection Grace** — Players reconnect seamlessly via stored `playerId` without losing their seat or score, and Party Leader auto-promotes if needed.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons, `qrcode`
- **3D Engine:** Three.js (`RoomEnvironment` PMREM lighting, procedural `CanvasTexture` surfaces, `InstancedMesh` particle pools & pine perimeters, WebGL software-renderer detection & graceful disposal)
- **Backend & Real-Time:** Node.js, Express, Socket.IO (`server.ts` serves both the real-time room server and Vite / static client)
- **Testing:** Node built-in test runner (`node:test`) covering room state lifecycle and pure game-physics/scoring logic

---

## Project Structure

```text
├── server.ts                  # Express + Socket.IO server & Vite dev middleware
├── src/
│   ├── tv/
│   │   ├── TvConsole.tsx      # TV room lifecycle, keyboard shortcuts & routing
│   │   ├── TvLobby.tsx        # QR/room code lobby & 8-game selector
│   │   ├── TvGameStage.tsx    # Active game container + utility controls
│   │   ├── TvPodium.tsx       # Final rankings & family awards screen
│   │   ├── three/             # Shared Three.js studio setup, textures & pools
│   │   └── games/             # All 8 Three.js 3D game implementations
│   ├── mobile/
│   │   ├── MobileController.tsx      # Smartphone socket client & motion sensors
│   │   ├── MobileJoinScreen.tsx      # Room code + avatar/color picker
│   │   ├── MobileLobbyView.tsx       # Ready toggle & Party Leader controls
│   │   └── MobileGameControllers.tsx # Per-game motion + touch controller UIs
│   ├── server/
│   │   └── roomManager.ts     # In-memory room, quiz, pentathlon & podium engine
│   └── shared/
│       ├── types.ts           # Shared RoomState, GameId & SensorEventPayload types
│       └── gameLogic.ts       # Pure scoring, steering, tension & physics helpers
```

---

## Getting Started

### Prerequisites
- **Node.js 20+** and **npm**

### Install & Run Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000` on your TV/laptop browser, then open `http://localhost:3000/play` (or scan the on-screen QR code) from your smartphone on the same network.

### Environment Variables
Copy `.env.example` if customizing runtime environment variables:
- `PORT` — Server port (defaults to `3000`)
- `APP_URL` — Public base URL when hosted behind a proxy
- `GEMINI_API_KEY` — Optional key placeholder from workspace template

### Scripts
```bash
npm run dev     # Start Express + Socket.IO + Vite dev server on port 3000
npm run lint    # Run TypeScript typechecking (tsc --noEmit)
npm run build   # Build client bundle into dist/
npm start       # Run production server (NODE_ENV=production node server.ts)
```

### Run Unit Tests
```bash
npx tsx --test src/shared/gameLogic.test.ts src/server/roomManager.test.ts
```

---

## License

Apache-2.0
