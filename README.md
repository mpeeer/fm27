# Golden Goal 27 — football manager career mode with 3D matches

A browser football **manager career mode** with a full 3D eleven-a-side match engine. Manage a real club from the **Premier League** (20 clubs, 38 matchdays) or the **Women's Super League** (14 clubs, 26 matchdays), work the transfer market with a real 2026/27 squad, play every matchday in 3D or quick-sim it, and take your club through season after season.

The interface has a light matchday-programme look: chalk paper, pine ink and each club's own colours, set in Geist and Barlow Condensed. It is built with **React 19, Tailwind CSS v4 and shadcn/ui** and is an original design with its own **Golden Goal 27** brand.

## Licensing and credits

Golden Goal 27 is an independent fan project. **It holds no official licence, endorsement or partnership with any league, club or player.**

- **Competitions and clubs.** The Premier League, the Women's Super League and their 34 clubs are real, as are nicknames, cities, home grounds, foundation years and colours. The official club crests in `public/crests/` and league logos in `public/logos/` are the trademarks of their owners. They appear **for identification only**, without a licence from those owners.
- **Squads.** The 2026/27 first-team squads (20 players per club, 34 clubs, 680 players) follow public squad lists: names, shirt numbers, positions, ages and nationalities. Ratings, potential, values, wages, tactical styles, the kit patterns in the 3D match, stadium designs and all results are game estimates.
- **Player photos.** 638 square-cropped photos in `public/faces/` come from Wikimedia Commons under free licences (CC0, public domain, CC BY 2.0, 3.0 and 4.0, CC BY-SA 2.0, 3.0 and 4.0). Each photo keeps its author and licence: the player profile shows the credit and links to the source file, and `public/faces/CREDITS.md` lists every file. The 42 players without a free photo show an initials card.
- **Women's club crests.** Only London City Lionesses has a separate crest file in this asset set; the other 13 Women's Super League clubs show their parent club's crest for identification. The Licensing tab states this.
- **In game.** The **Licensing** tab in career lists both competitions and their clubs, every photo credit with search, the data notes and the software notices. The title screen, club selection and transfer screens state this policy too.
- **Software.** Three.js, React, Vite, Tailwind CSS, Radix UI, Lucide and Sonner under their open-source licences; Geist and Barlow Condensed under the SIL Open Font License 1.1.

Golden Goal 27 is not affiliated with, endorsed by or sponsored by the Premier League, the Women's Super League, the Football Association, any club, league or player. Requests to remove any name, crest or photo will be honoured.

## Run it

```bash
npm install          # React, Vite, Tailwind, shadcn/ui and Three.js
npm run dev          # Vite dev server on http://localhost:3000
# or
npm run build && npm run preview
```

Open the page in a current browser with WebGL 2 (Chrome, Edge, Firefox or Safari). If WebGL 2 is not available, the title screen shows a warning; you can still use the career screens and quick-sim matches.

`npm run smoke` runs the engine and career tests. No runtime network calls are made; fonts and Three.js are bundled locally.

## Career mode

