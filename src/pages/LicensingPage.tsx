import { useState } from 'react';
import { ArrowLeft, BadgeCheck, Box, Code2, FileCheck2, Info, Scale, ShieldCheck } from 'lucide-react';
import { CLUBS_BY_LEAGUE, LEAGUES, LEAGUE_IDS } from '../game/data';
import { Crest } from '../components/Crest';

type LicenceTab = 'register' | 'software' | 'charter';

const OFFICIAL_LOGOS = 0;
const TOTAL_CLUBS = LEAGUE_IDS.reduce((count, id) => count + CLUBS_BY_LEAGUE[id].length, 0);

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
          <h1>Real names. Original artwork.</h1>
          <p className="page-sub">
            Football 27 uses real Premier League and Women’s Super League clubs and real player names, with original
            crests drawn in code. This register lists what the game uses, how it was made and what it does not claim.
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
          <span>Leagues</span>
          <strong>{LEAGUE_IDS.length}</strong>
          <small>Premier League and Women’s Super League</small>
        </div>
        <div className="licence-summary-item">
          <span>Official badges or logos used</span>
          <strong>{OFFICIAL_LOGOS}</strong>
          <small>Every crest is original artwork</small>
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
                  Competition names are real and used for identification only. No official logos, typefaces, trophies or
                  broadcast graphics are included.
                </p>
              </div>
              <span className="tag tag-cleared"><BadgeCheck size={13} /> {LEAGUE_IDS.length} real names</span>
            </div>
            <div className="league-register-grid">
              {LEAGUE_IDS.map((id) => {
                const league = LEAGUES[id];
                return (
                  <div className="register-card register-league" key={id}>
                    <div className="register-league-mark">{id === 'men' ? 'M' : 'W'}</div>
                    <div className="register-card-body">
                      <span className="cert-id">Ref. FM27-LG-{id.toUpperCase()}</span>
                      <h3>{league.name}</h3>
                      <p>{league.tagline}</p>
                      <span className="register-scope">Scope: real competition name · no official branding</span>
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
                      Every crest is an original vector drawing made for this project, not an official badge.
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
                          Scope: real club name · original crest artwork
                        </span>
                      </div>
                      <span className="cleared-pill">Original crest</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          <div className="panel">
            <p className="licence-fineprint">
              Club names, nicknames, home grounds, colours and player names are real and are used for identification
              only. Football 27 is not affiliated with, sponsored by or endorsed by the Premier League, the Women’s
              Super League, any club, player, league or data provider. All crests are original vector drawings made for
              this project and are not copies of official badges. Squads start from public 2026/27 first-team lists and
              are carried into a fictional 2027/28 season; ratings, wages, contracts, potential and development are game
              data, not official statistics. Initial free agents, academy graduates, scouting prospects and annual
              squad refills are generated players.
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
                {CLUBS_BY_LEAGUE.women.length} Women’s Super League clubs of 2026/27. Competition names, club names, nicknames, home grounds and colours are facts used for
                identification. No official badge, logo, trophy, typeface or broadcaster graphic is included.
              </p>
            </article>
            <article className="charter-card">
              <span className="charter-icon"><FileCheck2 size={22} /></span>
              <h2>Real player names, game ratings</h2>
              <p>
                First-team squads start from public 2026/27 squad lists, with real names, shirt numbers, ages and
                nationalities. Overall ratings, attributes, wages, contracts, morale and development are set by the
                game’s own model for a fictional 2027/28 season. Initial free agents, academy graduates, scouting
                prospects and annual squad refills are generated players.
              </p>
            </article>
            <article className="charter-card">
              <span className="charter-icon"><Code2 size={22} /></span>
              <h2>Original crests, kits and code</h2>
              <p>
                Crests are drawn live with code from six geometric badge shapes and eight field patterns, then coloured
                from each club’s own palette. They are original artwork, not official badges. No third-party logo files,
                photographs or badges are embedded. The only bundled typefaces are Barlow Condensed and Manrope, used
                under the SIL Open Font License and listed in the open-source notices.
              </p>
            </article>
            <article className="charter-card">
              <span className="charter-icon"><Scale size={22} /></span>
              <h2>Code and game licence</h2>
              <p>
                The Football 27 codebase and original vector art are published under the MIT License, © 2026 mpeeer.
                You may run, study, change and share the project. Third-party packages stay under their own licences
                listed in the open-source notices.
              </p>
            </article>
          </div>
          <div className="panel charter-independence">
            <span className="charter-icon"><Info size={22} /></span>
            <div>
              <h2>Independence statement</h2>
              <p>
                Football 27 is an independent, unaffiliated project. It is not connected to, sponsored by or endorsed
                by the Premier League, the Women’s Super League, the Football Association, any club, player, manager,
                sponsor, broadcaster, data provider or game publisher. Club and player names are used for identification
                only, and no official branding is claimed or implied.
              </p>
            </div>
          </div>
          <div className="charter-callout">
            <strong>In plain terms:</strong> real club and player names, original badges and artwork, and game ratings
            that are our own estimates. Football 27 is not an official licensed football product.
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
