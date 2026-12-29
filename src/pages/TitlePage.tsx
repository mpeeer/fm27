import { useState } from 'react';
import { ArrowRight, CheckCircle2, CirclePlay, FileCheck2, Globe, Shuffle, SlidersHorizontal, UsersRound } from 'lucide-react';
import { CLUB_MAP, LEAGUES, clubsForLeague, totalRoundsFor } from '../game/data';
import { NATIONS, nationsForLeague } from '../game/nations';
import { teamName, teamShortName } from '../game/player';
import type { Career, LeagueId } from '../game/types';
import { Crest, LeagueLogo, MiniMark } from '../components/Crest';
import { LiveBadge } from '../components/LiveData';
import { LicensingPage } from './LicensingPage';

interface TitlePageProps {
  savedCareer: Career | null;
  onStart: (input: { clubId: string; leagueId: LeagueId; managerName: string; nationId?: string | null }) => void;
  onContinue: () => void;
  onOpenDraft: () => void;
  hasDraft: boolean;
}

function StadiumArt() {
  return (
    <svg className="stadium-art" viewBox="0 0 900 620" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f4c84a" stopOpacity="0.22" />
          <stop offset="0.7" stopColor="#f4c84a" stopOpacity="0.03" />
          <stop offset="1" stopColor="#f4c84a" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="pitchGlow" cx="50%" cy="78%" r="55%">
          <stop offset="0" stopColor="#2f8f64" stopOpacity="0.42" />
          <stop offset="1" stopColor="#0e2c2b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="900" height="620" fill="url(#pitchGlow)" />
      <polygon points="60,0 150,0 500,620 80,620" fill="url(#beam)" />
      <polygon points="840,0 750,0 400,620 820,620" fill="url(#beam)" />
      <g fill="none" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="2">
        <path d="M-40 430 Q450 250 940 430" />
        <path d="M-40 462 Q450 284 940 462" />
        <path d="M-40 494 Q450 318 940 494" />
        <ellipse cx="450" cy="610" rx="470" ry="210" />
        <ellipse cx="450" cy="610" rx="300" ry="132" />
        <line x1="450" y1="378" x2="450" y2="620" />
        <ellipse cx="450" cy="608" rx="112" ry="46" />
        <path d="M176 620 V520 H724 V620" />
        <path d="M292 620 V566 H608 V620" />
      </g>
      <g fill="#ffffff" fillOpacity="0.07">
        {Array.from({ length: 16 }).map((_, i) => (
          <rect key={i} x={56 + i * 50} y={300 - Math.abs(7 - i) * 9} width="20" height={140 + Math.abs(7 - i) * 18} rx="6" />
        ))}
      </g>
      <g fill="#f4c84a" fillOpacity="0.55">
        <circle cx="150" cy="196" r="4" />
        <circle cx="210" cy="182" r="3" />
        <circle cx="278" cy="170" r="3.4" />
        <circle cx="624" cy="172" r="3" />
        <circle cx="692" cy="184" r="4" />
        <circle cx="752" cy="198" r="3" />
      </g>
    </svg>
  );
}

export function TitlePage({ savedCareer, onStart, onContinue, onOpenDraft, hasDraft }: TitlePageProps) {
  const [leagueId, setLeagueId] = useState<LeagueId>('men');
  const [clubId, setClubId] = useState<string>(() => clubsForLeague('men')[0].id);
  const [managerName, setManagerName] = useState('Jamie Hale');
  const [nationId, setNationId] = useState('');
  const [showLicensing, setShowLicensing] = useState(false);
  const clubs = clubsForLeague(leagueId);
  const nations = nationsForLeague(leagueId);
  const selected = CLUB_MAP[clubId] ?? clubs[0];
  const selectedNation = nationId ? NATIONS[nationId] ?? null : null;

  if (showLicensing) {
    return <LicensingPage standalone onBack={() => setShowLicensing(false)} />;
  }

  const handleStart = () => {
    if (!managerName.trim()) return;
    onStart({ clubId, leagueId, managerName: managerName.trim(), nationId: nationId || null });
  };

  return (
    <div className="title-screen">
      <div className="title-glow" aria-hidden="true" />
      <header className="title-nav">
        <button className="brand-button title-brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <MiniMark size={38} />
          <span className="brand-text">
            <strong>FOOTBALL 27</strong>
            <small>Manager edition</small>
          </span>
        </button>
        <div className="title-nav-right">
          <LiveBadge />
          <span className="title-edition">2027/28 season</span>
          <button className="title-link" onClick={() => setShowLicensing(true)}>
            <FileCheck2 size={15} /> Licensing hub
          </button>
        </div>
      </header>

      <main className="title-hero">
        <StadiumArt />
        <section className="title-copy">
          <span className="edition-chip">
            <span className="edition-dot" /> A new era of football management
          </span>
          <h1 className="title-logo">
            FOOTBALL <span>27</span>
          </h1>
          <p className="title-tagline">Run the club. Own the matchday.</p>
          <p className="title-lede">
            Build a squad, set the press and make the call from the dugout. Football 27 is a complete management game with
            the Premier League and the Women’s Super League, real players, live 2D matchdays, official club crests,
            national teams and a World Cup inside your career.
          </p>

          {savedCareer && (
            <div className="continue-card">
              <div className="continue-crest">
                <Crest club={CLUB_MAP[savedCareer.clubId] ?? clubsForLeague(savedCareer.leagueId)[0]} size={46} />
              </div>
              <div className="continue-text">
                <span className="continue-label">Your saved career</span>
                <strong>{teamName(savedCareer.userTeamId)}</strong>
                <span>
                  {savedCareer.manager.name} · Season {savedCareer.seasonYear}/{String(savedCareer.seasonYear + 1).slice(2)} ·{' '}
                  {savedCareer.seasonComplete
                    ? 'Season complete'
                    : `Matchday ${Math.min(savedCareer.round + 1, totalRoundsFor(savedCareer.leagueId))} of ${totalRoundsFor(savedCareer.leagueId)}`}
                </span>
              </div>
              <button className="btn btn-primary continue-btn" onClick={onContinue}>
                Continue career <ArrowRight size={17} />
              </button>
            </div>
          )}

          <div className="draft-entry-card">
            <span className="draft-entry-mark" aria-hidden="true"><Shuffle size={21} /></span>
            <div className="draft-entry-text">
              <span className="continue-label">New game mode</span>
              <strong>Shuffle Draft</strong>
              <p>Take on AI managers in a knockout, group or league run. Each round you pick from a shared set of 20 players, rotate through new sets, bookmark targets and re-draft up to five times.</p>
            </div>
            <button className="btn btn-secondary draft-entry-btn" onClick={onOpenDraft}>
              {hasDraft ? 'Resume draft' : 'Play Shuffle Draft'} <ArrowRight size={16} />
            </button>
          </div>

          <div className="feature-grid">
            <div className="feature-item">
              <span className="feature-icon"><CirclePlay size={19} /></span>
              <div>
                <strong>Live 2D matchday</strong>
                <p>Every minute, every chance, with a half-time call to make.</p>
              </div>
            </div>
            <div className="feature-item">
              <span className="feature-icon"><Globe size={19} /></span>
              <div>
                <strong>International & World Cup</strong>
                <p>Manage a national team in your career: 23-player squads, dedicated training and the World Cup.</p>
              </div>
            </div>
            <div className="feature-item">
              <span className="feature-icon"><Shuffle size={19} /></span>
              <div>
                <strong>Shuffle Draft</strong>
                <p>Draft from rotating sets of 20 players and chase a title against AI managers.</p>
              </div>
            </div>
            <div className="feature-item">
              <span className="feature-icon"><UsersRound size={19} /></span>
              <div>
                <strong>Men’s & women’s leagues</strong>
                <p>Two complete divisions with their own squads and title races.</p>
              </div>
            </div>
            <div className="feature-item">
              <span className="feature-icon"><SlidersHorizontal size={19} /></span>
              <div>
                <strong>Deep club control</strong>
                <p>Transfers, contracts, scouting, training and the board.</p>
              </div>
            </div>
            <div className="feature-item">
              <span className="feature-icon"><FileCheck2 size={19} /></span>
              <div>
                <strong>Real clubs and players</strong>
                <p>Premier League and WSL squads, with official club crests and a full data register.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="setup-card" aria-label="Start a new career">
          <div className="setup-head">
            <span className="section-tag">New career</span>
            <h2>Take the dugout</h2>
            <p>Choose your club and league. You can start fresh at any time.</p>
          </div>

          <div className="setup-field">
            <span className="setup-label" id="league-label">Choose a league</span>
            <div className="segmented league-toggle" role="group" aria-labelledby="league-label">
              {(['men', 'women'] as LeagueId[]).map((lg) => (
                <button
                  key={lg}
                  className={leagueId === lg ? 'active' : ''}
                  onClick={() => {
                    setLeagueId(lg);
                    setClubId(clubsForLeague(lg)[0].id);
                    setNationId('');
                  }}
                  aria-pressed={leagueId === lg}
                >
                  <span className="league-toggle-logo">
                    <LeagueLogo leagueId={lg} height={17} />
                  </span>
                  <strong>{LEAGUES[lg].name}</strong>
                  <span>{clubsForLeague(lg).length} clubs · {totalRoundsFor(lg)} matchdays</span>
                </button>
              ))}
            </div>
          </div>

          <div className="setup-field">
            <div className="setup-label-row">
              <span className="setup-label">Choose your club</span>
              <span className="setup-hint">
                {selected.stadium} · {selected.capacity.toLocaleString('en-GB')} seats
              </span>
            </div>
            <div className="club-select-grid" role="group" aria-label="Clubs">
              {clubs.map((club) => {
                const active = club.id === clubId;
                const clubStrength = club.strength;
                return (
                  <button
                    key={club.id}
                    className={`club-select-card ${active ? 'active' : ''}`}
                    onClick={() => setClubId(club.id)}
                    aria-pressed={active}
                  >
                    <Crest club={club} size={31} />
                    <span className="club-select-text">
                      <strong>{club.shortName}</strong>
                      <small>{club.city} · Squad {clubStrength}</small>
                    </span>
                    {active && <CheckCircle2 size={16} className="club-select-check" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="setup-field">
            <div className="setup-label-row">
              <label className="setup-label" htmlFor="nation-select">National team (optional)</label>
              <span className="setup-hint">32 nations · 23-player World Cup squads</span>
            </div>
            <div className="nation-select-wrap">
              <Globe size={16} className="nation-select-icon" aria-hidden="true" />
              <select
                id="nation-select"
                className="text-input manager-input nation-select"
                value={nationId}
                onChange={(e) => setNationId(e.target.value)}
              >
                <option value="">No national team — focus on your club</option>
                {nations.map((nation) => (
                  <option key={nation.id} value={nation.id}>{nation.name}</option>
                ))}
              </select>
            </div>
            <p className="field-hint">
              {selectedNation
                ? `You will manage ${selectedNation.name} alongside your club: friendlies, a 23-player squad, dedicated international training and the World Cup at the end of every fourth season.`
                : 'You can also take a national job later from the International tab in your career.'}
            </p>
          </div>

          <div className="setup-field">
            <label className="setup-label" htmlFor="manager-name">Your name</label>
            <input
              id="manager-name"
              className="text-input manager-input"
              value={managerName}
              onChange={(e) => setManagerName(e.target.value)}
              maxLength={28}
              placeholder="Enter your name"
              autoComplete="off"
            />
          </div>

          {savedCareer && (
            <p className="replace-warning">
              Starting a new career replaces your saved {teamShortName(savedCareer.userTeamId)} career on this device.
            </p>
          )}

          <button className="btn btn-primary btn-lg setup-start" onClick={handleStart} disabled={!managerName.trim()}>
            {savedCareer ? 'Start new career' : 'Start your career'} <ArrowRight size={18} />
          </button>
          <p className="setup-foot">Autosaves on this device. No account needed. Real 2026/27 squads; ratings are game estimates; club crests are official badges used for identification.</p>
        </section>
      </main>

      <footer className="title-footer">
        <span>Football 27 is an independent, unaffiliated football management game. Real club and player names, crests and logos are used for identification only.</span>
        <button className="title-link" onClick={() => setShowLicensing(true)}>
          Read the licence register
        </button>
      </footer>
    </div>
  );
}
