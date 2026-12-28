import { useState } from 'react';
import { Compass, MapPin, Plane, Telescope, UsersRound } from 'lucide-react';
import { SCOUT_REGIONS } from '../game/data';
import {
  currentDateIso,
  getScoutDuration,
  hasActiveAssignment,
} from '../game/career';
import { addDaysIso, formatDateLong, initials, moneyShort } from '../game/format';
import type { Career, EngineResult } from '../game/types';
import { Avatar, Stars } from '../components/PlayerVisuals';

interface ScoutingPageProps {
  career: Career;
  onAssign: (scoutId: string, regionId: string) => EngineResult;
  onRecall: (scoutId: string) => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ScoutingPage({ career, onAssign, onRecall, notify }: ScoutingPageProps) {
  const [choices, setChoices] = useState<Record<string, string>>({});
  const activeTrips = career.scouts
    .map((scout) => ({ scout, assignment: career.assignments[scout.id] }))
    .filter((x) => x.assignment);
  const idleCount = career.scouts.length - activeTrips.length;
  const lastReportMessages = career.inbox.filter((m) => m.type === 'scout').slice(0, 3);

  const defaultChoice = (scoutId: string, index: number) => choices[scoutId] ?? SCOUT_REGIONS[index % SCOUT_REGIONS.length].id;

  const send = (scoutId: string) => {
    const scoutIndex = career.scouts.findIndex((s) => s.id === scoutId);
    const regionId = defaultChoice(scoutId, scoutIndex);
    const result = onAssign(scoutId, regionId);
    const region = SCOUT_REGIONS.find((r) => r.id === regionId);
    if (result.ok) {
      notify(`${career.scouts[scoutIndex]?.name ?? 'Scout'} is on the way to ${region?.name ?? 'the region'}.`, 'success');
    } else {
      notify(result.message, 'error');
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Scouting network</p>
          <h1>Find the next star</h1>
          <p className="page-sub">Send your scouts across the world. Each completed trip uncovers three unattached prospects with a scout rating and verdict.</p>
        </div>
      </div>

      <div className="stat-strip">
        <div className="stat-strip-item">
          <span>Club balance</span>
          <strong>{moneyShort(career.finances.balance)}</strong>
          <small>Scouting trips are paid from here</small>
        </div>
        <div className="stat-strip-item">
          <span>Scouts available</span>
          <strong>{idleCount} <small className="inline-denom">/ {career.scouts.length}</small></strong>
          <small>{activeTrips.length} {activeTrips.length === 1 ? 'trip' : 'trips'} in progress</small>
        </div>
        <div className="stat-strip-item">
          <span>Scouting network</span>
          <strong>Level {career.facilities.scouting}</strong>
          <small>{career.facilities.scouting >= 5 ? 'Trips finish 2 matchdays sooner' : career.facilities.scouting >= 4 ? 'Trips finish 1 matchday sooner' : 'Upgrade in Club office to speed up trips'}</small>
        </div>
        <div className="stat-strip-item">
          <span>Free agents found</span>
          <strong>{career.freeAgents.length}</strong>
          <small>Ready to sign in the Transfer room</small>
        </div>
      </div>

      {activeTrips.length > 0 && (
        <section className="panel active-trips-panel">
          <div className="panel-head">
            <div>
              <h2>Trips in progress</h2>
              <p className="panel-sub">Reports arrive automatically when you complete each matchday.</p>
            </div>
            <span className="tag"><Plane size={13} /> {activeTrips.length} travelling</span>
          </div>
          <div className="trip-grid">
            {activeTrips.map(({ scout, assignment }) => {
              if (!assignment) return null;
              const region = SCOUT_REGIONS.find((r) => r.id === assignment.regionId);
              const remaining = Math.max(0, assignment.duration - assignment.progress);
              const pctDone = Math.round((assignment.progress / Math.max(1, assignment.duration)) * 100);
              const eta = region ? addDaysIso(career.seasonStart, (career.round + remaining) * 7) : currentDateIso(career);
              return (
                <div className="trip-card" key={scout.id}>
                  <div className="trip-top">
                    <Avatar name={scout.name} size={38} />
                    <div>
                      <strong>{scout.name}</strong>
                      <span>{region?.name ?? 'Unknown region'}</span>
                    </div>
                    <span className="tag tag-cleared">Away</span>
                  </div>
                  <div className="meter-label">
                    <span>Progress</span>
                    <strong>{assignment.progress} of {assignment.duration} matchdays</strong>
                  </div>
                  <div className="meter meter-yellow"><span style={{ width: `${pctDone}%` }} /></div>
                  <div className="trip-bottom">
                    <span>Report due around {formatDateLong(eta)}</span>
                    <button className="link-btn" onClick={() => { onRecall(scout.id); notify(`${scout.name} recalled from the trip.`, 'info'); }}>
                      Recall scout
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="scouting-layout">
        <section className="panel scouts-panel">
          <div className="panel-head">
            <div>
              <h2>Your scouting team</h2>
              <p className="panel-sub">Pick a region and send an idle scout. Costs are paid immediately from the club balance.</p>
            </div>
            <Telescope size={19} />
          </div>
          <div className="scout-grid">
            {career.scouts.map((scout, index) => {
              const assignment = career.assignments[scout.id];
              const region = assignment ? SCOUT_REGIONS.find((r) => r.id === assignment.regionId) : null;
              const regionId = defaultChoice(scout.id, index);
              const choice = SCOUT_REGIONS.find((r) => r.id === regionId) ?? SCOUT_REGIONS[0];
              const duration = getScoutDuration(career, choice.duration);
              const busy = hasActiveAssignment(career, scout.id);
              return (
                <article className={`scout-card ${busy ? 'busy' : ''}`} key={scout.id}>
                  <div className="scout-head">
                    <span className="scout-avatar">{initials(scout.name)}</span>
                    <div>
                      <h3>{scout.name}</h3>
                      <p>{scout.specialty}</p>
                    </div>
                    <div className="scout-rating">
                      <Stars value={scout.rating} />
                      <small>{scout.rating}.0 rating</small>
                    </div>
                  </div>
                  {busy && assignment && region ? (
                    <div className="scout-busy">
                      <span className="tag tag-scouted"><MapPin size={13} /> Scouting {region.name}</span>
                      <p>Report due in {Math.max(0, assignment.duration - assignment.progress)} matchdays. You will get a message in your inbox with three new prospects.</p>
                    </div>
                  ) : (
                    <>
                      <label className="setup-label" htmlFor={`region-${scout.id}`}>Send to region</label>
                      <select
                        id={`region-${scout.id}`}
                        className="select-input"
                        value={regionId}
                        onChange={(e) => setChoices((prev) => ({ ...prev, [scout.id]: e.target.value }))}
                      >
                        {SCOUT_REGIONS.map((r) => (
                          <option value={r.id} key={r.id}>
                            {r.name} · {moneyShort(r.cost)} · {getScoutDuration(career, r.duration)} matchdays
                          </option>
                        ))}
                      </select>
                      <div className="scout-choice-summary">
                        <span>{choice.description}</span>
                        <div>
                          <span><b>{moneyShort(choice.cost)}</b> cost</span>
                          <span><b>{duration}</b> {duration === 1 ? 'matchday' : 'matchdays'}</span>
                        </div>
                      </div>
                      <button
                        className="btn btn-primary btn-block"
                        onClick={() => send(scout.id)}
                        disabled={career.seasonComplete}
                      >
                        <Plane size={16} /> Send {scout.name.split(' ')[0]} to {choice.name}
                      </button>
                      {career.seasonComplete && (
                        <p className="field-hint">Scouting trips pause between seasons. Start the new campaign to send scouts again.</p>
                      )}
                    </>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        <div className="scouting-side">
          <section className="panel regions-panel">
            <div className="panel-head">
              <div>
                <h2>Scouting regions</h2>
                <p className="panel-sub">Five regions, each with a different pool of talent and nationality.</p>
              </div>
              <Compass size={19} />
            </div>
            <div className="region-list">
              {SCOUT_REGIONS.map((region) => {
                const active = activeTrips.some((t) => t.assignment?.regionId === region.id);
                return (
                  <div className={`region-row ${active ? 'active' : ''}`} key={region.id}>
                    <div className="region-main">
                      <strong>{region.name} {active && <span className="tag tag-scouted">Scouting</span>}</strong>
                      <p>{region.description}</p>
                      <div className="region-nations">
                        {region.nationalities.map((n) => <span key={n}>{n}</span>)}
                      </div>
                    </div>
                    <div className="region-cost">
                      <strong>{moneyShort(region.cost)}</strong>
                      <span>{getScoutDuration(career, region.duration)} matchdays</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel scout-report-panel">
            <div className="panel-head">
              <div>
                <h2>Latest reports</h2>
                <p className="panel-sub">Completed trips land in your inbox and in the free agent list.</p>
              </div>
              <UsersRound size={18} />
            </div>
            {lastReportMessages.length === 0 ? (
              <div className="empty-state compact">
                <Telescope size={24} />
                <h3>No scout reports yet</h3>
                <p>Send an idle scout to a region. When the trip ends, three prospects will join your shortlist as free agents.</p>
              </div>
            ) : (
              <div className="scout-report-list">
                {lastReportMessages.map((m) => (
                  <div className="scout-report-item" key={m.id}>
                    <strong>{m.title}</strong>
                    <span>{m.dateLabel}</span>
                  </div>
                ))}
                <p className="field-hint">
                  Open the Inbox for the full verdict on every player. Completed prospects appear in the free agent list in the Transfer room.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
