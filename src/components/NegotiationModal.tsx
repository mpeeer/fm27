import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, PhoneOff, RefreshCw, Send, X } from 'lucide-react';
import { evaluateNegotiationOffer, getAskingPrice, wageRoom } from '../game/career';
import { moneyShort, roundTo } from '../game/format';
import { playerOverall, wageDemand } from '../game/player';
import type { Career, NegotiationOffer, NegotiationState, Player } from '../game/types';
import { Crest } from './Crest';
import { PlayerFace } from './PlayerFace';
import { CLUB_MAP } from '../game/data';

interface NegotiationModalProps {
  career: Career;
  player: Player;
  source: 'market' | 'freeAgent';
  negotiation: NegotiationState;
  onBegin: (playerId: string) => void;
  onSubmit: (playerId: string, offer: NegotiationOffer, source: 'market' | 'freeAgent') => void;
  onClose: () => void;
}

const INSTALLMENT_LABELS = ['One payment', 'Over 2 years', 'Over 3 years', 'Over 4 years'];

function tensionTier(t: number): string {
  if (t >= 85) return 'danger';
  if (t >= 60) return 'warn';
  return 'ok';
}

function tensionLabel(t: number): string {
  if (t >= 85) return 'High Tension';
  if (t >= 60) return 'Low Tension';
  if (t >= 40) return 'Mid Tension';
  return 'Low Tension';
}

