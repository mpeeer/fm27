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
import { applySquadsToCareer, setActiveSquads } from './game/live';
import { worldCupPending } from './game/international';
import { hasSavedDraft } from './game/draft';
import { AppShell } from './components/AppShell';
import { ControlPanel } from './components/ControlPanel';
import { useLiveFeed } from './components/LiveData';
import { PreferencesDialog } from './components/PreferencesDialog';
import { TitlePage } from './pages/TitlePage';
import { HomePage } from './pages/HomePage';
import { MessagesPage } from './pages/MessagesPage';
import { SquadPage } from './pages/SquadPage';
import { TacticsPage } from './pages/TacticsPage';
import { TransfersPage } from './pages/TransfersPage';
import { TrainingPage } from './pages/TrainingPage';
import { ScoutingPage } from './pages/ScoutingPage';
import { SeasonPage } from './pages/SeasonPage';
import { ClubPage } from './pages/ClubPage';
import { LicensingPage } from './pages/LicensingPage';
import { MatchdayPage } from './pages/MatchdayPage';
import { InternationalPage } from './pages/InternationalPage';
import { DraftPage } from './pages/DraftPage';
import { PAGE_TO_SCREEN, SCREEN_MAP, isAreaId, type ScreenId } from './navigation';
import {
  loadPrefs,
  savePrefs,
  shortcutFromEvent,
  type Prefs,
  type ShortcutActionId,
  type TilePrefs,
} from './preferences';

type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

