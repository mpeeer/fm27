import type { ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { totalRoundsFor } from '../game/data';
import { getClub } from '../game/career';
import { assetUrl } from '../game/clubs';
import type { Career } from '../game/types';
import { SCREENS, type ScreenId } from '../navigation';
import { Crest } from './Crest';

interface ShellProps {
  career: Career;
  screen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onSaveExit: () => void;
  children: ReactNode;
}

export function Shell({ career, screen, onNavigate, onSaveExit, children }: ShellProps) {
  const club = getClub(career);
  const total = totalRoundsFor(career.leagueId);
  const seasonLabel = `${career.seasonYear}/${String(career.seasonYear + 1).slice(2)}`;
  const roundLabel = career.seasonComplete ? 'Season complete' : `Matchday ${Math.min(career.round + 1, total)}/${total}`;

  return (
    <div className="shell">
      <img className="shell-bg" src={assetUrl('career-stadium.webp')} alt="" aria-hidden="true" />
      <span className="shell-bg-shade" aria-hidden="true" />

      <header className="shell-top">
        <button className="shell-brand" onClick={() => onNavigate('hub')} aria-label="Football 27 career home">
          <span className="brand-tile" aria-hidden="true">
            <b>F</b>
            <i>27</i>
          </span>
          <span className="brand-text">
            <strong>Football 27</strong>
            <small>Career mode</small>
          </span>
        </button>

        <nav className="shell-nav" aria-label="Main navigation">
          {SCREENS.map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                className={`shell-tab${active ? ' active' : ''}`}
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="shell-right">
          <div className="shell-club">
            <Crest club={club} size={30} />
            <div className="shell-club-text">
              <strong>{club.shortName}</strong>
              <small>
                {seasonLabel} · {roundLabel}
              </small>
            </div>
          </div>
          <button className="shell-exit" onClick={onSaveExit} title="Save and return to the title screen">
            <LogOut size={16} />
            <span>Save &amp; exit</span>
          </button>
        </div>
      </header>

      <main className="shell-main">{children}</main>

      <nav className="shell-bottom" aria-label="Main navigation">
        {SCREENS.map((item) => {
          const Icon = item.icon;
          const active = screen === item.id;
          return (
            <button
              key={item.id}
              className={`shell-bottom-tab${active ? ' active' : ''}`}
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button className="shell-bottom-tab" onClick={onSaveExit}>
          <LogOut size={20} />
          <span>Exit</span>
        </button>
      </nav>
    </div>
  );
}
