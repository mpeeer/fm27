import { useEffect, useState } from 'react';
import { ArrowRightLeft, Check, RotateCcw, Users } from 'lucide-react';
import {
  FORMATIONS,
  FORMATION_MAP,
  MENTALITIES,
  PASSING_STYLES,
} from '../game/data';
import { clamp, formatNumber } from '../game/format';
import { playerOverall, roleFit, fitLabel } from '../game/player';
import { tacticalFamiliarityLabel, userProfile } from '../game/match';
import { getClub, userPlayers } from '../game/career';
import type { Career, FormationId, Mentality, PassingStyle, Tactics } from '../game/types';
import { Avatar, OverallBadge, PosBadge } from '../components/PlayerVisuals';

interface TacticsPageProps {
  view: 'board' | 'selector';
  career: Career;
  onFormation: (formationId: FormationId) => void;
  onSwap: (slotA: string, slotB: string) => void;
  onAssign: (slotId: string, playerId: string) => void;
  onInstructions: (patch: Partial<Pick<Tactics, 'mentality' | 'pressing' | 'tempo' | 'width' | 'passing'>>) => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

function contrastInk(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#12211f' : '#ffffff';
}

function levelWord(value: number): string {
  if (value <= 35) return 'Low';
  if (value <= 47) return 'Measured';
  if (value <= 60) return 'Balanced';
  if (value <= 72) return 'High';
  return 'Very high';
}

export function TacticsPage({
  view,
  career,
  onFormation,
  onSwap,
  onAssign,
  onInstructions,
  notify,
}: TacticsPageProps) {
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);

  // Switching between the tactics board and the squad selector starts with a clean selection.
  useEffect(() => {
    setSelectedSlot(null);
  }, [view]);

  const formation = FORMATION_MAP[career.tactics.formationId] ?? FORMATIONS[0];
  const club = getClub(career);
  const squad = userPlayers(career);
  const profile = userProfile(career);
  const selectedSlotInfo = formation.slots.find((s) => s.id === selectedSlot) ?? null;
  const lineupIds = new Set(Object.values(career.tactics.lineup));
  const bench = squad.filter((p) => !lineupIds.has(p.id)).sort((a, b) => playerOverall(b) - playerOverall(a));

  const slotCandidates = selectedSlotInfo
    ? squad
        .slice()
        .sort((a, b) => {
          const scoreA = playerOverall(a) * roleFit(a, selectedSlotInfo.position) + (a.form - 6.2) * 0.4;
          const scoreB = playerOverall(b) * roleFit(b, selectedSlotInfo.position) + (b.form - 6.2) * 0.4;
          return scoreB - scoreA;
        })
    : [];

  const handleSlotClick = (slotId: string) => {
    if (!selectedSlot) {
      setSelectedSlot(slotId);
      return;
    }
    if (selectedSlot === slotId) {
      setSelectedSlot(null);
      return;
    }
    onSwap(selectedSlot, slotId);
    setSelectedSlot(null);
  };

  const handleAssign = (playerId: string) => {
    if (!selectedSlot || !selectedSlotInfo) return;
    if (career.tactics.lineup[selectedSlot] === playerId) {
      setSelectedSlot(null);
      return;
    }
    onAssign(selectedSlot, playerId);
    setSelectedSlot(null);
    notify(`${career.players[playerId]?.name ?? 'Player'} added to the XI.`, 'success');
  };

  const resetInstructions = () => {
    onInstructions({ mentality: 'Balanced', pressing: 55, tempo: 55, width: 50, passing: 'Mixed' });
    notify('Team instructions reset to balanced.', 'info');
  };

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{view === 'selector' ? 'Tactics · Squad selector' : 'Tactics · Tactics board'}</p>
          <h1>{view === 'selector' ? 'Squad selector' : 'Shape & style'}</h1>
          <p className="page-sub">
            {view === 'selector'
              ? 'Promote bench players, swap XI roles and see who fits each position best.'
              : 'Pick your XI, set the instructions and watch the projected strength update instantly.'}
          </p>
        </div>
      </div>

      <div className="tactics-grid">
        <section className="panel tactics-pitch-panel">
          <div className="formation-tabs" role="tablist" aria-label="Formation">
            {FORMATIONS.map((f) => (
              <button
                key={f.id}
                role="tab"
                aria-selected={formation.id === f.id}
                className={formation.id === f.id ? 'active' : ''}
                onClick={() => { onFormation(f.id); setSelectedSlot(null); }}
              >
                {f.name}
              </button>
            ))}
          </div>
          <p className="formation-summary">{formation.summary}</p>

