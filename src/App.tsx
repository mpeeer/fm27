import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  answerPlayerChat,
  answerPress,
  assignPlayerToSlot,
  autoPickUserLineup,
  beginNegotiation,
  createCareer,
  finishMatchday,
  getSaleOffer,
  loadCareer,
  saveCareer,
  sellPlayer,
  setFormation,
  startNextSeason,
  submitNegotiationOffer,
  swapLineupSlots,
  updateInstructions,
} from './game/career';
import { applySquadsToCareer, setActiveSquads } from './game/live';
import { moneyShort } from './game/format';
import { teamShortName } from './game/player';
import type { Career, Fixture, FormationId, LeagueId, MatchReport, NegotiationOffer, Tactics } from './game/types';
import { loadArcadePrefs, saveArcadePrefs, type ArcadePrefs } from './arcadePrefs';
import { Shell } from './components/Shell';
import { useLiveFeed } from './components/LiveData';
import { TitlePage } from './pages/TitlePage';
import { CareerHubPage } from './pages/CareerHubPage';
import { SquadPage } from './pages/SquadPage';
import { TransfersPage } from './pages/TransfersPage';
import { LeaguePage } from './pages/LeaguePage';
import { SigningReveal, type SigningRevealData } from './components/SigningReveal';
import type { ScreenId } from './navigation';

// The match flow and the 3D renderer load only when a fixture starts, so the title and career screens stay light.
const MatchFlow = lazy(() => import('./components/MatchFlow').then((m) => ({ default: m.MatchFlow })));

type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

