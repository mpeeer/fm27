import { useEffect, useReducer, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Toaster } from '@/components/ui/sonner';
import { createGameController, summarizeMatch } from '@/game/controller';
import { TitlePage } from '@/pages/TitlePage';
import { CreateCareerPage } from '@/pages/CreateCareerPage';
import { HubPage } from '@/pages/HubPage';
import { SquadPage } from '@/pages/SquadPage';
import { TransfersPage } from '@/pages/TransfersPage';
import { FixturesPage } from '@/pages/FixturesPage';
import { TablePage } from '@/pages/TablePage';
import { LicensingPage } from '@/pages/LicensingPage';
import { CareerShell, type CareerPage } from '@/components/CareerShell';
import { MatchHud, TouchControls } from '@/components/MatchHud';
import { FullTimeDialog, HalfTimeDialog, PauseDialog } from '@/components/MatchDialogs';
import { SeasonReviewDialog, SimConfirmDialog, SimResultDialog } from '@/components/CareerDialogs';
import {
  applyUserMatchResult, createCareer, getUserFixture, loadCareer, saveCareer, seasonLabel,
  simulateUserMatch, startNextSeason, syncEngineRosters, teamName, HALF_OPTIONS,
} from '../js/career.js';

type Screen = 'title' | 'create' | 'career' | 'match';
type Overlay = null | 'pause' | 'half' | 'full';

const RESTART_LABEL: Record<string, string> = {
  throw: 'Throw-in', corner: 'Corner kick', goalkick: 'Goal kick', freekick: 'Free kick',
};
const PAUSABLE = ['play', 'kickoff', 'goal', 'restart', 'penalty'];