          <div className="pitch-shell">
            <div className="pitch">
              <svg className="pitch-lines" viewBox="0 0 400 560" preserveAspectRatio="none" aria-hidden="true">
                <rect x="18" y="18" width="364" height="524" />
                <line x1="18" y1="280" x2="382" y2="280" />
                <circle cx="200" cy="280" r="52" />
                <circle cx="200" cy="280" r="3.5" className="pitch-fill" />
                <rect x="112" y="18" width="176" height="92" />
                <rect x="154" y="18" width="92" height="38" />
                <path d="M156 110 A50 50 0 0 0 244 110" />
                <circle cx="200" cy="82" r="3" className="pitch-fill" />
                <rect x="112" y="450" width="176" height="92" />
                <rect x="154" y="504" width="92" height="38" />
                <path d="M156 450 A50 50 0 0 1 244 450" />
                <circle cx="200" cy="478" r="3" className="pitch-fill" />
                <rect x="170" y="5" width="60" height="13" className="pitch-goal" />
                <rect x="170" y="542" width="60" height="13" className="pitch-goal" />
              </svg>

              {formation.slots.map((slot) => {
                const player = career.players[career.tactics.lineup[slot.id]];
                const fit = player ? roleFit(player, slot.position) : 0;
                const selected = selectedSlot === slot.id;
                const inSelectedGroup = selectedSlot && lineupIds.has(player?.id ?? '');
                return (
                  <button
                    key={slot.id}
                    className={`pitch-token ${selected ? 'selected' : ''} ${!player || fit < 0.8 ? 'misfit' : ''} ${inSelectedGroup && !selected ? 'team-mate' : ''}`}
                    style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                    onClick={() => handleSlotClick(slot.id)}
                    aria-label={player ? `${slot.position}: ${player.name}. Click to replace or swap.` : `Empty ${slot.position} slot`}
                    aria-pressed={selected}
                  >
                    <span className="token-pos">{slot.position}</span>
                    <span
                      className="token-shirt"
                      style={{
                        backgroundColor: club.colors.primary,
                        color: contrastInk(club.colors.primary),
                        borderColor: club.colors.secondary,
                      }}
                    >
                      {player ? player.number : '–'}
                    </span>
                    <span className="token-name">{player ? player.name.split(' ').slice(-1)[0] : 'Empty'}</span>
                    {player && <span className="token-ovr">{playerOverall(player)}</span>}
                    {!player && <span className="token-ovr">+</span>}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="pitch-legend">
            <span><i className="legend-dot legend-selected" /> Selected</span>
            <span><i className="legend-dot legend-swap" /> Swap candidate</span>
            <span><i className="legend-dot legend-misfit" /> Out of position</span>
          </div>
          <p className="pitch-hint">
            {view === 'selector'
              ? 'Tap a player on the pitch, then pick a replacement from the role list. Tap two players on the pitch to swap them.'
              : 'Tap a player on the pitch to open the role list for that slot, then pick a replacement. Tap two players to swap them.'}
          </p>
        </section>

        <div className={`tactics-controls ${selectedSlotInfo ? 'selecting' : ''}`}>
          <section className="panel strength-panel">
            <div className="strength-top">
              <div>
                <span className="panel-kicker">Projected strength</span>
                <div className="strength-overall">
                  <strong>{Math.round(profile.overall)}</strong>
                  <span>Overall</span>
                </div>
              </div>
              <div className="strength-bars">
                <StrengthBar label="Attack" value={profile.att} />
                <StrengthBar label="Midfield" value={profile.mid} />
                <StrengthBar label="Defence" value={profile.def} />
              </div>
            </div>
            <div className="familiarity-row">
              <div className="meter-label">
                <span>Tactical familiarity</span>
                <strong>{career.training.tacticalFamiliarity}% · {tacticalFamiliarityLabel(career.training.tacticalFamiliarity)}</strong>
              </div>
              <div className="meter meter-yellow"><span style={{ width: `${career.training.tacticalFamiliarity}%` }} /></div>
            </div>
          </section>

          {view === 'board' && !selectedSlotInfo && (
          <section className="panel instructions-panel">
            <div className="panel-head">
              <div>
                <h2>Team instructions</h2>
                <p className="panel-sub">These settings feed directly into matchday strength.</p>
              </div>
              <button className="link-btn" onClick={resetInstructions}>
                <RotateCcw size={13} /> Reset
              </button>
            </div>

            <div className="instruction-block">
              <span className="setup-label">Mentality</span>
              <div className="segmented three" role="group" aria-label="Mentality">
                {MENTALITIES.map((m) => (
                  <button
                    key={m}
                    className={career.tactics.mentality === m ? 'active' : ''}
                    onClick={() => onInstructions({ mentality: m as Mentality })}
                    aria-pressed={career.tactics.mentality === m}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="slider-grid">
              <SliderRow
                label="Pressing"
                value={career.tactics.pressing}
                onChange={(v) => onInstructions({ pressing: v })}
                hint="More press wins the ball higher, with a small risk at the back."
              />
              <SliderRow
                label="Tempo"
                value={career.tactics.tempo}
                onChange={(v) => onInstructions({ tempo: v })}
                hint="Higher tempo creates more chances and gives the ball away more often."
              />
              <SliderRow
                label="Width"
                value={career.tactics.width}
                onChange={(v) => onInstructions({ width: v })}
                hint="Wide play stretches the opposition and opens space for your midfield."
              />
            </div>

            <div className="instruction-block">
              <span className="setup-label">Passing style</span>
              <div className="segmented three" role="group" aria-label="Passing style">
                {PASSING_STYLES.map((p) => (
                  <button
                    key={p}
                    className={career.tactics.passing === p ? 'active' : ''}
                    onClick={() => onInstructions({ passing: p as PassingStyle })}
                    aria-pressed={career.tactics.passing === p}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </section>
          )}

          {(view === 'selector' || Boolean(selectedSlotInfo)) && (
          <section className="panel selector-panel">
            <div className="panel-head">
              <div>
                <h2>{selectedSlotInfo ? `Choose at ${selectedSlotInfo.position}` : 'Squad selector'}</h2>
                <p className="panel-sub">
                  {selectedSlotInfo
                    ? 'Sorted by fit and rating for this role. Tap a player to put them in the XI.'
                    : 'Pick a pitch player to change it, or promote someone from the bench.'}
                </p>
              </div>
              {selectedSlotInfo && (
                <button className="link-btn" onClick={() => setSelectedSlot(null)}>Cancel</button>
              )}
            </div>

            {selectedSlotInfo ? (
              <div className="candidate-list">
                {slotCandidates.map((p) => {
                  const fit = roleFit(p, selectedSlotInfo.position);
                  const isCurrent = career.tactics.lineup[selectedSlotInfo.id] === p.id;
                  const otherSlot = formation.slots.find((s) => s.id !== selectedSlotInfo.id && career.tactics.lineup[s.id] === p.id);
                  return (
                    <button
                      key={p.id}
                      className={`candidate-row ${isCurrent ? 'current' : ''}`}
                      onClick={() => handleAssign(p.id)}
                    >
                      <Avatar name={p.name} size={32} />
                      <span className="candidate-name">
                        <strong>{p.name}</strong>
                        <small>{p.age} yrs · {formatNumber(p.attrs.passing)} passing</small>
                      </span>
                      <PosBadge pos={p.position} />
                      <span className={`fit-chip fit-${fit >= 0.99 ? 'natural' : fit >= 0.9 ? 'good' : fit >= 0.8 ? 'adapted' : 'poor'}`}>
                        {fitLabel(fit)}
                      </span>
                      <OverallBadge value={playerOverall(p)} size="sm" />
                      <span className="candidate-current">
                        {isCurrent ? <Check size={16} /> : otherSlot ? <ArrowRightLeft size={15} /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                <div className="selector-callout">
                  <Users size={18} />
                  <div>
                    <strong>{bench.length} players on the bench</strong>
                    <p>Tap any pitch player to open the role list. Green names in the XI are team-mates you can swap with.</p>
                  </div>
                </div>
                <div className="bench-list">
                  {bench.map((p) => (
                    <div className="bench-row" key={p.id}>
                      <Avatar name={p.name} size={28} />
                      <span className="bench-name">{p.name}</span>
                      <PosBadge pos={p.position} />
                      <OverallBadge value={playerOverall(p)} size="sm" />
                    </div>
                  ))}
                  {bench.length === 0 && <p className="muted">Every registered player is in the XI.</p>}
                </div>
              </>
            )}
          </section>
          )}
        </div>
      </div>
    </>
  );
}

function StrengthBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="strength-bar-row">
      <span>{label}</span>
      <div className="meter"><span style={{ width: `${Math.min(100, value)}%` }} /></div>
      <strong>{Math.round(value)}</strong>
    </div>
  );
}

function SliderRow({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  hint: string;
}) {
  return (
    <div className="slider-row">
      <div className="slider-head">
        <span className="setup-label">{label}</span>
        <span className="slider-value">{levelWord(value)} <b>{value}</b></span>
      </div>
      <input
        type="range"
        min={20}
        max={80}
        step={5}
        value={value}
        onChange={(e) => onChange(clamp(Number(e.target.value), 20, 80))}
        aria-label={`${label}: ${levelWord(value)}`}
        style={{ '--fill': `${((value - 20) / 60) * 100}%` } as React.CSSProperties}
      />
      <p className="field-hint">{hint}</p>
    </div>
  );
}
