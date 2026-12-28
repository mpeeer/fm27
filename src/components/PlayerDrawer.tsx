import { useEffect, useState } from 'react';
import { ArrowUpRight, BadgeCheck, HandCoins, HeartHandshake, Star, UserRoundCheck, X } from 'lucide-react';
import { CLUB_MAP, groupForPosition } from '../game/data';
import { moneyShort, roundTo, wageText } from '../game/format';
import { ATTR_KEYS, marketValue, playerOverall } from '../game/player';
import { getSaleOffer, wageRoom } from '../game/career';
import type { Career, EngineResult, Player } from '../game/types';
import { AttributeBars, Avatar, FormPill, MoraleMeter, OverallBadge, PosBadge, RadarChart } from './PlayerVisuals';

interface PlayerDrawerProps {
  career: Career;
  playerId: string;
  onClose: () => void;
  onRenew: (id: string) => EngineResult;
  onSell: (id: string) => EngineResult;
  onCaptain: (id: string) => void;
  onShortlist: (id: string) => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

function topAttr(player: Player) {
  const keys = ATTR_KEYS.slice().sort((a, b) => player.attrs[b] - player.attrs[a]);
  const preferred = groupForPosition(player.position) === 'GK' ? 'defending' : keys[0];
  return preferred;
}

export function PlayerDrawer({
  career,
  playerId,
  onClose,
  onRenew,
  onSell,
  onCaptain,
  onShortlist,
  notify,
}: PlayerDrawerProps) {
  const player = career.players[playerId];
  const [confirmSell, setConfirmSell] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setConfirmSell(false);
    setError('');
  }, [playerId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!player) return null;
  const club = CLUB_MAP[career.clubId];
  const ovr = playerOverall(player);
  const shortlisted = career.shortlist.includes(playerId);
  const isCaptain = career.captainId === playerId;
  const saleOffer = getSaleOffer(player);
  const wageIncrease = Math.max(500, roundTo(player.wage * 0.12, 500));
  const room = wageRoom(career);
  const canRenew = player.contractYears <= 2;

  const handleRenew = () => {
    const result = onRenew(playerId);
    if (result.ok) {
      setError('');
      notify(`${player.name} signs a new three-year deal.`, 'success');
    } else {
      setError(result.message);
    }
  };

  const handleSell = () => {
    const result = onSell(playerId);
    if (result.ok) {
      setError('');
      notify(`${player.name} has been sold.`, 'success');
      onClose();
    } else {
      setError(result.message);
    }
  };