1. **Title** — live 3D attract match in the background. A season-ticket card shows your saved career (**Continue career**); otherwise **Start a career** opens club selection.
2. **Choose your club** — pick a competition: **Premier League** (20 clubs, 38 matchdays) or **Women's Super League** (14 clubs, 26 matchdays). Club cards show the real crest, club rating (0–100), nickname, city, stadium, foundation year, board objective and transfer budget. Set your manager name, opponent level (Rookie / Pro / Legend) and half length (3:00, 4:30 or 6:00 for 45 match minutes).
3. **Hub** — matchday fixture card with both real crests and club colours, opponent report, **Play match** or **Quick sim**, a club strip (league position, form, budget, squad rating), board objective and confidence, league snapshot table and club news.
4. **Squad** — 20-player real squad (11 starters by role in a 4-4-2, 9 substitutes). Rows show the player's photo (or an initials card), shirt number, role, age and nationality. Open any player for the profile: photo with credit, rating, potential, value, wage, form, morale and season stats. Promote a substitute into the XI or sell a player for 85% of market value.
5. **Transfer market** — search and filter players from the other clubs in your league by name, position, rating, potential, fee or age, and sign players from your transfer budget. New signings join the bench; the squad cap is 24 players.
6. **Fixtures and results** — all 38 (Premier League) or 26 (Women's Super League) matchdays of the double round-robin season, with real crests and grounds. Your fixture is highlighted; other matchday results are simulated when you finish your match.
7. **Standings** — full league table with real crests, form, top scorers with faces and a board objective panel.
8. **3D match** — play your next fixture with the full engine. The HUD shows score, clock, possession, your current player with photo (or generated portrait), number, stamina, shot power and camera, mute and pause buttons. A ring follows the mouse pointer to show the aim point. Pause, restart, exit (abandon), half time and full time dialogs show real crests, stats, scorers and cards. Continue adds the result to the table.
9. **Season review** — final position, champions, prize money, objective verdict and top five. Starting the next season ages every player, develops young talent, resets season stats, generates new fixtures and a fresh board objective, and carries over your budget.
10. **Licensing** — competitions, clubs, the searchable photo credit list, data notes and software notices.
11. **Save** — the career auto-saves to `localStorage` (key `gg-career-v1`). **Save and exit** returns to the title screen.

Every match you do not play in 3D is decided by a seeded simulation of team strength, form and home advantage, so other clubs' results stay consistent across reloads. Saves from the old fictional 12-club league are ignored because those clubs no longer exist.

## Controls

| Action | Keyboard | Mouse | Touch |
| --- | --- | --- | --- |
| Move | `WASD` or arrow keys | Move with the keyboard while you aim with the mouse | left joystick |
| Sprint | hold `Shift` | hold the right button when defending | `SPRINT` (tap to toggle) |
| Pass | `Z` or `J` | quick left click | `PASS` |
| Through ball into space (hold for weight, release to play) | hold `F`, then release | hold the left button with the ball, then release | hold `THRU`, then release |
| Shoot (hold for power, release to start the wind-up) | hold `X`, `K` or `Space`, then release | hold the right button with the ball, then release | hold `SHOOT`, then release |
| Aim while charging a shot | `W` / `S` or `Up` / `Down` | move the pointer | tilt the joystick |
| Trigger a team-mate run (about 2 s; press again to re-trigger) | `R` | — | `RUN` |
| Slide tackle (no ball) / burst (with ball) | `C` or `L` | left click when defending | `SLIDE` |
| Jockey (face the ball carrier and contain) | move toward the carrier without `Shift` | — | move toward the carrier without `SPRINT` |
| Switch player (when your team does not have the ball; your pick holds for about 1.5 s) | `Q` | middle click | automatic (follows the ball) |
| Change camera | `V` cycles, `1`–`4` pick a view | — | camera button |
| Pause / resume | `P` or `Esc` | pause button | pause button |
| Mute | `M` | speaker button | speaker button |

Mouse and keyboard work together. Move with `WASD` or the arrow keys and put the pointer on the pitch to aim; a ring marks the aim point. A quick left click is a pass, a held left click is a weighted through ball. With the ball, holding the right button charges a shot, and the shot goes where the line from your player to the pointer meets the goal line. Without the ball, a left click is a slide tackle and holding the right button sprints. The right button's job is fixed when you press it. The middle click switches player. After 2.5 seconds without mouse use, aim returns to the keyboard. Pointer moves and clicks over menu, HUD and dialog buttons never set the aim. The browser context menu and middle-click autoscroll are blocked only while a match is being played.

Touch controls appear during a match on coarse-pointer devices or after the first touch. A phone held upright shows a short rotate hint; landscape gives a wider pitch view.

Notes for a human match:

- With the mouse, passes, through balls, slide tackles, bursts and penalties follow the pointer. Penalties can also be aimed at either corner with the mouse or with `W` / `S`.
- Pass and shoot need a settled ball. A heavy first touch lets the ball roll loose: win it back and settle it before the next kick.
- A shot does not leave the foot the moment you release the key: the striker winds up first, so he needs a split second of space.
- A through ball goes exactly where the movement keys, stick or mouse pointer aim it. Hold longer for a harder, longer pass.
- On defence, moving toward the ball carrier without sprint puts your player in a jockey stance: he faces the ball and contains instead of diving in. Sprinting turns the stance off.

## Camera views

| Key | View | Use |
| --- | --- | --- |
| `1` | Broadcast | High, wide touchline camera (about 31 m up and 13 m behind the near touchline) with a slight diagonal angle. It shows the full pitch width, keeps the far touchline near the top of the frame and the halfway line right of centre, and pans calmly with play; every match starts here. |
| `2` | Tactical | Very high overview of shape and movement around the ball. In landscape the whole pitch fits in frame; in portrait the view covers the middle two thirds. |
| `3` | Player | Third-person camera behind your controlled player, a little higher and farther back so you can read the next pass. |
| `4` | Orbit | Slow orbit around the ball, farther and higher than a close-up. |

Each new or restarted match starts in Broadcast. Windows narrower than 4:3 (portrait phones, square and tall windows) get their own higher, farther camera positions and field of view, so the pitch stays readable without a distorted, sky-heavy view. Landscape screens from 4:3 to 16:9 keep the same horizontal framing.

## The 3D match

- Full 11 v 11 football on a 105 m × 68 m pitch with a 4-4-2 shape: offside, throw-ins, corners, goal kicks, free kicks with walls, penalties, fouls, yellow cards, second yellows, red cards and goalkeeper behaviour.
- Procedural players with generated faces, hair, skin tones, builds, boots and each club's real colours and kit pattern (solid, stripes, halves); goalkeepers wear a contrasting kit and gloves.
- A home ground for each of the 34 clubs, built from its real stadium name, city and foundation year, with mown pitches, goals and animated nets, LED boards, floodlights, stands with colour-coded crowds, banners, tifos and a live scoreboard.
- Effects: goal confetti, net ripple, camera shake, floodlight flash and crowd bounce; goals, cards and restarts appear as HUD banners, toasts and overlays.
- Simulation-style pace: outfield players top out near 9.5 m/s with a short sprint burst, passes roll at 15–35 m/s and shots at 33–56 m/s (the pitch is 11.58 px per metre). Players need a first touch before their next action, AI carriers take a moment to decide, and goalkeepers hold the ball before distributing. The main speed values (running, keeper, burst, slide, pass, shot and gravity) live in `TUNE` in `js/config.js`; lower them to slow the match further.
- Feel tuning: the same `TUNE` object holds `sprintRamp` (sprint build-up time), `windupMin` and `windupMax` (shot wind-up times), the first-touch score (`heavyTouch` threshold; `heavyPressure`, `heavyPace`, `heavyAwkward` and `heavyScrappy` weights; `heavyMinSpeed` gate), `pokeChance` and `pokeChanceSide` (sprint-touch pokes), and `magnus` and `spinDecay` (curl).
- Charge-and-aim shooting with a power meter and a visible wind-up, weighted through balls, slide tackles, sprint bursts and stamina.
- Synth audio (whistles, kicks, crowd swell) via WebAudio; no audio files.
- Auto-pause when the tab hides, reduced-motion support and automatic render-quality scaling on slow devices.

### FC 27-style feel

Golden Goal 27 takes cues from the heavier, momentum-based football of EA Sports FC 27. It is an original game and is not affiliated with or endorsed by EA. The match engine implements these mechanics:

- **Momentum and inertia.** Players take time to build up to sprint speed. Sharp turns at speed cost momentum, and a defender who slides in, gets knocked off stride or is stunned needs a moment to recover his speed and grip.
- **Off-balance dribbling.** A moving carrier who takes shoulder contact from a defender beside or behind him rides the nudge, keeps the ball and keeps most of his momentum. The badly placed defender loses stride and needs time to recover.
- **Touch-based dribbling.** The ball is pushed ahead in separate touches. Jogging keeps it close to the feet; sprinting and bursting push it further ahead. A sprint touch leaves the ball open for a moment, so a close opponent can poke it away: dribbling at speed in traffic is a risk.
- **Ball weight.** Lofted passes, crosses (including corner kicks) and shots carry side spin that bends the flight. Balls bounce with energy loss, rolling balls slow under friction, and spin fades over time.
- **Contextual first touches.** A pass received under pressure, at pace or from behind is a heavy touch: the ball squirts away loose instead of sticking. The receiver must chase and settle it, and an opponent close by can steal it first. After any pickup, a player needs a short moment to settle before his next kick.
- **Wind-up shooting.** User and AI shots start with a backswing. The ball is struck when the wind-up ends, so a tackle, a foul, a keeper smother or a loose ball during the wind-up cancels the shot (penalties are struck at once).
- **Manual through balls.** Hold `F` (or `THRU`) to weight the pass, then release. The ball goes along the stick direction with no auto-correction. A team-mate is only credited as the receiver when he is within about 10 m of the point you aimed at.
- **Curved attacking runs.** Off-ball forwards and midfielders bend their runs sideways around the nearest defender and the backline as they reach the offside line.
- **Limited manual runs.** `R` (or `RUN`) sends one team-mate on a sprint into the channel while your team has the ball. The run lasts about 2.2 seconds, stays onside until the ball is played, and then stops: the runner halts his sprint and eases back into shape. Press again to re-trigger it.
- **Manual defending.** In a human match your AI team-mates are passive: they hold their shape and mark, but they do not press, chase loose balls or tackle for you. You switch defenders with `Q`, jockey to contain and time your slide tackles.
- **Two-phase corners.** A corner first goes through a positioning phase of about 1.2 seconds in which attackers and defenders jostle for space in the box. Then the delivery comes: the AI taker waits a moment longer while players keep fighting for position, and a human taker gets control of the ball at the corner for the second phase.

## Tech stack and project layout

- **UI:** React 19, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), shadcn/ui (Radix primitives, `radix-nova` style), lucide-react icons, Geist and Barlow Condensed fonts (bundled via `@fontsource`), sonner toasts.
- **Match engine and renderer:** JavaScript modules with Three.js r188 vendored in `vendor/three/`.

