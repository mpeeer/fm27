# Football 27

A playable 3D football game in the browser with a full career mode. Pick a club from the Premier League or the Women's Super League, play every match yourself in a floodlit 3D stadium, then build your squad across the season. It runs fully in the browser, saves automatically to `localStorage`, and uses real 2026/27 clubs, players, crests and league logos for identification.

## Play online

**https://mpeeer.github.io/fm27/**

Every push to `main` builds the game and deploys it to GitHub Pages through [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). The production build uses a relative base (`base: './'` in `vite.config.ts`), so it also runs from any sub-path or static host.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # type-check and production build
npm run preview  # serve the production build on port 3000
```

## What is in the game

- **Playable 3D match:** a full 11-v-11 match rendered with Three.js. Floodlit night stadium with a sky dome, corner floodlight masts, mown pitch, LED advertising boards, crowd stands, goals with nets, and animated players with club kits, squad numbers, bare knees, short sleeves, running strides, sprint lean and idle movement. Four camera views: **On the Pitch** (the default low chase camera just behind your player, at pitch level), **First Person** (a player-height view from just behind your player's head, with your own body and nearby players hidden), **Broadcast** (a side-on TV camera that follows the ball) and **Tactical** (a high wide view of the whole pitch). Pick a camera before kick-off or in a match with the camera button or the C key. Motion is interpolated between simulation steps, the input eases in and out, and the render resolution adapts to keep the frame rate smooth.
- **Simple controls:** on a computer, move the mouse to run toward the pointer, left-click to pass or tackle, hold right-click to charge a shot (move the pointer to aim at the goal) and release to shoot, and middle-click to switch player. Right-click never opens the browser menu during a match. The keyboard works too: WASD or the arrow keys move relative to the camera, hold Shift to sprint, E passes or tackles, hold Space to charge a shot and aim with the arrow keys or mouse, Tab switches player, C changes camera, H opens the controls sheet, and Esc pauses. While you charge a shot, the player plants his feet, a power meter with an aim hint appears, and an aim line with a target ring shows where the ball will go. On a phone, use the left stick, the camera button and the Sprint, Switch, Pass and Shoot buttons.
- **Weighted passing and shooting:** a pass is aimed at the spot where the team-mate will be when the ball arrives, and short passes arrive softer than long driven ones. Your passes lead a running team-mate into his stride, so he can collect the ball without breaking his run. The passer's passing rating sets how true the weight and line are, and a firmly struck pass takes a moment to bring under control. A light tap of Space is a placed, accurate shot; full power is faster but less accurate. The same pass and shot model runs for both teams, so simulated matches follow the same rules.
- **Match options:** four difficulty levels (Amateur, Semi-Pro, Pro, Legend) and three match lengths (short, normal and long halves). Choose a formation before kick-off from five options. You control one outfield player at a time; your team-mates and the opponents play with AI.
- **In-match view:** a clean match screen with a scoreboard and clock at the top, camera, controls and pause buttons in the corner, and on computer screens a live radar map, a controlled player card with role and stamina, and a slim four-action bar. Saves, corners and chances show as a short event pill under the scoreboard. A first-time controls sheet explains the mouse, keys and camera (open it again with H or the All controls button). Touch screens get a compact player chip under the scoreboard plus the joystick and action buttons.
- **Matchday flow:** pre-match lineup and opponent danger men, kick-off, goal banners with scorer and assist, half-time stats and a full-time report with scorers, team stats, player ratings and a man of the match. You can pause and simulate the rest of the match, or simulate a whole fixture from the pre-match screen.
- **Career mode:** the hub shows your next fixture, league position, budget, recent results, top scorers and a squad snapshot. The squad screen lists every player with ratings and six attributes, and lets you sell players. The transfers screen has a market and free agents with filters, search and sorting, and lets you sign players if the wage room allows. The league screen has the full table, fixtures and results by matchday, and player stats. Play all 38 matchdays (26 in the Women's Super League), then start the next season when players age, contracts run down and squads refill.
- **Two real leagues:** the Premier League (20 clubs) and the Women's Super League (14 clubs). Every club starts with a real 20-player first-team squad (680 players in all), with real names, shirt numbers, ages and nationalities.
- **Live data sync:** the game polls `data/live.json` on load, every 30 seconds and when the tab regains focus. When the feed has a new version, real players in the open career (names, shirt numbers, ages, nationalities), the squads for new careers, club crests and league logos update in place without a reload. The Live data badge shows the sync state and checks again when pressed.
- **Slimmed career tools:** the old manager-mode screens (messages, tactics board, training, scouting, club office, licensing, international management and Shuffle Draft) have been removed from the interface to keep the game focused on playing football. A few of those systems still run quietly in the background when a matchday ends, so contracts and squads stay healthy across seasons.

## Football 27 theme

The interface and the in-match presentation use a dark carbon look with volt lime, cyan, magenta and violet accents, heavy italic condensed type (Barlow Condensed), clipped angular cards and neon LED boards. All styles live in one file, `src/styles-fc27.css`. Football 27 is an independent game and does not use the branding, logos or assets of any other football game.

## Real names, official crests and licences

Football 27 uses real competition, club and player names for identification. Club names, nicknames, home grounds and colours, and player names, shirt numbers, ages and nationalities follow public 2026/27 squad lists, checked in December 2026. Ratings, attributes, wages, contracts and potential are the game's own estimates. Initial free agents and annual squad refills are generated players.

Club crests and league logos are the official marks of their owners and are shown for identification only. They are trademarks of their clubs and leagues and are not covered by the project's MIT licence, which covers the code and other original artwork. If a crest image cannot load, the game falls back to an original vector badge drawn in code. Football 27 is independent and not affiliated with the Premier League, the Women's Super League, any club, player or data provider. The project code is MIT licensed (see [LICENSE](LICENSE)); third-party packages and typefaces remain under their own licences.

## Tech

Vite 6, React 19, TypeScript, Three.js, lucide-react, Barlow Condensed (display) and Barlow (body) via Fontsource, and plain CSS.

- `src/game/arcade.ts`: the 2D match engine (physics, passing, shooting, tackling, goalkeepers, restarts, stats, ratings). It is pure simulation code with a seeded random generator, so it runs both in the browser and in tests.
- `src/game/arcade3d.ts`: the Three.js renderer. It builds the stadium, sky, floodlight masts, pitch, goals, crowd, LED boards and player models, and draws each frame from the match state in one of the four camera modes (running animation, ball height, controlled player marker and shot aim line). `src/game/cameraModes.ts` lists the camera modes and their labels.
- `src/components/PlayableMatch.tsx`: connects the keyboard, touch controls and the engine loop to the 3D view, eases input, adapts the render resolution, draws the radar and shows the HUD, banners and overlays. `src/components/MatchFlow.tsx` handles pre-match, play and full-time. `src/components/Shell.tsx` is the career shell.
- `src/pages/`: `TitlePage` (start or continue a career), `CareerHubPage`, `SquadPage`, `TransfersPage` and `LeaguePage`.
- `src/App.tsx`, `src/navigation.ts`, `src/arcadePrefs.ts`: app state, the four-screen registry and saved match options (`football27-arcade-v1` in `localStorage`).
- `src/game/career.ts`, `match.ts`, `data.ts`, `player.ts`, `clubs.ts`, `squads.ts`, `types.ts`, `format.ts`, `live.ts`: career logic, club and squad data, simulation helpers and live sync.
- `public/crests/`, `public/logos/`: club crests and league logos. `scripts/build-live-data.mjs` writes the live feed to `public/data/live.json` and the matching asset hashes before `npm run dev` and `npm run build`.