  return (
    <div className="drawer-backdrop" onMouseDown={onClose}>
      <aside className="drawer player-drawer" aria-label={`${player.name} profile`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="drawer-head player-drawer-top">
          <p className="eyebrow">{club.name} · Squad profile</p>
          <button className="icon-btn" onClick={onClose} aria-label="Close player profile">
            <X size={19} />
          </button>
        </div>

        <div className="player-hero">
          <Avatar name={player.name} size={62} />
          <div className="player-hero-text">
            <div className="player-hero-badges">
              <PosBadge pos={player.position} />
              <span className="muted">No. {player.number}</span>
              {isCaptain && (
                <span className="tag tag-captain">
                  <BadgeCheck size={12} /> Captain
                </span>
              )}
              {player.isAcademy && <span className="tag tag-academy">Academy</span>}
            </div>
            <h2>{player.name}</h2>
            <p className="muted">
              {player.age} years · {player.nationality} · {player.foot}-footed
            </p>
          </div>
          <div className="player-hero-ovr">
            <OverallBadge value={ovr} size="lg" />
            <span>Overall</span>
          </div>
        </div>

        <div className="drawer-scroll">
          <div className="mini-stat-grid">
            <div>
              <span>Potential</span>
              <strong>{player.potential}</strong>
            </div>
            <div>
              <span>Market value</span>
              <strong>{moneyShort(marketValue(player))}</strong>
            </div>
            <div>
              <span>Wage</span>
              <strong>{wageText(player.wage)}</strong>
            </div>
            <div>
              <span>Contract</span>
              <strong>{player.contractYears} {player.contractYears === 1 ? 'year' : 'years'}</strong>
            </div>
            <div>
              <span>Form</span>
              <strong><FormPill form={player.form} /></strong>
            </div>
            <div>
              <span>Morale</span>
              <strong><MoraleMeter morale={player.morale} /></strong>
            </div>
          </div>

          <section className="drawer-section">
            <div className="drawer-section-head">
              <h3>Attribute profile</h3>
              <span className="muted">
                {player.trait ? player.trait : 'No signature trait'}
              </span>
            </div>
            <div className="radar-attr-grid">
              <RadarChart player={player} size={214} highlight={topAttr(player)} />
              <AttributeBars player={player} />
            </div>
          </section>

          <section className="drawer-section">
            <div className="dev-note">
              {ovr >= player.potential ? (
                <>
                  <strong>At peak ability.</strong> {player.name.split(' ')[0]} has reached the ceiling in our development model. Keep the right training focus to protect form and morale.
                </>
              ) : (
                <>
                  <strong>{player.potential - ovr} {player.potential - ovr === 1 ? 'point' : 'points'} of growth left.</strong>{' '}
                  {player.age <= 23
                    ? 'Minutes and the right training focus can close the gap.'
                    : 'Older players develop more slowly. Keep the weekly focus varied.'}
                </>
              )}
              {player.scoutNote && <p className="scout-note">“{player.scoutNote}”</p>}
            </div>
          </section>

          <section className="drawer-section">
            <h3>Contract & squad actions</h3>
            <div className="action-stack">
              {isCaptain ? (
                <div className="action-static">
                  <UserRoundCheck size={17} /> Club captain
                </div>
              ) : (
                <button
                  className="btn btn-secondary btn-block"
                  onClick={() => {
                    onCaptain(playerId);
                    notify(`${player.name} is the new club captain.`, 'success');
                  }}
                >
                  <UserRoundCheck size={17} /> Make club captain
                </button>
              )}
              <button className="btn btn-secondary btn-block" onClick={() => onShortlist(playerId)}>
                <Star size={17} fill={shortlisted ? 'currentColor' : 'none'} />
                {shortlisted ? 'Remove from shortlist' : 'Add to shortlist'}
              </button>
              <button className="btn btn-secondary btn-block" onClick={handleRenew} disabled={!canRenew}>
                <HeartHandshake size={17} />
                {canRenew ? `Renew: +3 years, +${moneyShort(wageIncrease)}/wk` : `Contract runs ${player.contractYears} more years`}
              </button>
              {!canRenew && (
                <p className="field-hint">Renewals open when two years or fewer remain. Wage room: {moneyShort(room)}/wk.</p>
              )}
              {canRenew && (
                <p className="field-hint">
                  Current wage room: {moneyShort(room)}/wk. A renewal lifts the wage by 12%.
                </p>
              )}

              {!confirmSell ? (
                <button className="btn btn-outline-danger btn-block" onClick={() => setConfirmSell(true)}>
                  <HandCoins size={17} /> Listen to offers
                </button>
              ) : (
                <div className="offer-box">
                  <div>
                    <span className="offer-label">Best offer on the table</span>
                    <strong>{moneyShort(saleOffer)}</strong>
                    <p className="field-hint">A league rival will take {player.name.split(' ')[0]} for this fee. The money goes straight to your transfer budget.</p>
                  </div>
                  <div className="offer-actions">
                    <button className="btn btn-danger btn-sm" onClick={handleSell}>
                      <ArrowUpRight size={15} /> Accept {moneyShort(saleOffer)}
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setConfirmSell(false)}>
                      Keep player
                    </button>
                  </div>
                </div>
              )}
            </div>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
          </section>

          <p className="drawer-footnote">
            Player development follows the weekly plan on the Training ground. Ratings, wages and growth are game estimates, not official data.
          </p>
        </div>
      </aside>
    </div>
  );
}