export function NegotiationModal({
  career,
  player,
  source,
  negotiation,
  onBegin,
  onSubmit,
  onClose,
}: NegotiationModalProps) {
  const isMarket = source === 'market';
  const asking = isMarket ? getAskingPrice(player) : 0;
  const demand = wageDemand(player);
  const club = isMarket && player.teamId ? CLUB_MAP[player.teamId.split('__')[0]] : null;
  const collapsed = negotiation.status === 'collapsed';
  const [offer, setOffer] = useState<NegotiationOffer>({
    fee: negotiation.fee,
    bonus: negotiation.bonus,
    installments: negotiation.installments,
    wage: negotiation.wage,
    years: negotiation.years,
  });
  const [considering, setConsidering] = useState(false);
  const timerRef = useRef(0);

  const minFee = isMarket ? Math.max(50000, Math.floor((asking * 0.5) / 50000) * 50000) : 0;
  const maxFee = isMarket ? Math.max(minFee + 50000, Math.ceil((asking * 1.35) / 50000) * 50000) : 0;
  const feeStep = isMarket && asking >= 2_000_000 ? 100000 : 50000;
  const maxBonus = isMarket
    ? Math.max(50000, roundTo(asking * 0.25, 50000))
    : Math.max(10000, roundTo(demand * 20, 5000));
  const bonusStep = isMarket ? 50000 : 5000;
  const minWage = Math.max(500, Math.floor((demand * 0.7) / 500) * 500);
  const maxWage = Math.max(minWage + 500, Math.ceil((demand * 1.25) / 500) * 500);
  const wageStep = demand >= 100000 ? 5000 : 500;
  const wageRoomNow = wageRoom(career);

  // Reset the form when the talk is reopened or the player changes.
  useEffect(() => {
    setOffer({
      fee: negotiation.fee,
      bonus: negotiation.bonus,
      installments: negotiation.installments,
      wage: negotiation.wage,
      years: negotiation.years,
    });
    setConsidering(false);
  }, [player.id, negotiation.status, negotiation.updatedRound]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timerRef.current);
    };
  }, [onClose]);

  // One evaluator drives the deal sheet, the hints and the engine, so they can never disagree.
  const evaluation = evaluateNegotiationOffer(career, player, offer, source);
  const feeValue = evaluation.feeValue;
  const looksAccepted = evaluation.accepted;
  const overBudget = evaluation.overBudget;
  const overWage = evaluation.overWage;
  const tier = tensionTier(negotiation.tension);
  const agentFee = roundTo(offer.fee * 0.06 + offer.bonus * 0.1, 1000);
  const paidNow = isMarket ? offer.fee + offer.bonus : offer.bonus;

  const patch = (next: Partial<NegotiationOffer>) => setOffer((prev) => ({ ...prev, ...next }));

  const submit = () => {
    if (collapsed || considering || overBudget || overWage) return;
    setConsidering(true);
    timerRef.current = window.setTimeout(() => {
      onSubmit(player.id, offer, source);
      setConsidering(false);
    }, 650);
  };

  // Render into the document body so the fixed backdrop stays tied to the viewport even when a page
  // wrapper keeps a transform from its enter animation.
  return createPortal(
    <div
      className="neg-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="neg-panel fc-ng" role="dialog" aria-modal="true" aria-labelledby="neg-title">
        <header className="fc-ng-head">
          <div>
            <span className="fc-ng-kicker">Transfer talks · Round {negotiation.round + 1}</span>
            <h2 id="neg-title">Player Negotiation</h2>
          </div>
          <button type="button" className="neg-x" onClick={onClose} aria-label="Walk away and close talks">
            <X size={18} />
          </button>
        </header>

        <div className="fc-ng-grid">
          <div className="fc-ng-left">
            <div className="fc-ng-field is-active">
              <div className="fc-ng-field-row">
                <span>
                  <b>Wage</b>
                  <small>Amount paid per week to the player.</small>
                </span>
                <strong>{moneyShort(offer.wage)}/wk</strong>
              </div>
              <input
                type="range"
                min={minWage}
                max={maxWage}
                step={wageStep}
                value={Math.min(maxWage, Math.max(minWage, offer.wage))}
                onChange={(e) => patch({ wage: Number(e.target.value) })}
                disabled={collapsed || considering}
                aria-label="Weekly wage"
              />
              <small className="fc-ng-hint">
                Wage demand: {moneyShort(demand)}/wk · Your wage room: {moneyShort(wageRoomNow)}/wk
              </small>
            </div>

            <div className="fc-ng-field">
              <div className="fc-ng-field-row">
                <span>
                  <b>Contract Length</b>
                </span>
                <strong>{offer.years} years</strong>
              </div>
              <div className="seg-row neg-seg" role="group" aria-label="Contract length">
                {[1, 2, 3, 4, 5].map((y) => (
                  <button
                    key={y}
                    type="button"
                    className={`seg-btn${offer.years === y ? ' active' : ''}`}
                    disabled={collapsed || considering}
                    aria-pressed={offer.years === y}
                    onClick={() => patch({ years: y })}
                  >
                    {y}y
                  </button>
                ))}
              </div>
            </div>

            {isMarket && (
              <>
                <div className="fc-ng-field">
                  <div className="fc-ng-field-row">
                    <span>
                      <b>Transfer Fee</b>
                      <small>Fee paid to the selling club.</small>
                    </span>
                    <strong>{moneyShort(offer.fee)}</strong>
                  </div>
                  <input
                    type="range"
                    min={minFee}
                    max={maxFee}
                    step={feeStep}
                    value={Math.min(maxFee, Math.max(minFee, offer.fee))}
                    onChange={(e) => patch({ fee: Number(e.target.value) })}
                    disabled={collapsed || considering}
                    aria-label="Transfer fee"
                  />
                  <small className="fc-ng-hint">Club asking price: {moneyShort(asking)}</small>
                </div>
                <div className="fc-ng-field">
                  <div className="fc-ng-field-row">
                    <span>
                      <b>Payment Plan</b>
                      <small>Spreading the fee lowers what the selling club value it at.</small>
                    </span>
                    <strong>{INSTALLMENT_LABELS[offer.installments] ?? INSTALLMENT_LABELS[0]}</strong>
                  </div>
                  <div className="seg-row neg-seg" role="group" aria-label="Installments">
                    {INSTALLMENT_LABELS.map((label, i) => (
                      <button
                        key={label}
                        type="button"
                        className={`seg-btn${offer.installments === i ? ' active' : ''}`}
                        disabled={collapsed || considering}
                        aria-pressed={offer.installments === i}
                        onClick={() => patch({ installments: i })}
                      >
                        {label.replace('Over ', '').replace('One payment', 'Full')}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="fc-ng-field">
              <div className="fc-ng-field-row">
                <span>
                  <b>{isMarket ? 'Sign-On Fee' : 'Signing Bonus'}</b>
                  <small>
                    {isMarket
                      ? 'Paid from your transfer budget. The selling club counts a bonus at 75% of cash.'
                      : 'Paid from your transfer budget. The agent counts a signing bonus as 10 weeks of wage demand.'}
                  </small>
                </span>
                <strong>{moneyShort(offer.bonus)}</strong>
              </div>
              <input
                type="range"
                min={0}
                max={maxBonus}
                step={bonusStep}
                value={Math.min(maxBonus, Math.max(0, offer.bonus))}
                onChange={(e) => patch({ bonus: Number(e.target.value) })}
                disabled={collapsed || considering}
                aria-label={isMarket ? 'Bonus' : 'Signing bonus'}
              />
            </div>

            <div className="fc-ng-field is-static">
              <span>Agent Fee</span>
              <strong>{moneyShort(agentFee)}</strong>
            </div>
            <div className="fc-ng-field is-static">
              <span>Squad Status</span>
              <strong>Rotation</strong>
            </div>
            <div className="fc-ng-field is-static">
              <span>Performance Bonus</span>
              <strong>None</strong>
            </div>

            <div className="fc-ng-totals">
              <div>
                <span>Weekly Wage</span>
                <b>{moneyShort(offer.wage)}/wk</b>
              </div>
              <div>
                <span>Fees Paid Now / Value to Club</span>
                <b>
                  {moneyShort(paidNow)} / {moneyShort(Math.round(feeValue))}
                </b>
              </div>
              <div>
                <span>Budget Remaining</span>
                <b className={evaluation.budgetAfter < 0 ? 'is-short' : ''}>
                  {evaluation.budgetAfter < 0
                    ? `Short ${moneyShort(-evaluation.budgetAfter)}`
                    : moneyShort(Math.max(0, evaluation.budgetAfter))}
                </b>
              </div>
            </div>
          </div>

          <aside className="fc-ng-right">
            <span className="fc-ng-kicker">Scout Recommendation</span>
            <div className="fc-ng-contact">
              <span className="fc-ng-avatar">
                <PlayerFace name={player.name} />
              </span>
              <div className="fc-ng-contact-text">
                <small>On call with</small>
                <strong>{player.name}</strong>
                <span>
                  {club ? (
                    <>
                      <Crest club={club} size={14} /> {club.shortName}
                    </>
                  ) : (
                    'Free agent player'
                  )}
                </span>
              </div>
              <i className="fc-ng-wave" aria-hidden="true">
                <b />
                <b />
                <b />
                <b />
              </i>
            </div>

            <div className="fc-ng-tension">
              <span className={`fc-ng-pill is-${tier}${collapsed ? ' is-collapsed' : ''}`}>
                {collapsed ? 'Talks broken down' : tensionLabel(negotiation.tension)}
              </span>
            </div>

            <div
              className={`fc-ng-meter is-${tier}`}
              role="meter"
              aria-label="Tension meter: how close the other side is to walking away"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={negotiation.tension}
            >
              <i style={{ width: `${collapsed ? 100 : negotiation.tension}%` }} />
            </div>

            <p className={`fc-ng-bubble${collapsed ? ' is-collapsed' : ''}`} role="status" aria-live="polite">
              {considering ? 'The club and agent are reviewing your offer…' : negotiation.lastMessage}
            </p>

            <div className="fc-ng-mini">
              <span className="fc-ng-mini-tag">
                {player.position}
                <i aria-hidden="true">◇</i>
              </span>
              <span className="fc-ng-mini-country">{player.nationality}</span>
              <h3>{player.name}</h3>
              <div className="fc-ng-mini-row">
                <span>
                  Age <b>{player.age}</b>
                </span>
                <span>
                  POS <b>{player.position}</b>
                </span>
                <span>
                  OVR <b>{playerOverall(player)}</b>
                </span>
              </div>
              <div className="fc-ng-mini-line">
                <span>Value (xTV)</span>
                <b>{isMarket ? moneyShort(asking) : 'Free'}</b>
              </div>
              <div className="fc-ng-mini-line">
                <span>Weekly Wage</span>
                <b>{moneyShort(demand)}/wk</b>
              </div>
            </div>

            {looksAccepted && !collapsed && (
              <p className="fc-ng-note is-ok">
                {isMarket
                  ? 'This package meets the asking price and wage demand. Make the offer.'
                  : "This package meets the agent's demands. Make the offer."}
              </p>
            )}
            {(overBudget || overWage) && (
              <p className="fc-ng-note is-bad">
                {overBudget ? 'Total outlay is above your transfer budget.' : 'Wage is above your wage room.'}
              </p>
            )}

            <div className="fc-ng-actions">
              <button type="button" className="fc-ng-end" onClick={onClose}>
                <span className="fc-ng-end-icon">
                  <PhoneOff size={16} />
                </span>
                <span>Hold to End Negotiation</span>
              </button>
              {collapsed ? (
                <button type="button" className="btn btn-primary btn-lg" onClick={() => onBegin(player.id)}>
                  <RefreshCw size={16} /> Reopen talks
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-lg fc-ng-accept"
                  onClick={submit}
                  disabled={considering || overBudget || overWage}
                >
                  <Send size={16} /> {considering ? 'Waiting for reply…' : 'Accept'}
                </button>
              )}
            </div>
            <span className="neg-save-note">
              <ArrowLeft size={12} /> Talks are saved. You can walk away and come back at any time.
            </span>
          </aside>
        </div>
      </div>
    </div>,
    document.body,
  );
}
