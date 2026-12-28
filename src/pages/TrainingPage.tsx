import { useState } from 'react';
import { CalendarDays, Dumbbell, Gauge, Sparkles, TrendingUp } from 'lucide-react';
import {
  TRAINING_FOCUSES,
  TRAINING_INTENSITIES,
} from '../game/data';
import { trainingPreview, userPlayers } from '../game/career';
import { clamp, pct } from '../game/format';
import { ATTR_LABELS, playerOverall } from '../game/player';
import type { AttrKey, Career, TrainingDay, TrainingFocus, TrainingIntensity } from '../game/types';
import { Avatar, OverallBadge, PosBadge } from '../components/PlayerVisuals';

interface TrainingPageProps {
  career: Career;
  onUpdateDay: (index: number, patch: Partial<Pick<TrainingDay, 'focus' | 'intensity'>>) => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const INTENSITY_CLASS: Record<TrainingIntensity, string> = {
  Rest: 'rest',
  Light: 'light',
  Normal: 'normal',
  Intense: 'intense',
};

const PREVIEW_INTENSITY_CLASS: Record<string, string> = {
  Light: 'light',
  Balanced: 'normal',
  High: 'intense',
  'Very high': 'intense',
};

export function TrainingPage({ career, onUpdateDay, notify }: TrainingPageProps) {
  const [selectedDay, setSelectedDay] = useState(0);
  const days = career.training.days;
  const day = days[Math.min(selectedDay, days.length - 1)];
  const preview = trainingPreview(career);
  const focusInfo = TRAINING_FOCUSES.find((f) => f.id === day.focus) ?? TRAINING_FOCUSES[0];
  const familiarityAfter = clamp(Math.round(career.training.tacticalFamiliarity + preview.famDelta), 35, 100);
  const youngPlayers = userPlayers(career)
    .filter((p) => p.age <= 23)
    .sort((a, b) => b.potential - playerOverall(b) - (a.potential - playerOverall(a)))
    .slice(0, 5);
  const lastReport = career.training.lastReport;
  const groupedGains = new Map<string, { name: string; attrs: Map<AttrKey, number> }>();
  if (lastReport) {
    for (const gain of lastReport.improved) {
      const entry = groupedGains.get(gain.playerId) ?? { name: gain.name, attrs: new Map<AttrKey, number>() };
      entry.attrs.set(gain.attr, (entry.attrs.get(gain.attr) ?? 0) + gain.amount);
      groupedGains.set(gain.playerId, entry);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">Training ground</p>
          <h1>Plan the week</h1>
          <p className="page-sub">Shape the schedule. Training runs after your next matchday and feeds directly into player growth.</p>
        </div>
      </div>

      <div className="training-layout">
        <section className="panel training-week-panel">
          <div className="panel-head">
            <div>
              <h2>Weekly schedule</h2>
              <p className="panel-sub">Week {career.round + 1} · Select a day to edit its session</p>
            </div>
            <span className={`intensity-chip intensity-${PREVIEW_INTENSITY_CLASS[preview.intensityLabel] ?? 'normal'}`}>
              <Gauge size={14} /> {preview.intensityLabel} intensity
            </span>
          </div>

          <div className="week-grid" role="tablist" aria-label="Training days">
            {days.map((d, index) => {
              const isSelected = index === selectedDay;
              return (
                <button
                  key={d.day}
                  role="tab"
                  aria-selected={isSelected}
                  className={`training-day-card ${isSelected ? 'selected' : ''} day-${INTENSITY_CLASS[d.intensity]}`}
                  onClick={() => setSelectedDay(index)}
                >
                  <span className="training-day-name">{d.day}</span>
                  <span className="training-day-focus">{d.intensity === 'Rest' ? 'Recovery' : d.focus}</span>
                  <span className={`intensity-pill intensity-${INTENSITY_CLASS[d.intensity]}`}>{d.intensity}</span>
                  {d.day === 'Sat' && <span className="matchday-flag">Matchday</span>}
                </button>
              );
            })}
          </div>

          <div className="day-editor">
            <div className="day-editor-head">
              <div>
                <span className="panel-kicker">Editing {day.day}</span>
                <h3>{day.intensity === 'Rest' ? 'Rest & recovery day' : `${day.focus} session`}</h3>
                <p className="panel-sub">{day.intensity === 'Rest' ? 'Rest days restore legs and lift morale. No attribute work happens.' : focusInfo.description}</p>
              </div>
              <span className={`intensity-chip intensity-${INTENSITY_CLASS[day.intensity]}`}>{day.intensity}</span>
            </div>

            <div className="instruction-block">
              <span className="setup-label">Intensity</span>
              <div className="segmented four" role="group" aria-label="Session intensity">
                {TRAINING_INTENSITIES.map((intensity) => (
                  <button
                    key={intensity}
                    className={day.intensity === intensity ? 'active' : ''}
                    onClick={() => {
                      onUpdateDay(selectedDay, { intensity });
                      notify(`${day.day} set to ${intensity === 'Rest' ? 'Rest' : intensity}.`, 'info');
                    }}
                    aria-pressed={day.intensity === intensity}
                  >
                    {intensity}
                  </button>
                ))}
              </div>
              <p className="field-hint">
                Normal keeps the squad fresh. Intense lifts development slightly but adds a small morale cost unless you also book a Recovery day. Light is useful on the eve of a match.
              </p>
            </div>

            <div className="instruction-block">
              <span className="setup-label">Focus</span>
              <div className="focus-option-grid" role="group" aria-label="Session focus">
                {TRAINING_FOCUSES.map((f) => (
                  <button
                    key={f.id}
                    className={`focus-option ${day.focus === f.id ? 'active' : ''}`}
                    onClick={() => {
                      onUpdateDay(selectedDay, { focus: f.id as TrainingFocus });
                      if (day.intensity === 'Rest') onUpdateDay(selectedDay, { focus: f.id as TrainingFocus, intensity: 'Normal' });
                      notify(`${day.day} focus set to ${f.label}.`, 'info');
                    }}
                    aria-pressed={day.focus === f.id}
                  >
                    <strong>{f.label}</strong>
                    <small>{f.attrs.length === 0 ? 'Morale & freshness' : f.attrs.map((a) => ATTR_LABELS[a]).join(' + ')}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <div className="training-side">
          <section className="panel training-summary-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Week projection</span>
                <h2>What this plan builds</h2>
              </div>
              <Sparkles size={19} />
            </div>
            <div className="summary-metric">
              <span>Intensity index</span>
              <strong>{preview.intensityLabel}</strong>
              <small>Average intensity {pct(preview.avg * 100)} of a normal week</small>
            </div>
            <div className="summary-block">
              <div className="meter-label">
                <span>Tactical familiarity</span>
                <strong>
                  {career.training.tacticalFamiliarity}% → {familiarityAfter}%
                </strong>
              </div>
              <div className="meter meter-yellow"><span style={{ width: `${familiarityAfter}%` }} /></div>
              <p className="field-hint">
                {preview.tacticalDays > 0
                  ? `${preview.tacticalDays} tactical ${preview.tacticalDays === 1 ? 'session' : 'sessions'} booked.`
                  : 'No Tactical session booked. Add one before matchday to avoid a dip.'}
              </p>
            </div>
            <div className="summary-block">
              <span className="setup-label">Session mix</span>
              <div className="focus-chips">
                {Array.from(preview.focuses.entries()).map(([focus, count]) => (
                  <span className="focus-chip" key={focus}>{focus} <b>{count}</b></span>
                ))}
                {preview.focuses.size === 0 && <span className="muted">No active sessions</span>}
              </div>
            </div>
            <div className="summary-note">
              <Dumbbell size={16} />
              <p>
                Training ground level <strong>{career.facilities.training}</strong> applies a <strong>×{(0.8 + career.facilities.training * 0.1).toFixed(1)}</strong>{' '}
                multiplier to attribute development. Young players below their potential gain fastest.
              </p>
            </div>
          </section>

          <section className="panel training-report-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Development watch</span>
                <h2>Players with room to grow</h2>
              </div>
              <TrendingUp size={18} />
            </div>
            {youngPlayers.length === 0 ? (
              <div className="empty-state compact">
                <CalendarDays size={24} />
                <h3>No young players aged 23 or under</h3>
                <p>Scout or sign young talent to build for the future.</p>
              </div>
            ) : (
              <div className="development-list">
                {youngPlayers.map((p) => {
                  const ovr = playerOverall(p);
                  const gap = Math.max(0, p.potential - ovr);
                  return (
                    <div className="development-row" key={p.id}>
                      <Avatar name={p.name} size={32} />
                      <div className="development-name">
                        <strong>{p.name}</strong>
                        <span>{p.age} yrs · {p.position}</span>
                      </div>
                      <PosBadge pos={p.position} />
                      <div className="development-bar">
                        <div className="meter meter-yellow"><span style={{ width: `${Math.min(100, (ovr / Math.max(1, p.potential)) * 100)}%` }} /></div>
                        <small>{ovr} → {p.potential} · +{gap}</small>
                      </div>
                      <OverallBadge value={ovr} size="sm" />
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel training-report-panel">
            <div className="panel-head">
              <div>
                <span className="panel-kicker">Last completed week</span>
                <h2>Training report</h2>
              </div>
            </div>
            {!lastReport ? (
              <div className="empty-state compact">
                <Dumbbell size={24} />
                <h3>No completed week yet</h3>
                <p>Play your next matchday and the report will appear here with every attribute gain.</p>
              </div>
            ) : (
              <>
                <p className="report-intro">
                  Week {lastReport.week} complete. {groupedGains.size > 0 ? `${groupedGains.size} ${groupedGains.size === 1 ? 'player improved' : 'players improved'}.` : 'No attribute gains this week.'}
                </p>
                {lastReport.notes.map((note) => (
                  <p className="report-note" key={note}>• {note}</p>
                ))}
                {groupedGains.size > 0 && (
                  <div className="gain-list">
                    {Array.from(groupedGains.entries()).map(([id, entry]) => (
                      <div className="gain-row" key={id}>
                        <strong>{entry.name}</strong>
                        <span>
                          {Array.from(entry.attrs.entries()).map(([attr, amount]) => (
                            <span className="gain-chip" key={attr}>{ATTR_LABELS[attr]} +{amount}</span>
                          ))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