export default function App() {
  const [savedCareer, setSavedCareer] = useState<Career | null>(() => loadCareer());
  const [career, setCareer] = useState<Career | null>(null);
  const [screen, setScreen] = useState<ScreenId>('hub');
  const [matchFixture, setMatchFixture] = useState<Fixture | null>(null);
  const [prefs, setPrefs] = useState<ArcadePrefs>(() => loadArcadePrefs());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [reveal, setReveal] = useState<SigningRevealData | null>(null);
  const toastId = useRef(1);
  const liveFeed = useLiveFeed();
  const careerRef = useRef(career);
  const savedCareerRef = useRef(savedCareer);

  useEffect(() => {
    careerRef.current = career;
  }, [career]);

  useEffect(() => {
    savedCareerRef.current = savedCareer;
  }, [savedCareer]);

  useEffect(() => {
    if (career) saveCareer(career);
  }, [career]);

  useEffect(() => {
    saveArcadePrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen, matchFixture]);

  const notify = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = toastId.current++;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  // Live data: when the feed delivers a new version, refresh the real players in the
  // open career without a reload.
  useEffect(() => {
    if (!liveFeed) return;
    setActiveSquads(liveFeed.squads);
    const active = careerRef.current;
    if (!active) return;
    const result = applySquadsToCareer(active, liveFeed.squads);
    if (result.changed === 0) return;
    careerRef.current = result.career;
    setCareer(result.career);
    notify(
      `Live data: ${result.changed} real player${result.changed === 1 ? '' : 's'} refreshed in your squads.`,
      'success',
    );
  }, [liveFeed, notify]);

  // With no career open, keep the saved career on the title screen up to date instead.
  useEffect(() => {
    if (!liveFeed || careerRef.current) return;
    const saved = savedCareerRef.current;
    if (!saved) return;
    const result = applySquadsToCareer(saved, liveFeed.squads);
    if (result.changed === 0) return;
    savedCareerRef.current = result.career;
    setSavedCareer(result.career);
    notify(
      `Live data: ${result.changed} real player${result.changed === 1 ? '' : 's'} refreshed in your saved career.`,
      'success',
    );
  }, [liveFeed, notify]);

  const handleStart = useCallback((input: { clubId: string; leagueId: LeagueId; managerName: string }) => {
    const next = createCareer({ ...input, nationId: null });
    saveCareer(next);
    setSavedCareer(next);
    setCareer(next);
    setReveal(null);
    setScreen('hub');
    setMatchFixture(null);
  }, []);

  const handleContinue = useCallback(
    (screen: ScreenId = 'hub') => {
      if (!savedCareer) return;
      setCareer(savedCareer);
      setReveal(null);
      setScreen(screen);
      setMatchFixture(null);
    },
    [savedCareer],
  );

  const handleSaveExit = useCallback(() => {
    if (career) {
      saveCareer(career);
      setSavedCareer(career);
    }
    setCareer(null);
    setReveal(null);
    setMatchFixture(null);
    setScreen('hub');
  }, [career]);

  const handleFormation = useCallback((formationId: FormationId) => {
    setCareer((prev) => (prev ? setFormation(prev, formationId) : prev));
  }, []);

  const handleSwapSlots = useCallback((slotA: string, slotB: string) => {
    setCareer((prev) => (prev ? swapLineupSlots(prev, slotA, slotB) : prev));
  }, []);

  const handleAssignSlot = useCallback((slotId: string, playerId: string) => {
    setCareer((prev) => (prev ? assignPlayerToSlot(prev, slotId, playerId) : prev));
  }, []);

  const handleAutoPick = useCallback(() => {
    setCareer((prev) => (prev ? autoPickUserLineup(prev) : prev));
  }, []);

  const handleUpdateTactics = useCallback(
    (patch: Partial<Pick<Tactics, 'mentality' | 'pressing' | 'tempo' | 'width' | 'passing'>>) => {
      setCareer((prev) => (prev ? updateInstructions(prev, patch) : prev));
    },
    [],
  );

  const handleAnswerPress = useCallback(
    (choiceId: string) => {
      const active = careerRef.current;
      if (!active) return;
      const result = answerPress(active, choiceId);
      if (result.ok) {
        setCareer(result.career);
        notify('Press conference done. The squad heard your message.', 'success');
      } else {
        notify(result.message, 'error');
      }
    },
    [notify],
  );

  const handleAnswerChat = useCallback(
    (playerId: string, choiceId: string) => {
      const active = careerRef.current;
      if (!active) return;
      const result = answerPlayerChat(active, playerId, choiceId);
      if (result.ok) {
        setCareer(result.career);
        notify('Player chat done. The morale change is applied.', 'success');
      } else {
        notify(result.message, 'error');
      }
    },
    [notify],
  );

  const handleBeginNegotiation = useCallback(
    (playerId: string) => {
      const active = careerRef.current;
      if (!active) return;
      const result = beginNegotiation(active, playerId);
      if (result.ok) setCareer(result.career);
      else notify(result.message, 'error');
    },
    [notify],
  );

  const handleSubmitOffer = useCallback(
    (playerId: string, offer: NegotiationOffer, source: 'market' | 'freeAgent') => {
      const active = careerRef.current;
      if (!active) return;
      const player = active.players[playerId];
      const result = submitNegotiationOffer(active, playerId, offer, source);
      if (!result.ok) {
        notify(result.message, 'error');
        return;
      }
      setCareer(result.career);
      if (!result.career.negotiations[playerId]) {
        notify(`${player?.name ?? 'Player'} agrees terms with ${teamShortName(active.userTeamId)}.`, 'success');
        setReveal({
          playerId,
          fee: source === 'market' ? offer.fee : 0,
          bonus: offer.bonus,
          installments: source === 'market' ? offer.installments : 0,
          wage: offer.wage,
          years: offer.years,
          source,
        });
      }
    },
    [notify],
  );

  const handleSell = useCallback(
    (playerId: string) => {
      if (!career) return;
      const player = career.players[playerId];
      const result = sellPlayer(career, playerId);
      if (result.ok) {
        setCareer(result.career);
        notify(`${player?.name ?? 'Player'} sold for ${moneyShort(player ? getSaleOffer(player) : 0)}.`, 'success');
      } else {
        notify(result.message, 'error');
      }
    },
    [career, notify],
  );

  const handleStartNextSeason = useCallback(() => {
    const active = careerRef.current;
    if (!active) return;
    setCareer(startNextSeason(active));
    setScreen('hub');
    notify('New season under way. Pre-season transfers are open.', 'success');
  }, [notify]);

  const handleMatchComplete = useCallback(
    (report: MatchReport) => {
      const active = careerRef.current;
      if (!active) return;
      const ug = report.userSide === 'home' ? report.homeGoals : report.awayGoals;
      const og = report.userSide === 'home' ? report.awayGoals : report.homeGoals;
      const oppId = report.userSide === 'home' ? report.awayTeamId : report.homeTeamId;
      const next = finishMatchday(active, report);
      setCareer(next);
      setMatchFixture(null);
      setScreen('hub');
      if (ug > og) notify(`Win ${ug}–${og} against ${teamShortName(oppId)}.`, 'success');
      else if (ug === og) notify(`Draw ${ug}–${og} against ${teamShortName(oppId)}.`, 'info');
      else notify(`Defeat ${ug}–${og} against ${teamShortName(oppId)}.`, 'error');
    },
    [notify],
  );

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toastStack = (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((toast) => {
        const Icon = toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? AlertCircle : Info;
        return (
          <div className={`toast toast-${toast.tone}`} key={toast.id}>
            <Icon size={17} />
            <span>{toast.message}</span>
            <button className="toast-close" onClick={() => dismissToast(toast.id)} aria-label="Dismiss notification">
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );

  if (!career) {
    return (
      <>
        <TitlePage savedCareer={savedCareer} onStart={handleStart} onContinue={handleContinue} />
        {toastStack}
      </>
    );
  }

  if (matchFixture) {
    return (
      <>
        <Suspense
          fallback={
            <div className="match-flow match-loading">
              <span className="mf-kicker">Loading match…</span>
            </div>
          }
        >
          <MatchFlow
            career={career}
            fixture={matchFixture}
            prefs={prefs}
            onChangePrefs={setPrefs}
            onFormation={handleFormation}
            onComplete={handleMatchComplete}
            onExit={() => setMatchFixture(null)}
          />
        </Suspense>
        {toastStack}
      </>
    );
  }

  return (
    <>
      <Shell career={career} screen={screen} onNavigate={setScreen} onSaveExit={handleSaveExit}>
        {screen === 'hub' && (
          <CareerHubPage
            career={career}
            onNavigate={setScreen}
            onPlay={(fixture) => setMatchFixture(fixture)}
            onStartNextSeason={handleStartNextSeason}
            onAnswerPress={handleAnswerPress}
            onAnswerChat={handleAnswerChat}
          />
        )}
        {screen === 'squad' && (
          <SquadPage
            career={career}
            onSell={handleSell}
            onFormation={handleFormation}
            onSwapSlots={handleSwapSlots}
            onAssignSlot={handleAssignSlot}
            onAutoPick={handleAutoPick}
            onUpdateTactics={handleUpdateTactics}
          />
        )}
        {screen === 'transfers' && (
          <TransfersPage
            career={career}
            onBeginNegotiation={handleBeginNegotiation}
            onSubmitOffer={handleSubmitOffer}
          />
        )}
        {screen === 'league' && <LeaguePage career={career} onPlay={(fixture) => setMatchFixture(fixture)} />}
      </Shell>
      {reveal && <SigningReveal career={career} data={reveal} onClose={() => setReveal(null)} />}
      {toastStack}
    </>
  );
}
