import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  assignScout,
  autoPickUserLineup,
  createCareer,
  finishMatchday,
  loadCareer,
  markAllRead,
  markMessageRead,
  recallScout,
  renewContract,
  saveCareer,
  sellPlayer,
  setCaptain,
  setFormation,
  signPlayer,
  startNextSeason,
  swapLineupSlots,
  assignPlayerToSlot,
  toggleShortlist,
  updateInstructions,
  updateTrainingDay,
  upgradeFacility,
} from './game/career';
import type {
  Career,
  EngineResult,
  FacilityKey,
  FormationId,
  LeagueId,
  MatchReport,
  PageId,
  Tactics,
  TrainingDay,
} from './game/types';
import { AppShell } from './components/AppShell';
import { InboxDrawer } from './components/InboxDrawer';
import { TitlePage } from './pages/TitlePage';
import { HomePage } from './pages/HomePage';
import { SquadPage } from './pages/SquadPage';
import { TacticsPage } from './pages/TacticsPage';
import { TransfersPage } from './pages/TransfersPage';
import { TrainingPage } from './pages/TrainingPage';
import { ScoutingPage } from './pages/ScoutingPage';
import { SeasonPage } from './pages/SeasonPage';
import { ClubPage } from './pages/ClubPage';
import { LicensingPage } from './pages/LicensingPage';
import { MatchdayPage } from './pages/MatchdayPage';

type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

