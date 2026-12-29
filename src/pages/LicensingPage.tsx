import { useState } from 'react';
import { ArrowLeft, BadgeCheck, Box, Code2, FileCheck2, Info, Scale, ShieldCheck } from 'lucide-react';
import { CLUBS_BY_LEAGUE, CREST_FILES, LEAGUES, LEAGUE_IDS } from '../game/data';
import { Crest, LeagueLogo } from '../components/Crest';

type LicenceTab = 'register' | 'software' | 'charter';

const TOTAL_CLUBS = LEAGUE_IDS.reduce((count, id) => count + CLUBS_BY_LEAGUE[id].length, 0);
const UNIQUE_CRESTS = new Set(Object.values(CREST_FILES)).size;
const LEAGUE_LOGOS = LEAGUE_IDS.length;

// Women's clubs whose crest file is also used by another club (their parent club).
const CREST_USE = new Map<string, number>();
for (const id of LEAGUE_IDS) {
  for (const club of CLUBS_BY_LEAGUE[id]) {
    const file = CREST_FILES[club.id];
    if (file) CREST_USE.set(file, (CREST_USE.get(file) ?? 0) + 1);
  }
}
const SHARED_WOMEN_CLUBS = CLUBS_BY_LEAGUE.women
  .filter((club) => (CREST_USE.get(CREST_FILES[club.id] ?? '') ?? 0) > 1)
  .map((club) => club.name);
const listNames = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

const SOFTWARE_NOTICES = [
  { name: 'React 19', use: 'Interface library', licence: 'MIT', note: 'Copyright Meta Platforms, Inc. and affiliates.' },
  { name: 'React DOM 19', use: 'Web renderer', licence: 'MIT', note: 'Copyright Meta Platforms, Inc. and affiliates.' },
  { name: 'Lucide React', use: 'Icon set', licence: 'ISC', note: 'Copyright Lucide Contributors.' },
  { name: 'Barlow Condensed', use: 'Display typeface', licence: 'SIL OFL 1.1', note: 'Copyright The Barlow Project Authors.' },
  { name: 'Manrope', use: 'Body typeface', licence: 'SIL OFL 1.1', note: 'Copyright The Manrope Project Authors.' },
  { name: 'Fontsource', use: 'Self-hosted font loading', licence: 'MIT', note: 'Fontsource package loaders.' },
  { name: 'Vite', use: 'Development server and bundler', licence: 'MIT', note: 'Copyright VoidZero Inc. and Vite contributors.' },
  { name: '@vitejs/plugin-react', use: 'React fast refresh for Vite', licence: 'MIT', note: 'Copyright Evan You and Vite contributors.' },
  { name: 'TypeScript', use: 'Type system and compiler', licence: 'Apache-2.0', note: 'Copyright Microsoft Corporation.' },
];

interface LicensingPageProps {
  standalone?: boolean;
  onBack?: () => void;
}

