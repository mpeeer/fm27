import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Gauge, Handshake, RefreshCw, Send, Wallet, X } from 'lucide-react';
import { evaluateNegotiationOffer, getAskingPrice, wageRoom } from '../game/career';
import { moneyShort, roundTo } from '../game/format';
import { playerOverall, wageDemand } from '../game/player';
import type { Career, NegotiationOffer, NegotiationState, Player } from '../game/types';
import { Crest } from './Crest';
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
  if (t >= 85) return 'Talks are hanging by a thread';
  if (t >= 60) return 'Getting edgy';
  if (t >= 40) return 'Talks are heating up';
  return 'Positive talks';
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
      <div className="neg-panel" role="dialog" aria-modal="true" aria-labelledby="neg-title">
        <header className="neg-head">
          <div className="neg-player">
            <div className="neg-ovr">
              <b>{playerOverall(player)}</b>
              <small>{player.position}</small>
            </div>
            <div>
              <span className="section-kicker">Transfer talks · Round {negotiation.round + 1}</span>
              <h2 id="neg-title">{player.name}</h2>
              <p>
                {player.age} yrs · {player.nationality} ·{' '}
                {club ? (
                  <>
                    <Crest club={club} size={16} /> {club.shortName}
                  </>
                ) : (
                  'Free agent'
                )}
              </p>
            </div>
          </div>
          <button type="button" className="neg-x" onClick={onClose} aria-label="Walk away and close talks">
            <X size={18} />
          </button>
        </header>

        <div className="neg-meter">
          <div className="neg-meter-head">
            <span>
              <Gauge size={15} /> Tension meter
            </span>
            <strong className={`neg-tier neg-${tier}`}>{collapsed ? 'Talks broken down' : tensionLabel(negotiation.tension)}</strong>
          </div>
          <div
            className={`neg-meter-track neg-${tier}`}
            role="meter"
            aria-label="Tension meter: how close the other side is to walking away"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={negotiation.tension}
          >
            <i style={{ width: `${collapsed ? 100 : negotiation.tension}%` }} />
          </div>
          <div className="neg-meter-foot">
            <span>{collapsed ? 'Deal off' : tier === 'ok' ? (negotiation.tension >= 40 ? 'Talks warming up' : 'Calm talks') : tier === 'warn' ? 'Talks tense' : 'Talks fragile'}</span>
            <span>{negotiation.tension}/100 closer to walking away</span>
          </div>
        </div>

        <div className="neg-body">
          <div className="neg-offer">
            {isMarket && (
              <>
                <label className="neg-field">
                  <span>
                    Transfer fee <b>{moneyShort(offer.fee)}</b>
                  </span>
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
                  <small>Club asking price: {moneyShort(asking)}</small>
                </label>
                <div className="neg-field">
                  <span>
                    Installments <b>{INSTALLMENT_LABELS[offer.installments] ?? INSTALLMENT_LABELS[0]}</b>
                  </span>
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
                  <small>
                    Spreading the fee lowers what the selling club value it at. The full fee and bonus still come out of
                    this season's transfer budget now.
                  </small>
                </div>
              </>
            )}
            <label className="neg-field">
              <span>
                {isMarket ? 'Bonus' : 'Signing bonus'} <b>{moneyShort(offer.bonus)}</b>
              </span>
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
              <small>
                {isMarket
                  ? 'Paid from your transfer budget. The selling club counts a bonus at 75% of cash.'
                  : 'Paid from your transfer budget. The agent counts a signing bonus as 10 weeks of wage demand.'}
              </small>
            </label>
            <label className="neg-field">
              <span>
                Weekly wage <b>{moneyShort(offer.wage)}/wk</b>
              </span>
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
              <small>Wage demand: {moneyShort(demand)}/wk · Your wage room: {moneyShort(wageRoomNow)}/wk</small>
            </label>
            <div className="neg-field">
              <span>
                Contract length <b>{offer.years} years</b>
              </span>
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
          </div>

          <aside className="neg-side">
            <div className="neg-summary">
              <h3>
                <Handshake size={16} /> Deal sheet
              </h3>
              {isMarket && (
                <>
                  <div>
                    <span>Fee offered</span>
                    <b>{moneyShort(offer.fee)}</b>
                  </div>
                  <div>
                    <span>Installments</span>
                    <b>{INSTALLMENT_LABELS[offer.installments]}</b>
                  </div>
                  <div>
                    <span>Value to club</span>
                    <b>{moneyShort(Math.round(feeValue))}</b>
                  </div>
                </>
              )}
              <div>
                <span>Bonus</span>
                <b>{moneyShort(offer.bonus)}</b>
              </div>
              <div>
                <span>Wage offered</span>
                <b>{moneyShort(offer.wage)}/wk</b>
              </div>
              <div>
                <span>Contract</span>
                <b>{offer.years} years</b>
              </div>
              <div className="neg-total">
                <span>
                  <Wallet size={13} /> Total outlay
                </span>
                <b>{moneyShort(offer.fee + offer.bonus)}</b>
              </div>
              <small className={`neg-budget${evaluation.budgetAfter < 0 ? ' is-short' : ''}`}>
                Budget after deal: {moneyShort(Math.max(0, evaluation.budgetAfter))}
                {evaluation.budgetAfter < 0 ? ` (short ${moneyShort(-evaluation.budgetAfter)})` : ''}
              </small>
              {looksAccepted && !collapsed && (
                <p className="neg-hint neg-hint-ok">
                  {isMarket
                    ? 'This package meets the asking price and wage demand. Make the offer.'
                    : "This package meets the agent's demands. Make the offer."}
                </p>
              )}
              {(overBudget || overWage) && (
                <p className="neg-hint neg-hint-bad">
                  {overBudget ? 'Total outlay is above your transfer budget.' : 'Wage is above your wage room.'}
                </p>
              )}
            </div>
            <div className={`neg-reply${collapsed ? ' is-collapsed' : ''}`} role="status" aria-live="polite">
              <span>Response</span>
              <p>{considering ? 'The club and agent are reviewing your offer…' : negotiation.lastMessage}</p>
            </div>
          </aside>
        </div>

        <footer className="neg-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            <ArrowLeft size={16} /> Walk away
          </button>
          <span className="neg-save-note">Talks are saved. You can walk away and come back at any time.</span>
          {collapsed ? (
            <button type="button" className="btn btn-primary" onClick={() => onBegin(player.id)}>
              <RefreshCw size={16} /> Reopen talks
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={submit}
              disabled={considering || overBudget || overWage}
            >
              <Send size={16} /> {considering ? 'Waiting for reply…' : 'Make offer'}
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  );
}