export default function App() {
  const [savedCareer, setSavedCareer] = useState<Career | null>(() => loadCareer());
  const [career, setCareer] = useState<Career | null>(null);
  const [screen, setScreen] = useState<ScreenId>('portal/overview');
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs());
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefsTab, setPrefsTab] = useState<'display' | 'shortcuts' | 'bookmarks'>('display');
  const [matchdayIntent, setMatchdayIntent] = useState<'next' | 'last'>('next');
  const [matchLocked, setMatchLocked] = useState(false);
  const [draftOpen, setDraftOpen] = useState(false);
  const [hasDraft, setHasDraft] = useState<boolean>(() => hasSavedDraft());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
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
    if (career) {
      saveCareer(career);
    } else if (savedCareer) {
      saveCareer(savedCareer);
    }
  }, [career, savedCareer]);

  useEffect(() => {
    savePrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  // Keep the active screen valid if preferences ever point at an old screen id.
  useEffect(() => {
    if (!SCREEN_MAP[screen]) setScreen('portal/overview');
  }, [screen]);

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

  const handleStart = useCallback((input: { clubId: string; leagueId: LeagueId; managerName: string; nationId?: string | null }) => {
    const next = createCareer(input);
    saveCareer(next);
    setSavedCareer(next);
    setCareer(next);
    setScreen('portal/overview');
    setMatchdayIntent('next');
    setMatchLocked(false);
  }, []);

  const handleContinue = useCallback(() => {
    if (!savedCareer) return;
    setCareer(savedCareer);
    setScreen('portal/overview');
    setMatchdayIntent('next');
    setMatchLocked(false);
  }, [savedCareer]);

  const handleSaveExit = useCallback(() => {
    if (career) {
      saveCareer(career);
      setSavedCareer(career);
    }
    setCareer(null);
    setScreen('portal/overview');
    setMatchLocked(false);
    setMatchdayIntent('next');
  }, [career]);

  const navigate = useCallback(
    (next: ScreenId) => {
      if (matchLocked && next !== screen) return;
      if (next === screen) return;
      if (next === 'matchday') setMatchdayIntent('next');
      setScreen(next);
    },
    [matchLocked, screen],
  );

  const navigatePage = useCallback((page: PageId) => navigate(PAGE_TO_SCREEN[page]), [navigate]);

  const openLastMatch = useCallback(() => {
    if (matchLocked) return;
    setMatchdayIntent('last');
    setScreen('matchday');
  }, [matchLocked]);

  const handleToggleBookmark = useCallback((id: ScreenId) => {
    if (SCREEN_MAP[id].area === 'matchday') return;
    setPrefs((prev) => ({
      ...prev,
      bookmarks: prev.bookmarks.includes(id)
        ? prev.bookmarks.filter((item) => item !== id)
        : [...prev.bookmarks, id],
    }));
  }, []);

  const handleTileChange = useCallback((tiles: TilePrefs) => {
    setPrefs((prev) => ({ ...prev, tiles }));
  }, []);

  const handleReorderBookmarks = useCallback((bookmarks: ScreenId[]) => {
    setPrefs((prev) => ({ ...prev, bookmarks }));
  }, []);

  const openPrefs = useCallback((tab: 'display' | 'shortcuts' | 'bookmarks' = 'display') => {
    setPrefsTab(tab);
    setPrefsOpen(true);
  }, []);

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

  const handleControlAutoPick = useCallback(() => {
    setCareer((prev) => (prev ? autoPickUserLineup(prev) : prev));
    notify('Best XI selected.', 'success');
  }, [notify]);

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
    if (careerRef.current && worldCupPending(careerRef.current)) {
      notify('Your World Cup is still in progress. Finish it from the International screen before starting the next season.', 'error');
      return;
    }
    setCareer((prev) => (prev ? startNextSeason(prev) : prev));
    setMatchdayIntent('next');
  }, [notify]);

  const handleIntlChange = useCallback(
    (next: Career, toast?: string, tone: ToastTone = 'success') => {
      setCareer(next);
      if (toast) notify(toast, tone);
    },
    [notify],
  );

  const handleDraftExit = useCallback(() => {
    setDraftOpen(false);
    setMatchLocked(false);
    setHasDraft(hasSavedDraft());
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

  // Global keyboard shortcuts. They stay quiet while typing or while Preferences is open.
  useEffect(() => {
    if (!career || prefsOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return;
      }
      const key = shortcutFromEvent(event);
      if (!key) return;
      const actions = Object.keys(prefs.shortcuts) as ShortcutActionId[];
      const action = actions.find((id) => prefs.shortcuts[id].toLowerCase() === key.toLowerCase());
      if (!action) return;
      if (action === 'preferences') {
        event.preventDefault();
        openPrefs('display');
        return;
      }
      if (matchLocked) return;
      event.preventDefault();
      if (action === 'messages') navigate('portal/messages');
      else if (action === 'matchday') navigate('matchday');
      else if (isAreaId(action)) navigate(prefs.landing[action]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [career, prefsOpen, prefs.shortcuts, prefs.landing, matchLocked, navigate, openPrefs]);

  // Toasts also show on the title screen, where the saved career can be refreshed by live data.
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
        {draftOpen ? (
          <DraftPage onExit={handleDraftExit} onLock={setMatchLocked} />
        ) : (
          <TitlePage
            savedCareer={savedCareer}
            onStart={handleStart}
            onContinue={handleContinue}
            onOpenDraft={() => setDraftOpen(true)}
            hasDraft={hasDraft}
          />
        )}
        {toastStack}
      </>
    );
  }

  const unreadCount = career.inbox.filter((m) => !m.read).length;

  return (
    <>
      <AppShell
        career={career}
        screen={screen}
        unreadCount={unreadCount}
        matchLocked={matchLocked}
        prefs={prefs}
        onNavigate={navigate}
        onSaveExit={handleSaveExit}
        onOpenPrefs={() => openPrefs('display')}
        onEditBookmarks={() => openPrefs('bookmarks')}
        onToggleBookmark={handleToggleBookmark}
        onReorderBookmarks={handleReorderBookmarks}
        controlPanel={
          <ControlPanel
            career={career}
            screen={screen}
            unreadCount={unreadCount}
            onNavigate={navigate}
            onAutoPick={handleControlAutoPick}
            onReadAll={handleReadAll}
          />
        }
      >
        {screen === 'portal/overview' && (
          <HomePage
            career={career}
            onNavigate={navigatePage}
            onOpenInbox={() => navigate('portal/messages')}
            onOpenLastMatch={openLastMatch}
            tiles={prefs.tiles}
            onTileChange={handleTileChange}
          />
        )}
        {screen === 'portal/messages' && (
          <MessagesPage messages={career.inbox} onRead={handleRead} onNavigate={navigatePage} />
        )}
        {(screen === 'squad/first-team' || screen === 'squad/shortlist' || screen === 'squad/expiring') && (
          <SquadPage
            key={screen}
            view={screen === 'squad/first-team' ? 'all' : screen === 'squad/shortlist' ? 'shortlist' : 'expiring'}
            career={career}
            onRenew={handleRenew}
            onSell={handleSell}
            onCaptain={handleCaptain}
            onShortlist={handleShortlist}
            notify={notify}
          />
        )}
        {(screen === 'tactics/board' || screen === 'tactics/selector') && (
          <TacticsPage
            view={screen === 'tactics/selector' ? 'selector' : 'board'}
            career={career}
            onFormation={handleFormation}
            onSwap={handleSwap}
            onAssign={handleAssign}
            onInstructions={handleInstructions}
            notify={notify}
          />
        )}
        {(screen === 'recruitment/market' || screen === 'recruitment/shortlist' || screen === 'recruitment/free-agents') && (
          <TransfersPage
            tab={screen === 'recruitment/market' ? 'market' : screen === 'recruitment/shortlist' ? 'shortlist' : 'agents'}
            onTabChange={(tab) =>
              navigate(
                tab === 'market'
                  ? 'recruitment/market'
                  : tab === 'shortlist'
                    ? 'recruitment/shortlist'
                    : 'recruitment/free-agents',
              )
            }
            career={career}
            onSign={handleSign}
            onToggleShortlist={handleShortlist}
            notify={notify}
          />
        )}
        {screen === 'recruitment/scouting' && (
          <ScoutingPage career={career} onAssign={handleAssignScout} onRecall={handleRecallScout} notify={notify} />
        )}
        {(screen === 'training/planner' || screen === 'training/development') && (
          <TrainingPage
            view={screen === 'training/development' ? 'development' : 'planner'}
            career={career}
            onUpdateDay={handleUpdateDay}
            notify={notify}
          />
        )}
        {screen === 'club/office' && <ClubPage career={career} onUpgrade={handleUpgrade} notify={notify} />}
        {screen === 'club/competitions' && (
          <SeasonPage career={career} onStartNextSeason={handleStartNextSeason} onOpenWorldCup={() => navigate('international/world-cup')} notify={notify} />
        )}
        {screen === 'club/licensing' && <LicensingPage />}
        {(screen === 'international/team' || screen === 'international/training' || screen === 'international/world-cup') && (
          <InternationalPage
            key={screen}
            view={screen === 'international/team' ? 'team' : screen === 'international/training' ? 'training' : 'world-cup'}
            career={career}
            onChange={handleIntlChange}
            notify={notify}
            onLock={setMatchLocked}
          />
        )}
        {screen === 'matchday' && (
          <MatchdayPage
            career={career}
            intent={matchdayIntent}
            onComplete={handleComplete}
            onLock={setMatchLocked}
            onNavigate={navigatePage}
          />
        )}
      </AppShell>

      <PreferencesDialog
        open={prefsOpen}
        prefs={prefs}
        initialTab={prefsTab}
        onChange={setPrefs}
        onClose={() => setPrefsOpen(false)}
      />

      {toastStack}
    </>
  );
}