export function LicensingPage({ standalone = false, onBack }: LicensingPageProps) {
  const [tab, setTab] = useState<LicenceTab>('register');

  const body = (
    <>
      {standalone ? (
        <div className="standalone-top">
          <button className="btn btn-secondary btn-sm" onClick={onBack}>
            <ArrowLeft size={16} /> Back to title
          </button>
        </div>
      ) : null}

      <div className="page-head">
        <div>
          <p className="eyebrow"><Scale size={15} /> Licensing hub</p>
          <h1>Real names. Real crests.</h1>
          <p className="page-sub">
            Football 27 uses real Premier League and Women’s Super League clubs and players, with official club crests
            and league logos for identification. This register lists what the game uses, where it comes from and what
            it does not claim.
          </p>
        </div>
        <div className="licence-stamp">
          <BadgeCheck size={26} />
          <div>
            <strong>Independent project</strong>
            <span>Unlicensed · unaffiliated · 2027/28</span>
          </div>
        </div>
      </div>

      <div className="licence-summary">
        <div className="licence-summary-item">
          <span>Clubs in the game</span>
          <strong>{TOTAL_CLUBS}</strong>
          <small>{CLUBS_BY_LEAGUE.men.length} Premier League · {CLUBS_BY_LEAGUE.women.length} Women’s Super League</small>
        </div>
        <div className="licence-summary-item">
          <span>Official club crests</span>
          <strong>{UNIQUE_CRESTS}</strong>
          <small>Used for identification · shared where a club has one crest</small>
        </div>
        <div className="licence-summary-item">
          <span>League logos</span>
          <strong>{LEAGUE_LOGOS}</strong>
          <small>Premier League and Women’s Super League</small>
        </div>
        <div className="licence-summary-item">
          <span>Open-source notices</span>
          <strong>{SOFTWARE_NOTICES.length}</strong>
          <small>Core libraries and typefaces</small>
        </div>
      </div>

      <div className="tabs licence-tabs" role="tablist" aria-label="Licensing sections">
        <button role="tab" aria-selected={tab === 'register'} className={tab === 'register' ? 'active' : ''} onClick={() => setTab('register')}>
          <ShieldCheck size={16} /> Club & league register
        </button>
        <button role="tab" aria-selected={tab === 'software'} className={tab === 'software' ? 'active' : ''} onClick={() => setTab('software')}>
          <Code2 size={16} /> Open-source notices
        </button>
        <button role="tab" aria-selected={tab === 'charter'} className={tab === 'charter' ? 'active' : ''} onClick={() => setTab('charter')}>
          <FileCheck2 size={16} /> Licensing charter
        </button>
      </div>

      {tab === 'register' && (
        <div className="licence-panel">
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>Competition register</h2>
                <p className="panel-sub">
                  Competition names and logos are real and used for identification only. The Premier League and Women’s
                  Super League logos are trademarks of their owners and are not covered by the project’s MIT licence.
                </p>
              </div>
              <span className="tag tag-cleared"><BadgeCheck size={13} /> {LEAGUE_IDS.length} real names</span>
            </div>
            <div className="league-register-grid">
              {LEAGUE_IDS.map((id) => {
                const league = LEAGUES[id];
                return (
                  <div className="register-card register-league" key={id}>
                    <div className="register-league-mark">
                      <LeagueLogo leagueId={id} height={26} />
                    </div>
                    <div className="register-card-body">
                      <span className="cert-id">Ref. FM27-LG-{id.toUpperCase()}</span>
                      <h3>{league.name}</h3>
                      <p>{league.tagline}</p>
                      <span className="register-scope">Scope: real competition name · official logo for identification</span>
                    </div>
                    <span className="cleared-pill">Real name</span>
                  </div>
                );
              })}
            </div>
          </div>

          {LEAGUE_IDS.map((id) => {
            const league = LEAGUES[id];
            const clubs = CLUBS_BY_LEAGUE[id];
            return (
              <div className="panel" key={id}>
                <div className="panel-head">
                  <div>
                    <h2>{league.name} clubs</h2>
                    <p className="panel-sub">
                      {id === 'men'
                        ? `The ${clubs.length} Premier League clubs of 2026/27. Club names, nicknames, home grounds and colours are real.`
                        : `The ${clubs.length} Women’s Super League clubs of 2026/27. Club names, nicknames, home grounds and colours are real.`}{' '}
                      Every club shows its official crest for identification only.
                    </p>
                  </div>
                  <span className="tag tag-cleared"><BadgeCheck size={13} /> {clubs.length} clubs</span>
                </div>
                <div className="club-register-grid">
                  {clubs.map((club) => (
                    <div className="register-card" key={club.id}>
                      <div className="register-crest">
                        <Crest club={club} size={44} />
                      </div>
                      <div className="register-card-body">
                        <span className="cert-id">Ref. FM27-CLB-{club.id.toUpperCase()}</span>
                        <h3>{club.name}</h3>
                        <p>{club.nickname} · {club.city} · {club.stadium}</p>
                        <span className="register-scope">
                          Scope: real club name · official club crest
                        </span>
                      </div>
                      <span className="cleared-pill">Official crest</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>Crest and logo sources</h2>
                <p className="panel-sub">
                  Official crests and league logos come from the competitions’ public image services and Wikipedia. They
                  are shown for identification only and stay the property of their owners.
                </p>
              </div>
              <span className="tag"><Info size={13} /> Trademarks of their owners</span>
            </div>
            <div className="licence-notes-grid">
              <div className="licence-note">
                <h3>Premier League badge service</h3>
                <p>
                  The crests of the {CLUBS_BY_LEAGUE.men.length} Premier League clubs, West Ham United Women,
                  Birmingham City Women and Charlton Athletic Women, and the shared crests of the{' '}
                  {SHARED_WOMEN_CLUBS.length} Women’s Super League clubs that use their parent club’s badge (
                  {listNames(SHARED_WOMEN_CLUBS)}) are the official club badges published by the Premier League
                  (resources.premierleague.com).
                </p>
              </div>
              <div className="licence-note">
                <h3>Other crests and league logos</h3>
                <p>
                  The London City Lionesses crest and the Premier League logo come from Wikipedia. The Women’s Super
                  League logo comes from the official WSL website (wslfootball.com). The game redraws a club badge in
                  code only when its crest image cannot load.
                </p>
              </div>
            </div>
          </div>

          <div className="panel">
            <p className="licence-fineprint">
              Club names, nicknames, home grounds, colours, player names, club crests and league logos are real and are
              used for identification only. All club crests and league logos remain the trademarks of their respective
              clubs and leagues and are not covered by the project’s MIT licence. Football 27 is not affiliated with,
              sponsored by or endorsed by the Premier League, the Women’s Super League, any club, player, league or data
              provider. Squads start from public 2026/27 first-team lists and are carried into a fictional 2027/28
              season; ratings, wages, contracts, potential and development are game data, not official statistics.
              Initial free agents, academy graduates, scouting prospects, annual squad refills and national-team squad
              fillers are generated players. National teams show original code-drawn roundels in national colours, not
              official federation crests. The World Cup and Shuffle Draft are fictional in-game competitions and are not
              affiliated with or endorsed by FIFA or any football federation.
            </p>
          </div>
        </div>
      )}

      {tab === 'software' && (
        <div className="licence-panel">
          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>Open-source software notices</h2>
                <p className="panel-sub">Football 27 is built with the following open-source packages. Each remains under its own licence.</p>
              </div>
              <span className="tag"><Box size={13} /> Third-party</span>
            </div>
            <div className="table-wrap">
              <table className="data-table licence-table">
                <thead>
                  <tr>
                    <th>Package or asset</th>
                    <th>Used for</th>
                    <th>Licence</th>
                    <th>Copyright notice</th>
                  </tr>
                </thead>
                <tbody>
                  {SOFTWARE_NOTICES.map((item) => (
                    <tr key={item.name}>
                      <td><strong>{item.name}</strong></td>
                      <td>{item.use}</td>
                      <td><span className="licence-pill">{item.licence}</span></td>
                      <td className="muted">{item.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="licence-notes-grid">
              <div className="licence-note">
                <h3>MIT License</h3>
                <p>
                  Permission is granted, free of charge, to use, copy, modify, merge, publish, distribute, sublicense
                  and sell copies of the MIT-licensed packages, provided the copyright notice and permission notice are
                  included. The software is provided “as is”, without warranty of any kind.
                </p>
              </div>
              <div className="licence-note">
                <h3>SIL Open Font License 1.1</h3>
                <p>
                  Barlow Condensed and Manrope are licensed under the SIL Open Font License. They may be used, studied,
                  modified and redistributed freely, including bundled with software, provided they are not sold by
                  themselves.
                </p>
              </div>
              <div className="licence-note">
                <h3>ISC & Apache-2.0</h3>
                <p>
                  Lucide is distributed under the ISC licence. TypeScript is distributed under Apache-2.0, which
                  includes an express grant of patent rights. Full licence texts ship with the packages in the
                  dependency tree.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'charter' && (
        <div className="licence-panel">
          <div className="charter-grid">
            <article className="charter-card">
              <span className="charter-icon"><ShieldCheck size={22} /></span>
              <h2>Real clubs, real competitions</h2>
              <p>
                Football 27 names {TOTAL_CLUBS} real clubs: the {CLUBS_BY_LEAGUE.men.length} Premier League clubs and the{' '}
                {CLUBS_BY_LEAGUE.women.length} Women’s Super League clubs of 2026/27. Competition names, club names, nicknames, home grounds, colours, club
                crests and league logos are real and used for identification. All crests and logos stay the property of
                their owners.
              </p>
            </article>
            <article className="charter-card">
              <span className="charter-icon"><FileCheck2 size={22} /></span>
              <h2>Real player names, game ratings</h2>
              <p>
                First-team squads start from public 2026/27 squad lists, with real names, shirt numbers, ages and
                nationalities, and refresh from the game’s live data feed. Overall ratings, attributes, wages, contracts,
                morale and development are set by the game’s own model for a fictional 2027/28 season. Initial free
                agents, academy graduates, scouting prospects, annual squad refills and national-team squad fillers are
                generated players. National team roundels are original drawings, and the World Cup and Shuffle Draft are
                fictional in-game competitions.
              </p>
            </article>
            <article className="charter-card">
              <span className="charter-icon"><Code2 size={22} /></span>
              <h2>Official crests, original code</h2>
              <p>
                Club crests and league logos are official marks used for identification only. They are not part of the
                MIT licence, and the game’s code-drawn badges appear only as a fallback when a crest image cannot load.
                The interface, game code and other artwork are original to the project. The bundled typefaces are
                Barlow Condensed and Manrope, used under the SIL Open Font License and listed in the open-source notices.
              </p>
            </article>
            <article className="charter-card">
              <span className="charter-icon"><Scale size={22} /></span>
              <h2>Code and game licence</h2>
              <p>
                The Football 27 codebase and original artwork are published under the MIT License, © 2026 mpeeer. You
                may run, study, change and share the project. Club crests, league logos and third-party packages are not
                covered by that licence and stay under their owners’ terms.
              </p>
            </article>
          </div>
          <div className="panel charter-independence">
            <span className="charter-icon"><Info size={22} /></span>
            <div>
              <h2>Independence statement</h2>
              <p>
                Football 27 is an independent, unaffiliated project. It is not connected to, sponsored by or endorsed
                by the Premier League, the Women’s Super League, the Football Association, FIFA, any club, player,
                manager, sponsor, broadcaster, data provider or game publisher. Club and player names, crests and logos
                are used for identification only, and no official endorsement is claimed or implied. National team
                badges are original code-drawn roundels, not official federation or FIFA marks.
              </p>
            </div>
          </div>
          <div className="charter-callout">
            <strong>In plain terms:</strong> real club and player names, official club crests and league logos used for
            identification, original code-drawn national team roundels, original code, and game ratings and squad
            fillers that are our own estimates and creations. The World Cup is a fictional tournament, Shuffle Draft is
            an offline single-player mode against AI managers, and Football 27 is not an official licensed football
            product.
          </div>
        </div>
      )}
    </>
  );

  if (standalone) {
    return (
      <div className="standalone-licensing">
        <div className="page">{body}</div>
      </div>
    );
  }
  return body;
}
