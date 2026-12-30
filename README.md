# Football 27 — Manager Edition

A complete browser football management game set in the 2027/28 season. It runs fully in the browser, saves automatically to `localStorage`, and uses real Premier League and Women's Super League clubs and players with official club crests and league logos for identification, a live data feed and no 3D match engine. You can also manage a national team and compete in the World Cup inside your career, and play the Shuffle Draft mode against AI managers.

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
- **Live 2D matchday:** pre-match team talk, minute-by-minute simulation, pause, 1×/2×/4× speed, skip to full time, half-time instruction, live commentary, stats, player ratings and a full-time report. The same match console runs national-team, World Cup and Shuffle Draft fixtures.
- **International management & World Cup:** take charge of one of 32 national teams at career start or later from the International tab, alongside your club. Name a 23-player squad (the FM27 World Cup limit, not 26), set tactics, play three international friendlies a season and run dedicated international training camps with six focuses (Set Pieces, Pressing, Build-up, Finishing, Cohesion, Recovery) that apply when a fixture is completed. The World Cup comes at the end of every fourth season (first in 2028): eight groups of four, a Round of 16, quarter-finals, semi-finals and a final, with penalties for level knockout ties, live or instant matches, AI results simulated around yours, and the next season locked until the tournament is finished. Every fourth year the whole tournament is simulated if you do not manage a nation.
- **Shuffle Draft:** an offline single-player draft mode against AI managers. Every manager gets a set of 20 players, everyone picks one at the same time, and the sets rotate each round. Choose Knockout (2–32 managers), Groups + Knockout (8, 16 or 32) or League (2–20), and squad sizes of 14, 16, 18 or 20. Pool presets (World's Best, Wonderkids, Veterans, Leaders, Physical, or a custom pool by nationality, club, age and rating) and three quality levels shape the players. Bookmark players, re-draft up to five times between matches, get full recovery between matches, set tactics and play every match in the live match console. The draft autosaves on this device after every pick.
- **Tactics board:** five formations, drag-free player swapping and role assignment, projected strength, mentality, pressing, tempo, width and passing style.
- **Squad and contracts:** player profiles with attribute profiles and growth, shortlist, captaincy, renewals and player sales.
- **Transfers:** transfer market, shortlist, free agents, opening bids, counter-offers and wage-budget checks.
- **Training:** seven-day planner with focuses and intensity, tactical familiarity, development reports and a training ground upgrade path.
- **Scouting:** three scouts, five regions, timed trips and reports that uncover three prospects per completed trip.
- **Club office:** finances, board confidence and targets, four upgradeable facilities and a season-by-season record book.
- **Season and Messages:** full double round-robin fixtures, league tables, leaderboards, a colour-coded Messages screen, prize money, contract expiries, academy intake and multi-season rollover.
- **Licensing hub:** competition and club register, data notes, open-source notices and the project's licensing charter.
- **Clearer navigation (FM27-inspired):** seven primary menus in a top bar (Portal, Squad, Tactics, Recruitment, Training, Club, International), each with a dropdown of screens and a secondary tab row underneath. On narrower screens they fold into the menu button. Every area opens with a control panel of headline facts and key actions. Club colours run through the header strip and active states. This is an original implementation of the ideas in Football Manager's "Clearer interface, smoother navigation" article; no Football Manager assets or branding are used.
- **Messages inline:** the full Messages screen replaces the inbox drawer. Messages are colour-coded by topic, can be filtered by topic, and open in a reading pane (expanded inline on small screens) with a link to the related screen.
- **Preferences:** information density (Default, Detailed, Condensed), landing spots for every primary menu, remappable keyboard shortcuts with duplicate checks (1–7 for areas, M for matchday, I for Messages, P for Preferences by default), and a reorderable bookmarks bar with text labels.
- **Swappable Portal tiles:** the League pulse and Squad snapshot tiles exchange places with each other, and so do the League table and Club inbox tiles, using the Swap tile dropdown on the tile itself. The layout is saved.

## Real names, official crests and licences

Football 27 uses real competition, club and player names for identification. Club names, nicknames, home grounds and colours, and player names, shirt numbers, ages and nationalities follow public 2026/27 squad lists, checked in December 2026 and carried into a fictional 2027/28 season. Ratings, attributes, wages, contracts, potential and development are the game's own estimates. Initial free agents, academy graduates, scouting prospects and annual squad refills are generated players.

Club crests and league logos are the official marks of their owners and are shown for identification only. They come from the Premier League badge service (`resources.premierleague.com`), Wikipedia (the London City Lionesses crest and the Premier League logo) and the official WSL website (`wslfootball.com`, Women's Super League logo). They are trademarks of their clubs and leagues and are not covered by the project's MIT licence, which covers the code and other original artwork. Women's teams show the same crest as their parent club; London City Lionesses have their own. If a crest image cannot load, the game falls back to an original vector badge drawn in code. Football 27 is independent and not affiliated with the Premier League, the Women's Super League, any club, player or data provider. The project code is MIT licensed (see [LICENSE](LICENSE)); third-party packages and typefaces remain under their own licences, which are listed in the in-game Licensing hub.

## National teams, World Cup and Shuffle Draft

National teams are assembled from the real players of each nationality in the active league's squads, plus generated squad fillers stored in the career save (never in the free-agent list or transfer market). Each league has 32 national teams: the men's list is the 32 nationalities with the most players in the Premier League squads, and the women's list covers every nationality in the Women's Super League squads. National badges are original code-drawn roundels in national colours. The World Cup is the game's own fictional 32-team tournament (not affiliated with FIFA), and Shuffle Draft is an offline single-player mode against AI managers on this device, not an online service. Older saves keep working: the new international state is added on load without changing the save version.

## Theme

The interface uses the **Floodlit** theme: a night-match identity built on a deep pitch-green canvas with mown stripes, chalk-white Barlow Condensed type, floodlight-yellow actions, flat crisp panels and small radii (6–10 px), and no blur or gradients across hues. `src/styles-theme.css` holds the component styles (converted from the earlier light "Aurora Glass" layer) and `src/styles-floodlit.css` loads last with the hand-authored design layer: title screen, app shell, buttons, hero boards, message topics, dialogs and responsive title rules. The FM27-style top navigation, control panels, Messages screen, Preferences dialog, tile slots and density modes are styled across those two files. The new modes add `styles-console.css` (shared match console), `styles-international.css` and `styles-draft.css`.

## Tech

Vite 6, React 19, TypeScript, lucide-react, Barlow Condensed (display) and Barlow (body) via Fontsource, and plain CSS. Game logic lives in `src/game/`; real clubs and leagues are in `src/game/clubs.ts` and the real squads in `src/game/squads.ts`. Club crests live in `public/crests/` and league logos in `public/logos/`. Most crests are SVG; the three heaviest badges (Coventry City, Sunderland and Liverpool) are 320 px WebP images to keep the page light. They were made by drawing the same official SVG crest on a transparent canvas at 320 px on its longest side and saving it as WebP at quality 0.9; remake them the same way if a larger size is ever needed. Live data is fetched and applied by `src/game/live.ts` and `src/components/LiveData.tsx`; `scripts/build-live-data.mjs` writes the feed to `public/data/live.json` and the matching crest and logo content hashes to `src/game/asset-manifest.ts` before `npm run dev` and `npm run build`. Screens live in `src/pages/` and shared UI in `src/components/`. The screen registry is `src/navigation.ts`, and preferences (saved under `football27-prefs-v1` in `localStorage`) are in `src/preferences.ts`. International management lives in `src/game/international.ts`, `src/game/nations.ts` and `src/pages/InternationalPage.tsx`; Shuffle Draft lives in `src/game/draft.ts` and `src/pages/DraftPage.tsx` (saved under `football27-shuffle-draft-v1`). Both use the shared `src/components/MatchConsole.tsx` and the generic helpers in `src/game/match.ts`.
