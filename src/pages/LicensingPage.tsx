import { useState } from 'react';
import { ArrowLeft, BadgeCheck, Box, Code2, FileCheck2, Info, Scale, ShieldCheck } from 'lucide-react';
import { CLUBS, LEAGUES, LEAGUE_IDS } from '../game/data';
import { Crest } from '../components/Crest';

type LicenceTab = 'register' | 'software' | 'charter';

const REAL_WORLD_MARKS = 0;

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
          <h1>Every mark, cleared for play.</h1>
          <p className="page-sub">
            Football 27 is built on an original football universe. This register lists what the game uses, how it was
            made and why no real-world licence is required.
          </p>
        </div>
        <div className="licence-stamp">
          <BadgeCheck size={26} />
          <div>
            <strong>Original universe</strong>
            <span>Cleared for play · 2027/28</span>
          </div>
        </div>
      </div>

      <div className="licence-summary">
        <div className="licence-summary-item">
          <span>Original clubs</span>
          <strong>{CLUBS.length}</strong>
          <small>Names, crests, kits and stadiums</small>
        </div>
        <div className="licence-summary-item">
          <span>Original leagues</span>
          <strong>{LEAGUE_IDS.length}</strong>
          <small>Men’s and women’s divisions</small>
        </div>
        <div className="licence-summary-item">
          <span>Real-world marks used</span>
          <strong>{REAL_WORLD_MARKS}</strong>
          <small>No third-party football IP</small>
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
                <h2>Competition marks</h2>
                <p className="panel-sub">Each competition name, format and trophy identity is original to Football 27.</p>
              </div>
              <span className="tag tag-cleared"><BadgeCheck size={13} /> {LEAGUE_IDS.length} cleared</span>
            </div>
            <div className="league-register-grid">
              {LEAGUE_IDS.map((id) => {
                const league = LEAGUES[id];
                return (
                  <div className="register-card register-league" key={id}>
                    <div className="register-league-mark">{id === 'men' ? 'M' : 'W'}</div>
                    <div className="register-card-body">
                      <span className="cert-id">Cert. FM27-LG-{id.toUpperCase()}</span>
                      <h3>{league.name}</h3>
                      <p>{league.tagline}</p>
                      <span className="register-scope">Scope: competition name, format, branding and honours</span>
                    </div>
                    <span className="cleared-pill">Cleared</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <div>
                <h2>Club identity register</h2>
                <p className="panel-sub">Every crest is drawn from original vector geometry in this project. Each club fields a men’s and a women’s side.</p>
              </div>
              <span className="tag tag-cleared"><BadgeCheck size={13} /> {CLUBS.length} cleared</span>
            </div>
            <div className="club-register-grid">
              {CLUBS.map((club) => (
                <div className="register-card" key={club.id}>
                  <div className="register-crest">
                    <Crest club={club} size={44} />
                  </div>
                  <div className="register-card-body">
                    <span className="cert-id">Cert. FM27-CLB-{club.abbr}</span>
                    <h3>{club.name}</h3>
                    <p>{club.nickname} · {club.city} · {club.stadium}</p>
                    <span className="register-scope">
                      Scope: name, nickname, crest, colours, home ground
                    </span>
                  </div>
                  <span className="cleared-pill">Cleared</span>
                </div>
              ))}
            </div>
            <p className="licence-fineprint">
              All eight clubs, their nicknames, stadiums, histories and squads are fictional. Any resemblance to a real
              club or person is coincidental. Names, kits and crests may be reused freely in fan content made with
              Football 27.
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
              <h2>100% original football world</h2>
              <p>
                Every league, club, stadium, player, crest and kit in Football 27 is created for this project. No real
                competition, club, player, manager, sponsor, kit maker or broadcaster is represented in the game data.
              </p>
            </article>
            <article className="charter-card">
              <span className="charter-icon"><FileCheck2 size={22} /></span>
              <h2>How player identities are made</h2>
              <p>
                Players are generated from original first- and last-name pools, then given ratings, traits, ages and
                contracts by the game’s own development model. Names are checked for duplicates. No real footballer is
                referenced, licensed or simulated.
              </p>
            </article>
            <article className="charter-card">
              <span className="charter-icon"><Code2 size={22} /></span>
              <h2>How crests and kits are made</h2>
              <p>
                Crests are drawn live with code from six geometric badge shapes and eight field patterns, then coloured
                from each club’s own palette. No third-party logo files, photographs or badges are embedded. The only
                bundled typefaces are Barlow Condensed and Manrope, used under the SIL Open Font License and listed in
                the open-source notices.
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
                by any real football governing body, league, club, video game publisher or sports data provider. No
                real-world licence is claimed because no real-world football property is used.
              </p>
            </div>
          </div>
          <div className="charter-callout">
            <strong>In plain terms:</strong> every club, badge, player and trophy in the game is fictional and created
            for Football 27. The only third-party licences are the open-source tools and typefaces listed in the
            open-source notices.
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
