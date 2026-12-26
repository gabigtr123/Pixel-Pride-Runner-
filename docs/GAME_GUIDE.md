# Pixel Stride — Player Guide

Welcome to the official **Pixel Stride** player guide! Here is everything you need to know about heroes, pets, gadgets, roguelite Relics, the World Odyssey campaign, bosses, visual themes, movement tech, the Physics Lab, and controls across **Android (15–18)** and **Web / PWA**.

---

## Playable Heroes (8)

All 8 heroes are playable on both **Web** and **Android**:

| Hero | Signature Perk | Max HP | Unlock | Tip |
| :--- | :--- | :---: | :---: | :--- |
| **STRIDE** | **+25% Stomp Bonus** | 3 | Free | Ideal for aggressive stomp chains on Hoppers, Swoopers, and Bosses. |
| **LILY** | **Passive Coin Aura** | 3 | Free | Gently pulls nearby coins toward you — great for early shop farming. |
| **SIR PIXEL** | **4 Max Hearts** | 4 | `100C` *(free on Android)* | Extra durability for long Endless and Odyssey runs. |
| **SHADOW NINJA** | **Smoke Dash** | 3 | Free | Double-jumping triggers a brief purple smoke dash with invulnerability to phase through tight hazards. |
| **ASTRO BOT** | **Low-G Glide** | 3 | Free | Hold **Jump** while falling to glide smoothly over wide spike clusters and line up boss stomps. |
| **VOLT SPARK** | **Shock Dash** | 3 | `350C` | Electrified Air Dash zaps nearby enemies and sparks combos. |
| **TERRA GOLEM** | **Heavy Slam** | 4 | `400C` | Extra HP plus an expanded `68px` Ground Slam shockwave radius. |
| **CUSTOM HERO** | **Hero Creator v2** | 3–4 | Free | Customize outfit, hair, scarf, boots, career-unlocked palettes, inherited passive perk, and victory emote. |

---

## Pixel Shop: Pets, Gadgets, Boosters, Cosmetics & Upgrades

### Pet Companions (6)
| Pet | Price | Ability |
| :--- | :---: | :--- |
| **Pixel Fox** | `300C` | Hops beside you and fetches nearby coins automatically. |
| **Frost Owl** | `380C` | Permanently boosts **all score gains by +10%**. |
| **Cyber Cat** | `380C` | Parries 1 boss energy orb every `14s` for **`+60`** bonus points. |
| **Rudolph** | `420C` | Drops a **`+3` Coin Holiday Gift Box** every `15s` in any theme. |
| **Phoenix** | `480C` | Spawns a Flame Orb every `18s` granting **`+2s` combo** and **`4s` magnet**. |
| **Mini Dragon** | `550C` | Zaps 1 visible hazard ahead every `20s` for **`+75 ZAP!`**. |

### Equippable Gadgets *(2 slots default; unlock Slot #3 for `500C`)*
| Gadget | Price | Effect |
| :--- | :---: | :--- |
| **Spring Boots** | `220C` | Adds **Triple Jump** (3 mid-air jumps). |
| **Mega Magnet** | `260C` | Permanent `68px` coin-pull aura throughout the run. |
| **Auto-Shield** | `320C` | Grants a free Star Shield every `45s`. |
| **Golden Touch** | `380C` | `+50` Gem bonus every 5th coin and `+25%` coin bank earnings. |
| **Second Wind** | `450C` | Auto-revives you once per run with `2 HP` upon reaching `0 HP`. |

### Run Boosters, Cosmetics & Permanent Upgrades
- **Run Boosters** (armed before run start): **Shield Pack** (`25C`, start with Star Shield), **2X Potion** (`35C`, `15s` of 2× Score), and **Head Start** (`40C`, `5s` invincible Turbo Dash launch).
- **Cosmetics:** 5 **Runner Trails** (*Classic*, *Rainbow*, *Blossom*, *Ember*, *Festive Lights*), 5 **Hats** (*Santa Hat*, *Gold Crown*, *Wizard Hat*, *Cyber Visor*, *Gold Halo*), and 3 **Back Gear** items (*Hero Cape*, *Jetpack*, *Angel Wings*).
- **Permanent Upgrades (LV 0–3):** **Magnet Duration** (`+1.5s` per level), **Coin Value** (`+15` base pts per coin per level), and **Power-Up Frequency** (`-1.8s` cooldown per level).

---

## Roguelite Relics (12)

Defeating any Mini-Boss opens a deterministic **3-card Relic Draft** (pick with `1` / `2` / `3` or tap a card). Relics stack for the rest of the run and are stamped onto your exported `640×900` Run Card:

| Relic | Effect |
| :--- | :--- |
| **Vampiric Boots** | Every 5th stomp heals `+1 HP` (or grants a Shield at full HP). |
| **Chain Lightning** | Stomps zap 1 nearby hazard (`+60 ZAP!`). |
| **Zero-G Thrusters** | `-40%` Air Dash cooldown + shockwave burst at dash end. |
| **Midas Magnet** | `+50px` magnet pull & `+35%` coin points. |
| **Glass Cannon** | `-1` Max HP, `+50%` score & `2×` boss stomp damage. |
| **Chrono Shield** | Shield break triggers `3s` Slow-Mo & clears boss orbs. |
| **Bouncy Sole** | `+14%` jump height & `+30%` Spring Pad launch velocity. |
| **Close Call King** | `+6px` Close Call window & `2×` Close Call bonus. |
| **Pet Overclock** | Pet cooldowns `-35%`, Fox `+30%`, Owl `+13%`. |
| **Shockwave Slam** | `2×` Ground Slam radius & clears boss energy orbs. |
| **Combo Keeper** | `+2s` combo duration & keep half your combo on hit. |
| **Lucky Clover** | `1.8×` Power-Up & Holiday Gift Box spawn chance. |

---

## World Odyssey Campaign & Bosses

### World Odyssey (8 Stages, 24 Stars & Odyssey+ Remix)
Each Odyssey stage has a signature mechanic, **3 Star Coins**, a target score, and a stage Boss. Clearing Stage 8 unlocks **Odyssey+ Remix** (faster, higher-stakes remixed seeds synced identically across Android and Web):

| Stage | World | Signature Mechanic | Stage Boss |
| :---: | :--- | :--- | :--- |
| 1 | **Highland Meadows** | Jump & Stomp | Iron Beetle (`3 HP`) |
| 2 | **Pyramid Canyon** | Spring Pads & Ground Slam | Sand Golem (`4 HP`) |
| 3 | **Starlight City** | Swoopers & Air Dash | Neon Drone (`4 HP`) |
| 4 | **Crystal Peaks** | Moving Platforms | Crystal Wyrm (`5 HP`) |
| 5 | **Cyber Skyway** | Crumbling Platforms & High Speed | Cyber Drone (`5 HP`) |
| 6 | **Sunken Atlantis** | Bubble Geysers & Underwater Buoyancy | Abyss Kraken (`5 HP`) |
| 7 | **Clockwork Skyship** | Zip-Rails & Returning Gear-Saws | Chrono Automaton (`6 HP`) |
| 8 | **Astral Citadel** | Wind Gusts & 3-Phase Final Battle | **Omega Eclipse (`8 HP`)** |

### Boss Roster & Tactics
Every **90 seconds** in Endless (at the end of each Odyssey stage, or back-to-back in Boss Rush), a Boss appears. Phase 2 (`<= 50% HP`) enrages attack patterns:

| Boss | HP | Pattern & How to Beat |
| :--- | :---: | :--- |
| **Iron Beetle** | `3` | Ground charger with flashing `!` telegraph — jump over the charge and stomp its shell. |
| **Sand Golem** | `4` | Heavy desert guardian firing enraged orbs — use double jumps, Spring Pads, or Ground Slam (`2×` damage on grounded bosses). |
| **Neon / Cyber Drone** | `4` / `5` | Airborne swooper firing energy orbs — wait for its dip, double jump or Air Dash onto the top, or glide with Astro Bot. |
| **Crystal Wyrm** | `5` | Fast aerial boss with rapid fire — weave over projectiles and chain stomps on cooldown. |
| **Frost Krampus** *(Christmas)* | `5` | Seasonal holiday boss firing frost-ornament orbs — drops **2 celebratory Holiday Gift Boxes** on KO. |
| **Abyss Kraken** | `5` | Deep-sea guardian — ride Bubble Geysers for elevated stomp windows. |
| **Chrono Automaton** | `6` | Steampunk boss with returning boomerang gear-saws — watch the return arc before stomping. |
| **Omega Eclipse** *(Final Boss)* | `8` | 3-phase cosmic boss combining sweeps, orb barrages, and wind pressure — rewards `+1500` pts & `+50 Coins`. |

> **Boss KO Reward:** Every standard Boss KO awards **`+500` bonus points**, **`+25 Coins`**, a free **Heart** (or **Shield** if full HP), and opens a **Relic Draft**.

---

## Game Modes, Visual Themes & Weather

### 5 Game Modes
- **Odyssey:** 8-stage handcrafted campaign with 24 collectible stars and unlockable **Odyssey+ Remix**.
- **Endless:** Classic escalating run across all **8 Worlds** and **10 Biomes** (*Sunlit Highlands*, *Amber Canyon*, *Starlight Citadel*, *Dawn Peaks*, *Frost Tundra*, *Volcanic Forge*, *Cyber Neon Skyway*, *Sunken Atlantis*, *Clockwork Skyship*, *Astral Citadel*) with ultra-smooth staggered biome transitions.
- **Daily Seed:** Everyone runs the exact same deterministic seed for today's date (`YYYY-MM-DD`).
- **Hardcore:** **1 HP**, `1.25×` speed, and **2× Coins & Score**.
- **Boss Rush:** Non-stop back-to-back Boss duels!