export default function App() {
  const [savedCareer, setSavedCareer] = useState<Career | null>(() => loadCareer());
  const [career, setCareer] = useState<Career | null>(null);
  const [screen, setScreen] = useState<'title' | 'app'>('title');
  const [page, setPage] = useState<PageId>('home');
  const [inboxOpen, setInboxOpen] = useState(false);
  const [matchdayIntent, setMatchdayIntent] = useState<'next' | 'last'>('next');
  const [matchLocked, setMatchLocked] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastId = useRef(1);

  useEffect(() => {
    if (screen === 'app' && career) {
      saveCareer(career);
    }
  }, [career, screen]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page, screen]);

  const notify = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = toastId.current++;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const handleStart = useCallback((input: { clubId: string; leagueId: LeagueId; managerName: string }) => {
    const next = createCareer(input);
    saveCareer(next);
    setSavedCareer(next);
    setCareer(next);
    setScreen('app');
    setPage('home');
    setMatchdayIntent('next');
    setInboxOpen(false);
    setMatchLocked(false);
  }, []);

  const handleContinue = useCallback(() => {
    if (!savedCareer) return;
    setCareer(savedCareer);
    setScreen('app');
    setPage('home');
    setMatchdayIntent('next');
    setInboxOpen(false);
    setMatchLocked(false);
  }, [savedCareer]);

  const handleSaveExit = useCallback(() => {
    if (career) {
      saveCareer(career);
      setSavedCareer(career);
    }
    setCareer(null);
    setScreen('title');
    setPage('home');
    setInboxOpen(false);
    setMatchLocked(false);
    setMatchdayIntent('next');
  }, [career]);

  const navigate = useCallback(
    (next: PageId) => {
      if (matchLocked && next !== page) return;
      if (next === 'matchday') setMatchdayIntent('next');
      setPage(next);
    },
    [matchLocked, page],
  );

  const openLastMatch = useCallback(() => {
    if (matchLocked) return;
    setMatchdayIntent('last');
    setPage('matchday');
  }, [matchLocked]);

  const handleComplete = useCallback((report: MatchReport) => {
    setCareer((prev) => (prev ? finishMatchday(prev, report) : prev));
  }, []);

  const handleRenew = useCallback(
    (id: string): EngineResult => {
      if (!career) return { ok: false, message: 'No active career.' };
      const result = renewContract(career, id);
      if (result.ok) setCareer(result.career);
      return result;
    },
    [career],
  );

  const handleSell = useCallback(
    (id: string): EngineResult => {
      if (!career) return { ok: false, message: 'No active career.' };
      const result = sellPlayer(career, id);
      if (result.ok) setCareer(result.career);
      return result;
    },
    [career],
  );

  const handleSign = useCallback(
    (playerId: string, fee: number, years: number, source: 'market' | 'freeAgent'): EngineResult => {
      if (!career) return { ok: false, message: 'No active career.' };
      const result = signPlayer(career, playerId, fee, years, source);
      if (result.ok) setCareer(result.career);
      return result;
    },
    [career],
  );

  const handleCaptain = useCallback((id: string) => {
    setCareer((prev) => (prev ? setCaptain(prev, id) : prev));
  }, []);

  const handleShortlist = useCallback((id: string) => {
    setCareer((prev) => (prev ? toggleShortlist(prev, id) : prev));
  }, []);

  const handleFormation = useCallback((formationId: FormationId) => {
    setCareer((prev) => (prev ? setFormation(prev, formationId) : prev));
  }, []);

  const handleAutoPick = useCallback(() => {
    setCareer((prev) => (prev ? autoPickUserLineup(prev) : prev));
  }, []);

  const handleSwap = useCallback((slotA: string, slotB: string) => {
    setCareer((prev) => (prev ? swapLineupSlots(prev, slotA, slotB) : prev));
  }, []);

  const handleAssign = useCallback((slotId: string, playerId: string) => {
    setCareer((prev) => (prev ? assignPlayerToSlot(prev, slotId, playerId) : prev));
  }, []);

  const handleInstructions = useCallback(
    (patch: Partial<Pick<Tactics, 'mentality' | 'pressing' | 'tempo' | 'width' | 'passing'>>) => {
      setCareer((prev) => (prev ? updateInstructions(prev, patch) : prev));
    },
    [],
  );

  const handleUpdateDay = useCallback(
    (index: number, patch: Partial<Pick<TrainingDay, 'focus' | 'intensity'>>) => {
      setCareer((prev) => (prev ? updateTrainingDay(prev, index, patch) : prev));
    },
    [],
  );

  const handleAssignScout = useCallback(
    (scoutId: string, regionId: string): EngineResult => {
      if (!career) return { ok: false, message: 'No active career.' };
      const result = assignScout(career, scoutId, regionId);
      if (result.ok) setCareer(result.career);
      return result;
    },
    [career],
  );

  const handleRecallScout = useCallback((scoutId: string) => {
    setCareer((prev) => (prev ? recallScout(prev, scoutId) : prev));
  }, []);

  const handleStartNextSeason = useCallback(() => {
    setCareer((prev) => (prev ? startNextSeason(prev) : prev));
    setMatchdayIntent('next');
  }, []);

  const handleUpgrade = useCallback(
    (key: FacilityKey): EngineResult => {
      if (!career) return { ok: false, message: 'No active career.' };
      const result = upgradeFacility(career, key);
      if (result.ok) setCareer(result.career);
      return result;
    },
    [career],
  );

  const handleRead = useCallback((id: string) => {
    setCareer((prev) => (prev ? markMessageRead(prev, id) : prev));
  }, []);

  const handleReadAll = useCallback(() => {
    setCareer((prev) => (prev ? markAllRead(prev) : prev));
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  if (screen === 'title' || !career) {
    return <TitlePage savedCareer={savedCareer} onStart={handleStart} onContinue={handleContinue} />;
  }

  const unreadCount = career.inbox.filter((m) => !m.read).length;

  return (
    <>
      <AppShell
        career={career}
        page={page}
        unreadCount={unreadCount}
        matchLocked={matchLocked}
        onNavigate={navigate}
        onOpenInbox={() => setInboxOpen(true)}
        onSaveExit={handleSaveExit}
      >
        {page === 'home' && (
          <HomePage
            career={career}
            onNavigate={navigate}
            onOpenInbox={() => setInboxOpen(true)}
            onOpenLastMatch={openLastMatch}
          />
        )}
        {page === 'squad' && (
          <SquadPage
            career={career}
            onRenew={handleRenew}
            onSell={handleSell}
            onCaptain={handleCaptain}
            onShortlist={handleShortlist}
            notify={notify}
          />
        )}
        {page === 'tactics' && (
          <TacticsPage
            career={career}
            onFormation={handleFormation}
            onAutoPick={handleAutoPick}
            onSwap={handleSwap}
            onAssign={handleAssign}
            onInstructions={handleInstructions}
            notify={notify}
          />
        )}
        {page === 'transfers' && (
          <TransfersPage
            career={career}
            onSign={handleSign}
            onToggleShortlist={handleShortlist}
            notify={notify}
          />
        )}
        {page === 'training' && (
          <TrainingPage career={career} onUpdateDay={handleUpdateDay} notify={notify} />
        )}
        {page === 'scouting' && (
          <ScoutingPage career={career} onAssign={handleAssignScout} onRecall={handleRecallScout} notify={notify} />
        )}
        {page === 'season' && (
          <SeasonPage career={career} onStartNextSeason={handleStartNextSeason} notify={notify} />
        )}
        {page === 'club' && <ClubPage career={career} onUpgrade={handleUpgrade} notify={notify} />}
        {page === 'licensing' && <LicensingPage />}
        {page === 'matchday' && (
          <MatchdayPage
            career={career}
            intent={matchdayIntent}
            onComplete={handleComplete}
            onLock={setMatchLocked}
            onNavigate={navigate}
          />
        )}
      </AppShell>

      <InboxDrawer
        open={inboxOpen}
        messages={career.inbox}
        onClose={() => setInboxOpen(false)}
        onRead={handleRead}
        onReadAll={handleReadAll}
      />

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
    </>
  );
}