```
index.html                  Vite entry page
src/main.tsx                React entry
src/App.tsx                 app state machine: title → create → career ↔ match, dialogs, controller bridge
src/index.css               Tailwind v4 theme, semantic tokens and career surfaces
src/styles/match.css        in-match HUD, touch controls, banners and fx popups
src/game/controller.ts      imperative bridge: engine + renderer + audio + input ↔ React
src/components/ui/          shadcn/ui components (generated via the shadcn CLI)
src/components/             CareerShell, ClubCrest, PlayerFace, LeagueLogo, Shared, MatchHud, MatchDialogs, CareerDialogs
src/pages/                  TitlePage, CreateCareerPage, HubPage, SquadPage, TransfersPage, FixturesPage, TablePage, LicensingPage
public/crests/              24 official club crest files (SVG/WebP, identification only)
public/logos/               Premier League and Women's Super League logos (identification only)
public/faces/               638 free player photos (WebP) and CREDITS.md
js/clubs.js                 34 real clubs in two leagues: colours, kits, crest paths, grounds, strengths and styles
js/squads.js                real 2026/27 squads: 34 clubs x 20 players with numbers, ages, nationalities and photo slugs
js/credits.js               photo credits: author, licence and source URL for every photo
js/config.js                pitch geometry, club re-exports, rules, difficulty and tuning
js/career.js                career data: fixtures, table, squad, transfers, simulation, seasons, save/load
js/engine.js                match state, rules, restarts, fouls, cards, ball physics and stats
js/actions.js / js/ai.js    movement, shooting, passing, offside, tackles, team shape and goalkeepers
js/render.js                Three.js renderer: scenes, lights, cameras, squads, ball, particles
js/render3d/                procedural kits, numbers, faces, pitch, players, stadiums and effects
js/audio.js / js/input.js   WebAudio effects; keyboard and touch input
vendor/three/               Three.js r188 ES module (MIT licence)
tools/smoke.mjs             headless engine simulation and rule checks
tools/career-smoke.mjs      career flow checks: fixtures, table, transfers, seasons, save data
```