function shortName(name: string) {
  const parts = String(name || '').split(' ');
  return parts.length > 1 ? `${parts[0][0]}. ${parts[parts.length - 1]}` : name;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<any>(null);
  const careerRef = useRef<any>(undefined);
  if (careerRef.current === undefined) careerRef.current = loadCareer();
  const [, bump] = useReducer((x: number) => x + 1, 0);

  const [screen, setScreenState] = useState<Screen>('title');
  const screenRef = useRef<Screen>('title');
  const [page, setPage] = useState<CareerPage>('hub');
  const [overlay, setOverlayState] = useState<Overlay>(null);
  const overlayRef = useRef<Overlay>(null);
  const [meta, setMetaState] = useState<any>(null);
  const metaRef = useRef<any>(null);
  const [hud, setHudState] = useState<any>(null);
  const hudRef = useRef<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const [pauseScore, setPauseScore] = useState<number[]>([0, 0]);
  const [banner, setBanner] = useState<any>(null);
  const [toastMsg, setToastMsg] = useState<any>(null);
  const [cardPop, setCardPop] = useState<any>(null);
  const [cameraName, setCameraName] = useState('Broadcast');
  const [muted, setMuted] = useState(false);
  const [webglOk, setWebglOk] = useState(true);
  const [simTarget, setSimTarget] = useState<any>(null);
  const [simResult, setSimResult] = useState<any>(null);
  const [reviewOpen, setReviewOpen] = useState(false);

  const handlersRef = useRef<any>({});
  const bannerTimer = useRef<any>(0);
  const toastTimer = useRef<any>(0);
  const cardTimer = useRef<any>(0);
  const secondHalfKick = useRef(false);
  const goalKickoff = useRef(false);

  const goScreen = (next: Screen) => {
    screenRef.current = next;
    setScreenState(next);
  };
  const setOverlay = (next: Overlay) => {
    overlayRef.current = next;
    setOverlayState(next);
  };
  const setMeta = (next: any) => {
    metaRef.current = next;
    setMetaState(next);
  };

  const clearFxTimers = () => {
    clearTimeout(bannerTimer.current);
    clearTimeout(toastTimer.current);
    clearTimeout(cardTimer.current);
  };
  const clearHudFx = () => {
    clearFxTimers();
    setBanner(null);
    setToastMsg(null);
    setCardPop(null);
  };
  const showMatchToast = (text: string, ms = 950) => {
    setToastMsg({ text, id: Date.now() + Math.random() });
    clearTimeout(toastTimer.current);
    if (ms > 0) toastTimer.current = setTimeout(() => setToastMsg(null), ms);
  };

  /* ---------------- Engine events → match UI ---------------- */
  const onEngineEvents = (evts: any[], state: any, isMatch: boolean) => {
    if (!isMatch) return;
    for (const e of evts) {
      if (e.type === 'goal') {
        goalKickoff.current = true;
        const team = state.teams[e.team];
        const assist = e.assist ? `, assist ${shortName(e.assist)}` : '';
        setBanner({
          id: Date.now() + Math.random(),
          kicker: e.own ? 'Own goal' : 'Goal',
          title: team.name,
          sub: `${e.scorer}${e.own ? ' (own goal)' : ''}, ${e.minute}'${assist}`,
          own: !!e.own,
          color: team.primary,
        });
        clearTimeout(bannerTimer.current);
        bannerTimer.current = setTimeout(() => setBanner(null), 2600);
      } else if (e.type === 'kickoff') {
        clearTimeout(cardTimer.current);
        setCardPop(null);
        if (goalKickoff.current) {
          // The engine re-kicks off after every goal; the goal banner already tells the story.
          goalKickoff.current = false;
          continue;
        }
        const label = secondHalfKick.current ? 'Second half' : 'Kick off';
        secondHalfKick.current = false;
        showMatchToast(label, 1100);
      } else if (e.type === 'card') {
        setCardPop({
          id: Date.now() + Math.random(),
          red: e.card === 'red',
          title: e.card === 'red'
            ? (e.reason === 'second yellow' ? 'Second yellow, red card' : 'Red card')
            : 'Yellow card',
          player: `${e.player}, ${state.teams[e.team].name}`,
        });
        clearTimeout(cardTimer.current);
        cardTimer.current = setTimeout(() => setCardPop(null), 2400);
      } else if (e.type === 'penalty') {
        showMatchToast('Penalty', 1600);
      } else if (e.type === 'run') {
        showMatchToast(`${shortName(e.name)} makes a run`, 950);
      } else if (e.type === 'restart') {
        let msg = RESTART_LABEL[e.restart] || 'Restart';
        if (e.reason === 'offside') msg = 'Offside';
        else if (e.reason === 'foul') msg = 'Foul';
        showMatchToast(msg, e.reason === 'throw' ? 850 : 1200);
      } else if (e.type === 'halftime') {
        clearFxTimers();
        setBanner(null);
        setToastMsg(null);
        setCardPop(null);
        setSummary(summarizeMatch(state, metaRef.current || {}));
        setOverlay('half');
      } else if (e.type === 'fulltime') {
        clearFxTimers();
        setBanner(null);
        setToastMsg(null);
        setCardPop(null);
        setSummary(summarizeMatch(state, metaRef.current || {}));
        controllerRef.current?.setPaused(true);
        setOverlay('full');
      }
    }
  };

  /* ---------------- Match controls ---------------- */
  const resumeMatch = () => {
    const c = controllerRef.current;
    if (!c) return;
    c.setPaused(false);
    c.sfxClick();
    setOverlay(null);
  };

  const handlePauseRequest = () => {
    const c = controllerRef.current;
    if (!c || screenRef.current !== 'match' || !metaRef.current) return;
    const o = overlayRef.current;
    if (o === 'pause') { resumeMatch(); return; }
    if (o) return;
    const m = c.getMatch();
    if (!m || !PAUSABLE.includes(m.phase)) return;
    setPauseScore([...(hudRef.current?.score || m.score)]);
    c.setPaused(true);
    c.sfxClick();
    setOverlay('pause');
  };

  const restartMatchFromPause = () => {
    const c = controllerRef.current;
    if (!c) return;
    secondHalfKick.current = false;
    goalKickoff.current = false;
    clearHudFx();
    setSummary(null);
    c.setPaused(false);
    setOverlay(null);
    c.sfxClick();
    c.restartMatch();
  };

  const abandonMatch = () => {
    const c = controllerRef.current;
    c?.stopMatch();
    clearHudFx();
    setSummary(null);
    setHudState(null);
    hudRef.current = null;
    setOverlay(null);
    setMeta(null);
    goScreen('career');
    setPage('hub');
    toast('Match abandoned', { description: 'No result was recorded.' });
  };

  const startSecondHalf = () => {
    const c = controllerRef.current;
    if (!c) return;
    secondHalfKick.current = true;
    c.sfxClick();
    setOverlay(null);
    c.startSecondHalf();
  };

  const handleCameraCycle = () => {
    const c = controllerRef.current;
    if (!c) return;
    c.unlockAudio();
    const name = c.cycleCamera();
    if (name && name !== 'Unavailable') showMatchToast(`Camera: ${name}`, 900);
  };

  const handleCameraPick = (index: number) => {
    const c = controllerRef.current;
    if (!c) return;
    const ids = c.cameraIds();
    if (!ids[index]) return;
    const name = c.setCamera(ids[index]);
    if (name && name !== 'Unavailable') showMatchToast(`Camera: ${name}`, 900);
  };

  const toggleMute = () => {
    const c = controllerRef.current;
    if (!c) return;
    c.unlockAudio();
    c.toggleMute();
    c.sfxClick();
  };

  const handlePlay = (fixture: any) => {
    const c = controllerRef.current;
    const career = careerRef.current;
    if (!c || !career || !fixture) return;
    if (!c.available) {
      toast.error('WebGL 2 is not available in this browser.');
      return;
    }
    syncEngineRosters(career);
    const userTeam = fixture.homeId === career.clubId ? 0 : 1;
    const half = HALF_OPTIONS.find((h: any) => h.id === career.halfId) || HALF_OPTIONS[1];
    const nextMeta = {
      fixtureId: fixture.id, week: fixture.week, homeId: fixture.homeId, awayId: fixture.awayId, userTeam,
    };
    secondHalfKick.current = false;
    goalKickoff.current = false;
    clearHudFx();
    setSummary(null);
    setOverlay(null);
    setHudState(null);
    hudRef.current = null;
    setMeta(nextMeta);
    c.unlockAudio();
    c.startMatch({
      homeTeamId: fixture.homeId, awayTeamId: fixture.awayId, userTeam,
      halfLength: half.seconds, difficulty: career.difficulty,
      fixtureId: fixture.id, week: fixture.week,
    });
    goScreen('match');
  };

  const handleFullTimeContinue = () => {
    const c = controllerRef.current;
    const career = careerRef.current;
    const sum = summary;
    if (!c || !career || !sum) return;
    try {
      if (sum.fixtureId) {
        applyUserMatchResult(career, sum.fixtureId, {
          score: sum.score, goals: sum.goals, bookings: sum.bookings,
        });
      }
    } catch (err) {
      console.error('Golden Goal: could not store match result', err);
    }
    const reviewPending = !!career.reviewPending;
    const played = career.fixtures.find((f: any) => f.id === sum.fixtureId);
    c.stopMatch();
    c.sfxClick();
    clearHudFx();
    setOverlay(null);
    setSummary(null);
    setHudState(null);
    hudRef.current = null;
    setMeta(null);
    syncEngineRosters(career);
    bump();
    goScreen('career');
    setPage('hub');
    if (played) {
      toast(`${teamName(played.homeId)} ${played.homeGoals}–${played.awayGoals} ${teamName(played.awayId)}`, {
        description: reviewPending ? 'Season complete. Check the season review.' : `Matchday ${played.week} result added to the table.`,
      });
    }
    if (reviewPending) setReviewOpen(true);
  };

  /* ---------------- Career flow ---------------- */
  const handleContinue = () => {
    if (!careerRef.current) return;
    goScreen('career');
    setPage('hub');
    if (careerRef.current.reviewPending) setReviewOpen(true);
  };

  const handleCreate = (opts: any) => {
    const career = createCareer(opts);
    careerRef.current = career;
    saveCareer(career);
    syncEngineRosters(career);
    bump();
    setPage('hub');
    setReviewOpen(false);
    setSimResult(null);
    goScreen('career');
    toast.success(`${teamName(career.clubId)} career started`, {
      description: `${seasonLabel(career.season)} season. Objective: ${career.objective.label}`,
    });
  };

  const handleCareerChanged = () => {
    syncEngineRosters(careerRef.current);
    bump();
  };

  const handleExitToTitle = () => {
    if (careerRef.current) saveCareer(careerRef.current);
    setPage('hub');
    setReviewOpen(false);
    goScreen('title');
    bump();
  };

  const handleSimConfirm = () => {
    const career = careerRef.current;
    if (!career) return;
    let fixture: any = null;
    try {
      fixture = simulateUserMatch(career);
    } catch (err) {
      console.error('Golden Goal: simulation failed', err);
      toast.error('The match could not be simulated.');
    }
    setSimTarget(null);
    if (!fixture) return;
    bump();
    setSimResult({ fixture: { ...fixture }, reviewPending: !!career.reviewPending });
  };

  const handleSimResultContinue = () => {
    const pending = simResult?.reviewPending;
    setSimResult(null);
    if (pending) setReviewOpen(true);
  };

  const handleNextSeason = () => {
    const career = careerRef.current;
    if (!career || !career.seasonOver) return;
    try {
      startNextSeason(career);
    } catch (err: any) {
      toast.error(err?.message || 'The next season could not start.');
      return;
    }
    bump();
    setReviewOpen(false);
    setPage('hub');
    toast.success(`${seasonLabel(career.season)} season begins`, {
      description: `New objective: ${career.objective.label}`,
    });
  };

  /* ---------------- Controller setup ---------------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const c = createGameController(canvas, {
      onHud: (h: any) => { hudRef.current = h; setHudState(h); },
      onEvents: (evts: any[], state: any, isMatch: boolean) => handlersRef.current.onEvents?.(evts, state, isMatch),
      onPauseRequest: () => handlersRef.current.onPauseRequest?.(),
      onMute: (m: boolean) => setMuted(m),
      onCamera: (name: string) => setCameraName(name || 'Broadcast'),
    });
    controllerRef.current = c;
    setWebglOk(c.available);
    c.setBackgroundEnabled(true);
    return () => {
      c.destroy();
      controllerRef.current = null;
    };
  }, []);

  /* Keep the latest handlers available to the controller and debug hook. */
  handlersRef.current = {
    onEvents: onEngineEvents,
    onPauseRequest: handlePauseRequest,
    cycleCamera: handleCameraCycle,
    pickCamera: handleCameraPick,
    playNext: () => {
      const f = getUserFixture(careerRef.current);
      if (f) handlePlay(f);
    },
    simNext: () => {
      const f = getUserFixture(careerRef.current);
      if (f) setSimTarget(f);
    },
  };

  /* Screen side effects: attract backdrop, body classes. */
  useEffect(() => {
    const c = controllerRef.current;
    if (c) c.setBackgroundEnabled(screen === 'title');
    if (screen !== 'match') document.body.classList.remove('in-match');
  }, [screen]);

  useEffect(() => {
    const open = screen === 'match' && overlay !== null;
    document.body.classList.toggle('overlay-open', open);
    return () => { document.body.classList.remove('overlay-open'); };
  }, [screen, overlay]);

  /* Camera hotkeys: V cycles, 1–4 pick a view. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || screenRef.current !== 'match' || overlayRef.current) return;
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.code === 'KeyV') {
        e.preventDefault();
        handlersRef.current.cycleCamera?.();
      } else if (/^Digit[1-4]$/.test(e.code)) {
        e.preventDefault();
        handlersRef.current.pickCamera?.(Number(e.code.slice(5)) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* Auto-pause when the tab is hidden during live play. */
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && screenRef.current === 'match' && !overlayRef.current) {
        handlersRef.current.onPauseRequest?.();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  /* Debug hook for console tinkering and browser checks. */
  useEffect(() => {
    (window as any).__goldenGoal = {
      get match() { return controllerRef.current?.getMatch() || null; },
      get career() { return careerRef.current; },
      get paused() { return !!controllerRef.current?.paused; },
      get screen() { return screenRef.current; },
      get overlay() { return overlayRef.current; },
      get controller() { return controllerRef.current; },
      get aim() { return controllerRef.current?.getAim?.() || null; },
      pointerToPitch: (x: number, y: number) => controllerRef.current?.pointerToPitch?.(x, y) || null,
      camera: {
        cycle: (dir = 1) => controllerRef.current?.cycleCamera(dir),
        set: (mode: string) => controllerRef.current?.setCamera(mode),
        name: () => controllerRef.current?.getCameraName(),
        mode: () => controllerRef.current?.getCameraMode?.() ?? null,
        ids: () => controllerRef.current?.cameraIds() || [],
        modes: () => (controllerRef.current ? controllerRef.current.cameraIds() : []),
      },
      playNext: () => handlersRef.current.playNext?.(),
      simNext: () => handlersRef.current.simNext?.(),
      handlers: handlersRef,
    };
    return () => { delete (window as any).__goldenGoal; };
  }, []);

  const career = careerRef.current;

  return (
    <>
      <canvas id="game" ref={canvasRef} aria-label="Golden Goal 3D football pitch" />

      {screen === 'title' ? (
        <TitlePage
          savedCareer={career}
          webglOk={webglOk}
          onContinue={handleContinue}
          onNewCareer={() => goScreen('create')}
        />
      ) : null}

      {screen === 'create' ? (
        <CreateCareerPage onBack={() => goScreen('title')} onCreate={handleCreate} />
      ) : null}

      {screen === 'career' && career ? (
        <div className="app-layer">
          <CareerShell career={career} page={page} onPageChange={setPage} onExit={handleExitToTitle}>
            {page === 'hub' ? (
              <HubPage
                career={career}
                webglOk={webglOk}
                onPlay={handlePlay}
                onSim={(fixture) => setSimTarget(fixture)}
                onOpenReview={() => setReviewOpen(true)}
                onNavigate={setPage}
              />
            ) : null}
            {page === 'squad' ? <SquadPage career={career} onChanged={handleCareerChanged} /> : null}
            {page === 'transfers' ? <TransfersPage career={career} onChanged={handleCareerChanged} /> : null}
            {page === 'fixtures' ? <FixturesPage career={career} /> : null}
            {page === 'table' ? <TablePage career={career} /> : null}
            {page === 'licensing' ? <LicensingPage /> : null}
          </CareerShell>
        </div>
      ) : null}

      {screen === 'match' && meta ? (
        <MatchHud
          hud={hud}
          meta={meta}
          banner={banner}
          toast={toastMsg}
          cardPop={cardPop}
          cameraName={cameraName}
          muted={muted}
          controller={controllerRef.current}
          onPause={handlePauseRequest}
          onCamera={handleCameraCycle}
          onMute={toggleMute}
        />
      ) : null}

      <TouchControls />

      <PauseDialog
        open={screen === 'match' && overlay === 'pause'}
        meta={meta}
        score={pauseScore}
        onResume={resumeMatch}
        onRestart={restartMatchFromPause}
        onQuit={abandonMatch}
      />
      <HalfTimeDialog
        open={screen === 'match' && overlay === 'half'}
        summary={summary}
        onStartSecondHalf={startSecondHalf}
        onQuit={abandonMatch}
      />
      <FullTimeDialog
        open={screen === 'match' && overlay === 'full'}
        summary={summary}
        onContinue={handleFullTimeContinue}
      />

      <SimConfirmDialog
        fixture={simTarget}
        open={!!simTarget}
        onCancel={() => setSimTarget(null)}
        onConfirm={handleSimConfirm}
      />
      <SimResultDialog result={simResult} onContinue={handleSimResultContinue} />
      {career ? (
        <SeasonReviewDialog
          career={career}
          open={reviewOpen && !!career.review}
          onOpenChange={setReviewOpen}
          onNextSeason={handleNextSeason}
        />
      ) : null}

      <Toaster
        theme="light"
        position="top-center"
        toastOptions={{
          style: {
            background: '#f5f6f2',
            border: '1.5px solid #10241c',
            color: '#10241c',
            borderRadius: '14px',
            boxShadow: '4px 4px 0 rgba(16, 36, 28, 0.2)',
          },
          classNames: { description: 'text-ink-soft' },
        }}
      />
    </>
  );
}
