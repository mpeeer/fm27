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
- **Season and inbox:** full double round-robin fixtures, league tables, leaderboards, inbox, prize money, contract expiries, academy intake and multi-season rollover.
- **Licensing hub:** competition and club register, open-source notices and the project's licensing charter.

## Originality and licences

Every league, club, player, crest, kit and stadium is fictional and made for this project. No real-world competition, club, player, sponsor, broadcaster or game publisher is represented. Crests are drawn procedurally as SVG. The project code is MIT licensed (see [LICENSE](LICENSE)); third-party packages and typefaces remain under their own licences, which are listed in the in-game Licensing hub.

## Theme

The interface uses the **Aurora Glass** theme: a soft aurora gradient backdrop, frosted translucent panels and sidebar, gradient teal-to-indigo actions, and deep-glass matchday heroes. It lives in `src/styles-glass.css`, which loads last and re-tokens the base styles; component logic is untouched.

## Tech

Vite 6, React 19, TypeScript, lucide-react, Barlow Condensed and Manrope via Fontsource, and plain CSS. Game logic lives in `src/game/`; screens live in `src/pages/` and shared UI in `src/components/`.