The earlier vanilla-JS menu (`js/main.js`, `css/style.css`) and static `server.mjs` were removed when the UI moved to React and Vite. `js/config.js`, the rules engine, AI and 3D renderer are still shared by the career mode.

## Checks

```bash
npm run smoke        # engine smoke + career smoke
npx tsc --noEmit     # TypeScript check for src/
npm run build        # Vite production build into dist/
```

- `tools/smoke.mjs` simulates AI matches and a user-bot match to full time and fails on runtime errors, `NaN` values, impossible stats or a stuck phase. It covers throw-ins, corners, goal kicks, goals, offside, penalties and cards.
- `tools/career-smoke.mjs` checks the real data (34 clubs: 20 + 14, 680 squad players, 638 photo files and credits, crest and logo files), league structure (38 matchdays and 380 fixtures for the Premier League, 26 and 182 for the Women's Super League), away-team `userTeam: 1` matches, applying a user result, full simulated seasons and rollover in both leagues, transfers, squad swaps and engine roster sync.

For console tinkering, the running page exposes `window.__goldenGoal` with `match`, `career`, `paused`, `screen`, `overlay`, `controller`, camera helpers and `playNext()` / `simNext()`.

## Tech notes

- Three.js r188 with WebGL 2, ACES tone mapping, PCF soft shadows, fog, instanced crowd and terraces, and canvas-generated textures. The 3D match loads no image, model or audio files; every 3D asset is drawn or generated in code. The 2D interface loads the bundled crest, logo and player photo files from `public/`.
- The renderer maps engine pixels to metres on a 105 m × 68 m pitch and builds each player from shared primitives with merged hair, ears and nose; every player has a unique 512×256 face texture.
- Fixed 1/60 s simulation step for the match; the career simulation uses a seeded LCG stored in the save, so results are deterministic.
- On slow devices, render resolution steps from the device pixel ratio (capped at 2) to 1.5 and 1.0 and the shadow map drops from 2048 to 1024. The 3D attract backdrop pauses rendering while you are on career screens.
- Runtime network use: none. Node 18+ is needed for the dev server, build and smoke tests.
