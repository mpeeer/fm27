# Football 27 — Manager Edition

A complete browser football management game set in the 2027/28 season. It runs fully in the browser, saves automatically to `localStorage`, and uses an original, fictional football universe with no 3D match engine.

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

- **Two leagues, eight clubs:** Meridian Men's League and Meridian Women's League. Pick any club and league at the start.
- **Live 2D matchday:** pre-match team talk, minute-by-minute simulation, pause, 1×/2×/4× speed, skip to full time, half-time instruction, live commentary, stats, player ratings and a full-time report.
- **Tactics board:** five formations, drag-free player swapping and role assignment, projected strength, mentality, pressing, tempo, width and passing style.
- **Squad and contracts:** player profiles with attribute profiles and growth, shortlist, captaincy, renewals and player sales.
- **Transfers:** transfer market, shortlist, free agents, opening bids, counter-offers and wage-budget checks.
- **Training:** seven-day planner with focuses and intensity, tactical familiarity, development reports and a training ground upgrade path.
- **Scouting:** three scouts, five regions, timed trips and reports that uncover three prospects per completed trip.
- **Club office:** finances, board confidence and targets, four upgradeable facilities and a season-by-season record book.
- **Season and Messages:** full double round-robin fixtures, league tables, leaderboards, a colour-coded Messages screen, prize money, contract expiries, academy intake and multi-season rollover.
- **Licensing hub:** competition and club register, open-source notices and the project's licensing charter.
- **Clearer navigation (FM27-inspired):** six primary menus in a top bar (Portal, Squad, Tactics, Recruitment, Training, Club), each with a dropdown of screens and a secondary tab row underneath. Every area opens with a control panel of headline facts and key actions. Club colours run through the header strip and active states. This is an original implementation of the ideas in Football Manager's "Clearer interface, smoother navigation" article; no Football Manager assets or branding are used.
- **Messages inline:** the full Messages screen replaces the inbox drawer. Messages are colour-coded by topic, can be filtered by topic, and open in a reading pane (expanded inline on small screens) with a link to the related screen.
- **Preferences:** information density (Default, Detailed, Condensed), landing spots for every primary menu, remappable keyboard shortcuts with duplicate checks (1–6 for areas, M for matchday, I for Messages, P for Preferences by default), and a reorderable bookmarks bar with text labels.
- **Swappable Portal tiles:** the League pulse and Squad snapshot tiles exchange places with each other, and so do the League table and Club inbox tiles, using the Swap tile dropdown on the tile itself. The layout is saved.

## Originality and licences

Every league, club, player, crest, kit and stadium is fictional and made for this project. No real-world competition, club, player, sponsor, broadcaster or game publisher is represented. Crests are drawn procedurally as SVG. The project code is MIT licensed (see [LICENSE](LICENSE)); third-party packages and typefaces remain under their own licences, which are listed in the in-game Licensing hub.

## Theme

The interface uses the **Aurora Glass** theme: a soft aurora gradient backdrop, frosted translucent panels, gradient teal-to-indigo actions, and deep-glass matchday heroes. It lives in `src/styles-glass.css`, which loads last and re-tokens the base styles. The FM27-style top navigation, control panels, Messages screen, Preferences dialog, tile slots and density modes are styled at the end of the same file.

## Tech

Vite 6, React 19, TypeScript, lucide-react, Barlow Condensed and Manrope via Fontsource, and plain CSS. Game logic lives in `src/game/`; screens live in `src/pages/` and shared UI in `src/components/`. The screen registry is `src/navigation.ts`, and preferences (saved under `football27-prefs-v1` in `localStorage`) are in `src/preferences.ts`.
