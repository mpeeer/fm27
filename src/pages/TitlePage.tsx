import { useState } from 'react';
import { ArrowRight, CirclePlay, Crosshair, Gamepad2, Shield, Sparkles, UsersRound } from 'lucide-react';
import { CLUB_MAP, LEAGUES, clubsForLeague, totalRoundsFor } from '../game/data';
import { teamName, teamShortName } from '../game/player';
import type { Career, LeagueId } from '../game/types';
import { Crest, LeagueLogo } from '../components/Crest';
import { LiveBadge } from '../components/LiveData';

interface TitlePageProps {
  savedCareer: Career | null;
  onStart: (input: { clubId: string; leagueId: LeagueId; managerName: string }) => void;
  onContinue: () => void;
}

const HIGHLIGHTS = [
  { icon: CirclePlay, title: 'Play every match', text: '11-v-11 3D football in a floodlit stadium. Pick an on-pitch, first-person, broadcast or tactical camera, then pass, sprint, tackle and shoot.' },
  { icon: Gamepad2, title: 'Mouse, keyboard or touch', text: 'Move the mouse to run, left click to pass, hold right click to shoot. WASD and touch also work.' },
  { icon: UsersRound, title: 'Real squads', text: 'Premier League and Women’s Super League clubs with real 2026/27 players.' },
  { icon: Sparkles, title: 'Career mode', text: 'Play a full season, sign players, climb the table and start the next year.' },
];

