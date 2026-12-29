# Football 27 — Manager Edition

A complete browser football management game set in the 2027/28 season. It runs fully in the browser, saves automatically to `localStorage`, and uses real Premier League and Women's Super League clubs and players with official club crests and league logos for identification, a live data feed and no 3D match engine.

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

- **Two real leagues:** the Premier League (20 clubs) and the Women's Super League (14 clubs) of 2026/27, carried into a fictional 2027/28 season. Every club starts with a real 20-player first-team squad (680 players in all), with real names, shirt numbers, ages and nationalities. Pick any club and league at the start.
- **Live data sync:** the game polls `data/live.json` on load, every 30 seconds and when the tab regains focus. When the feed has a new version, real players in the open career (names, shirt numbers, ages, nationalities), the squads for new careers, club crests and league logos update in place without a reload. The feed is generated from `src/game/squads.ts`, `public/crests/` and `public/logos/` by `scripts/build-live-data.mjs` on every build, so a deploy with new data reaches open sessions within 30 seconds. The Live data badge shows the sync state and checks again when pressed.
- **Live 2D matchday:** pre-match team talk, minute-by-minute simulation, pause, 1×/2×/4× speed, skip to full time, half-time instruction, live commentary, stats, player ratings and a full-time report.
- **Tactics board:** five formations, drag-free player swapping and role assignment, projected strength, mentality, pressing, tempo, width and passing style.
- **Squad and contracts:** player profiles with attribute profiles and growth, shortlist, captaincy, renewals and player sales.
- **Transfers:** transfer market, shortlist, free agents, opening bids, counter-offers and wage-budget checks.
- **Training:** seven-day planner with focuses and intensity, tactical familiarity, development reports and a training ground upgrade path.
- **Scouting:** three scouts, five regions, timed trips and reports that uncover three prospects per completed trip.
- **Club office:** finances, board confidence and targets, four upgradeable facilities and a season-by-season record book.
- **Season and Messages:** full double round-robin fixtures, league tables, leaderboards, a colour-coded Messages screen, prize money, contract expiries, academy intake and multi-season rollover.
- **Licensing hub:** competition and club register, data notes, open-source notices and the project's licensing charter.
- **Clearer navigation (FM27-inspired):** six primary menus in a top bar (Portal, Squad, Tactics, Recruitment, Training, Club), each with a dropdown of screens and a secondary tab row underneath. Every area opens with a control panel of headline facts and key actions. Club colours run through the header strip and active states. This is an original implementation of the ideas in Football Manager's "Clearer interface, smoother navigation" article; no Football Manager assets or branding are used.
- **Messages inline:** the full Messages screen replaces the inbox drawer. Messages are colour-coded by topic, can be filtered by topic, and open in a reading pane (expanded inline on small screens) with a link to the related screen.
- **Preferences:** information density (Default, Detailed, Condensed), landing spots for every primary menu, remappable keyboard shortcuts with duplicate checks (1–6 for areas, M for matchday, I for Messages, P for Preferences by default), and a reorderable bookmarks bar with text labels.
- **Swappable Portal tiles:** the League pulse and Squad snapshot tiles exchange places with each other, and so do the League table and Club inbox tiles, using the Swap tile dropdown on the tile itself. The layout is saved.

## Real names, official crests and licences

Football 27 uses real competition, club and player names for identification. Club names, nicknames, home grounds and colours, and player names, shirt numbers, ages and nationalities follow public 2026/27 squad lists, checked in December 2026 and carried into a fictional 2027/28 season. Ratings, attributes, wages, contracts, potential and development are the game's own estimates. Initial free agents, academy graduates, scouting prospects and annual squad refills are generated players.

Club crests and league logos are the official marks of their owners and are shown for identification only. They come from the Premier League badge service (`resources.premierleague.com`), Wikipedia (the London City Lionesses crest and the Premier League logo) and the official WSL website (`wslfootball.com`, Women's Super League logo). They are trademarks of their clubs and leagues and are not covered by the project's MIT licence, which covers the code and other original artwork. Women's teams show the same crest as their parent club; London City Lionesses have their own. If a crest image cannot load, the game falls back to an original vector badge drawn in code. Football 27 is independent and not affiliated with the Premier League, the Women's Super League, any club, player or data provider. The project code is MIT licensed (see [LICENSE](LICENSE)); third-party packages and typefaces remain under their own licences, which are listed in the in-game Licensing hub.

## Theme

The interface uses the **Aurora Glass** theme: a soft aurora gradient backdrop, frosted translucent panels, gradient teal-to-indigo actions, and deep-glass matchday heroes. It lives in `src/styles-glass.css`, which loads last and re-tokens the base styles. The FM27-style top navigation, control panels, Messages screen, Preferences dialog, tile slots and density modes are styled at the end of the same file.

## Tech

Vite 6, React 19, TypeScript, lucide-react, Barlow Condensed and Manrope via Fontsource, and plain CSS. Game logic lives in `src/game/`; real clubs and leagues are in `src/game/clubs.ts` and the real squads in `src/game/squads.ts`. Club crests live in `public/crests/` and league logos in `public/logos/`. Most crests are SVG; the three heaviest badges (Coventry City, Sunderland and Liverpool) are 320 px WebP images to keep the page light. They were made by drawing the same official SVG crest on a transparent canvas at 320 px on its longest side and saving it as WebP at quality 0.9; remake them the same way if a larger size is ever needed. Live data is fetched and applied by `src/game/live.ts` and `src/components/LiveData.tsx`; `scripts/build-live-data.mjs` writes the feed to `public/data/live.json` and the matching crest and logo content hashes to `src/game/asset-manifest.ts` before `npm run dev` and `npm run build`. Screens live in `src/pages/` and shared UI in `src/components/`. The screen registry is `src/navigation.ts`, and preferences (saved under `football27-prefs-v1` in `localStorage`) are in `src/preferences.ts`.