### 5 Visual Themes (Web & Android)
Switch anytime in **Command Hub → World & Weather**:
- **Classic:** Cycles through all 10 biomes with dynamic Day/Golden-Hour/Night lighting.
- **Winter Wonderland:** Crisp snowy mountains and Aurora Borealis.
- **Christmas (*Santa's Village*):** Aurora sky, Santa's Sleigh & reindeer, Holiday Gift Boxes, festive hazard reskins, and Frost Krampus.
- **Neon Overdrive:** Synthwave skyline parallax, electric cyan ground rail, Cyber Skyway synthwave soundtrack, and Neon Run Cards.
- **Plastic Brick Mode (`BRICK`):** Glossy molded ABS toy-brick world with studded green baseplates, interlocking masonry walls, 1×1 gold coin studs, translucent red cone spikes, minifigure head stud, tumbling brick debris, and plastic click/clack audio overtones.

### Dynamic Weather & Scientific Physics Lab
- **6 Weather Regimes:** `Clear`, `Rain` (hydroplane puddle boosts), `Storm` (telegraphed 16-bit lightning bolts & wind), `Snow` (low-friction ice glides & snowdrifts), `Fog` (lantern beacon visibility), and `Heat` (rising thermal updrafts). Toggle **Weather Physics ON / Visual Only** anytime, or sync live local weather via **Open-Meteo** (GPS or 6 preset cities: Bucharest, London, New York, Tokyo, Oslo, Reykjavik).
- **🧪 Physics Lab *(Web)*:** Press **`V`** or **`F3`** (or tap the 🧪 button in the HUD) to inspect real-time SI physics telemetry — speed ($\text{m/s}$), kinetic & potential energy ($E_k, E_p$), quadratic drag force ($F_d$), G-load, Coulomb friction $\mu$, air density $\rho$, Reynolds number ($\text{Re}$), live force vectors (`v`, `mg`, `N`, `Fd`), and parabolic jump trajectory arcs.

---

## Movement Tech, Flow Overdrive, Ghosts & Jukebox

- **Slide-Jump Vault:** Press **Jump** while ducking/sliding to launch forward with extra burst momentum (Celeste wavedash feel) and build Flow.
- **Air Dash:** Trigger a zero-gravity horizontal burst mid-air (`Shift` / `X` / Swipe Right) to clear wide hazards or reposition for stomps.
- **Ground Slam:** Hold **Duck** while high in the air to fast-fall into a shockwave that auto-stomps nearby Hoppers, shatters Crumbling Platforms, and deals **`2×` damage** to grounded bosses.
- **Edge-Catch Forgiveness & One-Way Drop-Through:** Generous `5px` platform lip forgiveness catches near-miss landings; tap **Down** while standing on an elevated platform to drop cleanly underneath.
- **Close Calls & Apex Flow Overdrive:** Skim past hazards or duck cleanly under Swoopers for **`CLOSE CALL! +50`**, stomp chains, and Flow meter charge. Filling Flow to `100%` activates **`⚡ APEX FLOW 1.5X`** score overdrive!
- **Offline Ghost Replays (`PS6G-`) & Challenge Codes (`PS5C-`):** Race your translucent cyan PB Ghost with live distance splits (`GHOST +14m`), or copy/paste `PS6G-` Ghost and `PS5C-` Challenge codes between Android and Web completely offline.
- **Chiptune Jukebox (12 Tracks) & 24 Trophies:** Pick `AUTO (DYNAMIC)` or lock any of the 11 procedural chiptune soundtracks live, and claim coin rewards across 24 Trophy Room achievements.

---

## Controls & Quality-of-Life Tips

| Action | Keyboard / Gamepad | Touch (Android / Mobile) |
| :--- | :--- | :--- |
| **Jump / Multi-Jump / Glide / Vault** | `Space`, `↑`, `W`, or `A` *(hold for higher jump / Astro glide / jump from slide to Vault)* | Tap screen, swipe up, or tap **JUMP** |
| **Air Dash** | `Shift`, `X`, `R1`, or Gamepad `X` | **Swipe Right** anywhere or tap **DASH** |
| **Duck / Slide / Fast-Fall / Ground Slam** | `↓`, `S`, or `B` *(hold mid-air to Ground Slam; tap on platforms/Zip-Rails to drop)* | Swipe down or hold **DUCK** |
| **Relic Draft Selection** | `1`, `2`, `3` | Tap any Relic card |
| **Physics Lab HUD & Vectors *(Web)*** | `V` or `F3` | Tap the **🧪** HUD toggle |
| **Pause / Close Menu** | `P`, `Esc`, `Start`, or Android Back | Tap **II**, **X**, or tap outside any modal |
| **Mute Audio** | `M` | Tap the sound icon |
| **Desktop Shortcuts Overlay *(Android 18)*** | `Ctrl+/` | — |

- **Hide Touch Buttons:** Open **Pause** and toggle `BTNS OFF` (Android) or `TOUCH BUTTONS: OFF` (Web) for a clean full-screen Tap & Swipe layout.
- **Left-Handed Mode (Android):** Toggle `L-HAND` in Pause to swap `DUCK` and `JUMP`.
- **Save Backup:** Export and restore your progress via Save Codes in Pause, and export `640×900` PNG Run Cards from the post-run summary.
- **Home Screen Widgets (Android):** Long-press your home screen to add the **Hero & Run Card (4×2)** or **Daily Streak & Missions (2×2)** Material You widgets for 1-tap play.