export function TitlePage({ savedCareer, onStart, onContinue }: TitlePageProps) {
  const [leagueId, setLeagueId] = useState<LeagueId>('men');
  const [clubId, setClubId] = useState<string>(() => clubsForLeague('men')[0].id);
  const [managerName, setManagerName] = useState('Jamie Hale');
  const [confirmReplace, setConfirmReplace] = useState(false);
  const clubs = clubsForLeague(leagueId);
  const selected = CLUB_MAP[clubId] ?? clubs[0];

  // A saved career is only replaced after a second, explicit click.
  const handleStart = () => {
    if (!managerName.trim()) return;
    if (savedCareer && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    onStart({ clubId, leagueId, managerName: managerName.trim() });
  };

  const savedClub = savedCareer ? CLUB_MAP[savedCareer.clubId] ?? clubsForLeague(savedCareer.leagueId)[0] : null;

  return (
    <div className="title">
      <div className="title-glow" aria-hidden="true" />
      <header className="title-top">
        <div className="title-brand">
          <span className="brand-tile brand-tile-lg" aria-hidden="true">
            <b>F</b>
            <i>27</i>
          </span>
          <span className="brand-text">
            <strong>FOOTBALL 27</strong>
            <small>The football game · Career mode</small>
          </span>
        </div>
        <div className="title-top-right">
          <LiveBadge />
          <span className="title-edition">2027/28 season</span>
        </div>
      </header>

      <main className="title-hero">
        <section className="title-left">
          <span className="title-kicker">
            <i /> Play the match · Live the career
          </span>
          <h1 className="title-logo">
            <span className="tl-line">FOOTBALL</span>
            <span className="tl-num">27</span>
          </h1>
          <p className="title-tag">Step onto the pitch. Take the club all the way.</p>
          <p className="title-lede">
            Football 27 is a playable football game with a full career mode. Take control of every player in 11-v-11
            3D matches, score the goals yourself, then build your squad across the Premier League or the Women’s Super
            League.
          </p>

          <div className="title-stats">
            <div className="stat-tile">
              <b>34</b>
              <span>Playable clubs</span>
            </div>
            <div className="stat-tile">
              <b>680</b>
              <span>Real players</span>
            </div>
            <div className="stat-tile">
              <b>11<span>v</span>11</b>
              <span>3D matchday</span>
            </div>
            <div className="stat-tile">
              <b>90<span>′</span></b>
              <span>Every league match</span>
            </div>
          </div>

          {savedCareer && savedClub && (
            <div className="continue-card">
              <div className="continue-crest">
                <Crest club={savedClub} size={52} />
              </div>
              <div className="continue-text">
                <span className="continue-label">Saved career</span>
                <strong>{teamName(savedCareer.userTeamId)}</strong>
                <span>
                  {savedCareer.manager.name} · Season {savedCareer.seasonYear}/{String(savedCareer.seasonYear + 1).slice(2)} ·{' '}
                  {savedCareer.seasonComplete
                    ? 'Season complete'
                    : `Matchday ${Math.min(savedCareer.round + 1, totalRoundsFor(savedCareer.leagueId))} of ${totalRoundsFor(savedCareer.leagueId)}`}
                </span>
              </div>
              <button className="btn btn-primary btn-lg continue-btn" onClick={onContinue}>
                Continue career <ArrowRight size={18} />
              </button>
            </div>
          )}

          <div className="title-highlights">
            {HIGHLIGHTS.map((h) => {
              const Icon = h.icon;
              return (
                <div className="highlight" key={h.title}>
                  <span className="highlight-icon">
                    <Icon size={18} />
                  </span>
                  <div>
                    <strong>{h.title}</strong>
                    <p>{h.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="setup-card" aria-label="Start a new career">
          <div className="setup-head">
            <span className="section-kicker">New career</span>
            <h2>Start your career</h2>
            <p>Pick a league and a club. You can change club at any time by starting a new career.</p>
          </div>

          <div className="setup-field">
            <span className="setup-label">Choose a league</span>
            <div className="league-pick" role="group" aria-label="League">
              {(['men', 'women'] as LeagueId[]).map((lg) => (
                <button
                  key={lg}
                  className={`league-opt${leagueId === lg ? ' active' : ''}`}
                  onClick={() => {
                    setLeagueId(lg);
                    setClubId(clubsForLeague(lg)[0].id);
                    setConfirmReplace(false);
                  }}
                  aria-pressed={leagueId === lg}
                >
                  <LeagueLogo leagueId={lg} height={22} />
                  <strong>{LEAGUES[lg].name}</strong>
                  <span>
                    {clubsForLeague(lg).length} clubs · {totalRoundsFor(lg)} matchdays
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="setup-field">
            <div className="setup-label-row">
              <span className="setup-label">Choose your club</span>
              <span className="setup-hint">{selected.stadium}</span>
            </div>
            <div className="club-grid" role="group" aria-label="Clubs">
              {clubs.map((club) => {
                const active = club.id === clubId;
                return (
                  <button
                    key={club.id}
                    className={`club-tile${active ? ' active' : ''}`}
                    onClick={() => {
                      setClubId(club.id);
                      setConfirmReplace(false);
                    }}
                    aria-pressed={active}
                    title={`${club.name} · ${club.city} · Squad strength ${club.strength}`}
                  >
                    <Crest club={club} size={30} />
                    <span className="club-tile-text">
                      <strong>{club.shortName}</strong>
                      <small>STR {club.strength}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="setup-field">
            <label className="setup-label" htmlFor="manager-name">
              Your name
            </label>
            <input
              id="manager-name"
              className="text-input"
              value={managerName}
              onChange={(e) => {
                setManagerName(e.target.value);
                setConfirmReplace(false);
              }}
              maxLength={28}
              placeholder="Enter your name"
              autoComplete="off"
            />
          </div>

          {savedCareer && (
            <p className={`replace-warning${confirmReplace ? ' is-confirm' : ''}`}>
              {confirmReplace
                ? `Click again to replace your saved ${teamShortName(savedCareer.userTeamId)} career. This cannot be undone.`
                : `Starting a new career replaces your saved ${teamShortName(savedCareer.userTeamId)} career on this device.`}
            </p>
          )}

          <button className="btn btn-primary btn-lg setup-start" onClick={handleStart} disabled={!managerName.trim()}>
            {savedCareer ? (confirmReplace ? 'Replace saved career' : 'Start new career') : 'Start your career'}{' '}
            <ArrowRight size={18} />
          </button>
          <p className="setup-foot">
            <Shield size={13} /> Autosaves on this device. No account needed. <Crosshair size={13} /> Real 2026/27 squads;
            ratings are game estimates.
          </p>
        </section>
      </main>

      <footer className="title-foot">
        <span>
          Football 27 is an independent game, not affiliated with any league, club or player. Real club and player names,
          crests and logos are used for identification only.
        </span>
        <span>Code MIT · Barlow typefaces SIL OFL · Lucide icons ISC</span>
      </footer>
    </div>
  );
}
