import { ArrowRight } from 'lucide-react';
import {
  currentDateIso,
  getUserFixture,
  getUserPosition,
  hasActiveAssignment,
  opponentForFixture,
  roundDateIso,
  teamShortName,
  trainingPreview,
  userPlayers,
  wageSpend,
} from '../game/career';
import { LEAGUES, totalRoundsFor } from '../game/data';
import {
  INTL_SQUAD_CAP,
  getNextIntlFixture,
  intlStageLabel,
  intlTeamName,
  nextWorldCupYear,
  worldCupPending,
  worldCupStageLabel,
} from '../game/international';
import { NATIONS } from '../game/nations';
import { formatDateLong, formatDateShort, moneyShort, ordinal, pct } from '../game/format';
import { playerOverall } from '../game/player';
import type { Career } from '../game/types';
import { AREA_MAP, areaOf, type ScreenId } from '../navigation';

interface ControlPanelProps {
  career: Career;
  screen: ScreenId;
  unreadCount: number;
  onNavigate: (screen: ScreenId) => void;
  onAutoPick: () => void;
  onReadAll: () => void;
}

interface Fact {
  label: string;
  value: string;
}

interface Action {
  label: string;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/**
 * A compact strip at the top of every primary area.
 * It gathers the headline facts and the main actions for that area,
 * so the screens underneath can stay focused on their own content.
 */
export function ControlPanel({ career, screen, unreadCount, onNavigate, onAutoPick, onReadAll }: ControlPanelProps) {
  const area = areaOf(screen);
  if (area === 'matchday') return null;

  const squad = userPlayers(career);
  const fixture = getUserFixture(career);
  const oppId = fixture ? opponentForFixture(fixture, career.userTeamId) : null;
  const preview = trainingPreview(career);
  const league = LEAGUES[career.leagueId];
  const expiring = squad.filter((p) => p.contractYears <= 2).length;
  const expiringSoon = squad.filter((p) => p.contractYears <= 1).length;
  const averageRating = squad.length
    ? String(Math.round(squad.reduce((sum, p) => sum + playerOverall(p), 0) / squad.length))
    : '—';
  const nextFixture = career.seasonComplete
    ? 'Season complete'
    : fixture && oppId
      ? `${fixture.homeTeamId === career.userTeamId ? 'vs' : 'at'} ${teamShortName(oppId)} · ${formatDateShort(roundDateIso(career, fixture.round))}`
      : '—';
  const nextMatchday = career.seasonComplete
    ? 'Season complete'
    : `Matchday ${Math.min(career.round + 1, totalRoundsFor(career.leagueId))} of ${totalRoundsFor(career.leagueId)}`;
  const positionLabel = `${ordinal(getUserPosition(career))} in ${league.shortName}`;
  const seasonLabel = `${career.seasonYear}/${String(career.seasonYear + 1).slice(2)}`;
  const freeAgents = career.freeAgents.length;
  const idleScouts = career.scouts.filter((s) => !hasActiveAssignment(career, s.id)).length;

  let facts: Fact[] = [];
  let actions: Action[] = [];
  let context = '';

  switch (area) {
    case 'portal': {
      if (screen === 'portal/messages') {
        const latest = career.inbox[0];
        context = 'Messages';
        facts = [
          { label: 'Unread', value: `${unreadCount} of ${career.inbox.length}` },
          { label: 'Latest', value: latest ? `${latest.dateLabel} · ${latest.title}` : 'No messages yet' },
          { label: 'Club', value: `${league.shortName} · ${positionLabel}` },
        ];
        actions = [
          { label: 'Mark all read', primary: unreadCount > 0, disabled: unreadCount === 0, onClick: onReadAll },
          career.seasonComplete
            ? { label: 'Season review', onClick: () => onNavigate('club/competitions') }
            : { label: 'Enter matchday', onClick: () => onNavigate('matchday') },
          { label: 'Tactics board', onClick: () => onNavigate('tactics/board') },
        ];
      } else {
        context = nextMatchday;
        facts = [
          { label: 'Date', value: formatDateLong(currentDateIso(career)) },
          { label: 'Next fixture', value: nextFixture },
          { label: 'Transfer budget', value: moneyShort(career.finances.transferBudget) },
          { label: 'Board confidence', value: `${career.board.confidence}%` },
        ];
        actions = [
          career.seasonComplete
            ? { label: 'Season review', primary: true, onClick: () => onNavigate('club/competitions') }
            : { label: 'Enter matchday', primary: true, onClick: () => onNavigate('matchday') },
          { label: `Messages${unreadCount > 0 ? ` · ${unreadCount} unread` : ''}`, onClick: () => onNavigate('portal/messages') },
          { label: 'Tactics board', onClick: () => onNavigate('tactics/board') },
        ];
      }
      break;
    }
    case 'squad': {
      context = `${league.shortName} · ${positionLabel}`;
      facts = [
        { label: 'Squad size', value: `${squad.length} players` },
        { label: 'Average rating', value: averageRating },
        { label: 'Wage bill', value: `${moneyShort(wageSpend(career))}/wk of ${moneyShort(career.finances.wageBudget)}` },
        { label: 'Expiring deals', value: `${expiringSoon} within a year · ${expiring} within two` },
      ];
      actions = [
        { label: 'Tactics board', primary: true, onClick: () => onNavigate('tactics/board') },
        { label: 'Transfer market', onClick: () => onNavigate('recruitment/market') },
        { label: 'Weekly plan', onClick: () => onNavigate('training/planner') },
      ];
      break;
    }
    case 'tactics': {
      context = `${career.tactics.formationId} · ${career.tactics.mentality}`;
      facts = [
        { label: 'Formation', value: career.tactics.formationId },
        { label: 'Mentality', value: career.tactics.mentality },
        { label: 'Tactical familiarity', value: `${career.training.tacticalFamiliarity}% · ${preview.famDelta >= 0 ? 'rising' : 'dipping'}` },
        { label: 'Next fixture', value: nextFixture },
      ];
      actions = [
        { label: 'Auto-pick best XI', primary: true, onClick: onAutoPick },
        { label: 'Weekly plan', onClick: () => onNavigate('training/planner') },
        { label: 'First-team squad', onClick: () => onNavigate('squad/first-team') },
      ];
      break;
    }
    case 'recruitment': {
      context = `${league.shortName} · ${positionLabel}`;
      facts = [
        { label: 'Transfer budget', value: moneyShort(career.finances.transferBudget) },
        { label: 'Wage room', value: `${moneyShort(Math.max(0, career.finances.wageBudget - wageSpend(career)))}/wk` },
        { label: 'Shortlist', value: `${career.shortlist.length} tracked` },
        { label: 'Free agents', value: `${freeAgents} available` },
        { label: 'Scouts', value: `${idleScouts} of ${career.scouts.length} idle` },
      ];
      actions = [
        { label: 'Club office', primary: true, onClick: () => onNavigate('club/office') },
        { label: 'Tactics board', onClick: () => onNavigate('tactics/board') },
        { label: 'First-team squad', onClick: () => onNavigate('squad/first-team') },
      ];
      break;
    }
    case 'training': {
      context = `Training ground level ${career.facilities.training}`;
      facts = [
        { label: 'Weekly intensity', value: preview.intensityLabel },
        { label: 'Tactical sessions', value: `${preview.tacticalDays} of 7 days` },
        { label: 'Familiarity', value: `${career.training.tacticalFamiliarity}% → ${Math.max(35, Math.min(100, Math.round(career.training.tacticalFamiliarity + preview.famDelta)))}%` },
        { label: 'Development boost', value: `×${(0.8 + career.facilities.training * 0.1).toFixed(1)} · youth ×${(0.8 + career.facilities.youth * 0.1).toFixed(1)}` },
      ];
      actions = [
        { label: 'Upgrade facilities', primary: true, onClick: () => onNavigate('club/office') },
        { label: 'Tactics board', onClick: () => onNavigate('tactics/board') },
        { label: 'First-team squad', onClick: () => onNavigate('squad/first-team') },
      ];
      break;
    }
    case 'club': {
      context = `${league.name} · ${seasonLabel}`;
      facts = [
        { label: 'Club balance', value: moneyShort(career.finances.balance) },
        { label: 'Board confidence', value: `${career.board.confidence}% · target ${ordinal(career.board.targetPosition)}` },
        { label: 'League position', value: positionLabel },
        { label: 'Tactical familiarity', value: pct(career.training.tacticalFamiliarity) },
      ];
      actions = [
        career.seasonComplete
          ? { label: 'Season review', primary: true, onClick: () => onNavigate('club/competitions') }
          : { label: 'Enter matchday', primary: true, onClick: () => onNavigate('matchday') },
        { label: 'Tactics board', onClick: () => onNavigate('tactics/board') },
        { label: 'Weekly plan', onClick: () => onNavigate('training/planner') },
      ];
      break;
    }
    case 'international': {
      const intl = career.international;
      const nationId = intl?.nationId ?? null;
      const nation = nationId ? NATIONS[nationId] : null;
      const wc = intl?.worldCup ?? null;
      const wcPending = worldCupPending(career);
      const nextIntl = getNextIntlFixture(career);
      const wcYear = wc?.year ?? nextWorldCupYear(career);
      context = nation
        ? `${nation.name} · ${wcPending ? `World Cup ${wcYear} · ${worldCupStageLabel(wc?.stage ?? 'group')}` : `next World Cup ${nextWorldCupYear(career)}`}`
        : `Next World Cup ${nextWorldCupYear(career)}`;
      facts = [
        { label: 'National team', value: nation ? nation.name : 'Not selected' },
        { label: 'World Cup squad', value: nation ? `${intl?.squad.length ?? 0} of ${INTL_SQUAD_CAP} players` : `— of ${INTL_SQUAD_CAP}` },
        { label: 'Cohesion', value: intl ? `${intl.training.cohesion}%` : '—' },
        {
          label: 'World Cup',
          value: wcPending
            ? `${wcYear} · in progress`
            : wc && wc.stage === 'done'
              ? `${wc.year} · ${wc.championTeamId ? intlTeamName(wc.championTeamId) : 'complete'}`
              : `Next: ${nextWorldCupYear(career)}`,
        },
        {
          label: 'Next international',
          value: nextIntl
            ? `${intlStageLabel(nextIntl)} · ${intlTeamName(nextIntl.homeTeamId)} vs ${intlTeamName(nextIntl.awayTeamId)}`
            : nation
              ? 'No fixture ready'
              : 'Take a national job',
        },
      ];
      actions = [
        wcPending && career.seasonComplete
          ? { label: 'Play World Cup', primary: true, onClick: () => onNavigate('international/world-cup') }
          : { label: nation ? 'National team' : 'Choose a nation', primary: true, onClick: () => onNavigate('international/team') },
        { label: 'International training', onClick: () => onNavigate('international/training') },
        { label: 'World Cup', onClick: () => onNavigate('international/world-cup') },
      ];
      break;
    }
    default:
      return null;
  }

  return (
    <section className="control-panel" aria-label={`${AREA_MAP[area].label} control panel`}>
      <div className="control-panel-head">
        <span className="control-panel-label">{AREA_MAP[area].label} control panel</span>
        <span className="control-panel-context">{context}</span>
      </div>
      <div className="control-panel-body">
        <dl className="control-facts">
          {facts.map((fact) => (
            <div className="control-fact" key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>
        <div className="control-actions">
          {actions.map((action) => (
            <button
              key={action.label}
              className={`btn btn-sm ${action.primary ? 'btn-primary' : 'btn-default'}`}
              onClick={action.onClick}
              disabled={action.disabled}
            >
              {action.label}
              {action.primary && <ArrowRight size={14} />}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
