import { useEffect, useRef } from 'react';
import { Camera, Pause, Volume2, VolumeX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TEAM_BY_ID } from '../../js/config.js';

/** Persistent touch controls. Kept in the DOM so the input module can bind to their ids. */
export function TouchControls() {
  return (
    <div className="touch-ui" aria-hidden="true">
      <div className="tjoy" id="tjoy"><div className="tjoy-knob" id="tjoy-knob" /></div>
      <div className="tbtns">
        <button id="tbtn-sprint" className="tbtn" type="button" tabIndex={-1}>Sprint</button>
        <button id="tbtn-slide" className="tbtn" type="button" tabIndex={-1}>Slide</button>
        <button id="tbtn-pass" className="tbtn" type="button" tabIndex={-1}>Pass</button>
        <button id="tbtn-through" className="tbtn" type="button" tabIndex={-1}>Thru</button>
        <button id="tbtn-run" className="tbtn" type="button" tabIndex={-1}>Run</button>
        <button id="tbtn-shoot" className="tbtn" type="button" tabIndex={-1}>Shoot</button>
      </div>
      <div className="rotate-hint">Rotate your phone for a wider pitch</div>
    </div>
  );
}

export function MatchHud({
  hud,
  meta,
  banner,
  toast,
  cardPop,
  cameraName,
  muted,
  controller,
  onPause,
  onCamera,
  onMute,
}: {
  hud: any;
  meta: any;
  banner: any;
  toast: any;
  cardPop: any;
  cameraName: string;
  muted: boolean;
  controller: any;
  onPause: () => void;
  onCamera: () => void;
  onMute: () => void;
}) {
  const faceRef = useRef<HTMLCanvasElement>(null);
  const userKey = hud?.user?.key || '';

  useEffect(() => {
    if (controller && faceRef.current && userKey) {
      controller.drawPortrait(faceRef.current);
    }
  }, [userKey, controller]);

  const fallbackTeams = meta
    ? [TEAM_BY_ID[meta.homeId], TEAM_BY_ID[meta.awayId]].filter(Boolean).map((t: any) => ({
      short: t.short, primary: t.primary, secondary: t.secondary,
    }))
    : [];
  const teams = hud?.teams || fallbackTeams;
  const home = teams[0] || { short: 'HOM', primary: '#f5f6f2' };
  const away = teams[1] || { short: 'AWY', primary: '#8ea0b8' };
  const userTeamId = meta ? (meta.userTeam === 0 ? meta.homeId : meta.awayId) : null;
  const clubColor = (userTeamId && TEAM_BY_ID[userTeamId]?.primary) || '#10241c';
  const score = hud?.score || [0, 0];
  const p0 = hud?.possession ?? 50;
  const charge = hud?.charge || 0;
  const chargePct = Math.round(charge * 100);
  const user = hud?.user;
  const staminaPct = user ? Math.round(user.stamina * 100) : 100;

  return (
    <div className="match-hud">
      <div id="mh-reticle" className="mh-reticle" aria-hidden="true" />
      <div className="mh-top">
        <div className="mh-score" aria-live="off" style={{ '--mh-home': home.primary, '--mh-away': away.primary } as React.CSSProperties}>
          <div className="mh-score-main">
            <div className="mh-team home">
              <span className="mh-team-code">{home.short}</span>
              <span className="mh-team-strip" style={{ background: home.primary }} />
            </div>
            <div className="mh-mid">
              <div className="mh-goals" aria-label={`Score ${score[0]} to ${score[1]}`}>
                <span>{score[0]}</span><i>–</i><span>{score[1]}</span>
              </div>
              <div className="mh-clock">
                <b>{hud?.clock || '0:00'}</b>
                <small>{hud?.half === 2 ? '2nd half' : '1st half'}</small>
              </div>
            </div>
            <div className="mh-team away">
              <span className="mh-team-strip" style={{ background: away.primary }} />
              <span className="mh-team-code">{away.short}</span>
            </div>
          </div>
          <div className="mh-poss" aria-hidden="true">
            <i className="home" style={{ width: `${p0}%` }} />
            <i className="away" style={{ width: `${100 - p0}%` }} />
          </div>
          <span className="sr-only">Possession {p0}% – {100 - p0}%</span>
        </div>
      </div>

      <div className="mh-tools">
        <button
          type="button"
          className="mh-icon-btn"
          onClick={onCamera}
          title={`Camera: ${cameraName} (V)`}
          aria-label={`Change camera view. Current: ${cameraName}`}
        >
          <Camera className="size-4" />
          <span className="cam-label">{cameraName}</span>
        </button>
        <button
          type="button"
          className={cn('mh-icon-btn', muted && 'is-muted')}
          onClick={onMute}
          title="Sound (M)"
          aria-label={muted ? 'Turn sound on' : 'Mute sound'}
        >
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
        <button type="button" className="mh-icon-btn" onClick={onPause} title="Pause (P)" aria-label="Pause match">
          <Pause className="size-4" />
        </button>
      </div>

      {user ? (
        <div className="mh-player" style={{ '--mh-club': clubColor } as React.CSSProperties}>
          <span className="mh-face-wrap">
            <canvas ref={faceRef} id="pc-face" className="mh-face" width={96} height={96} aria-hidden="true" />
            {user.photo ? (
              <img
                src={user.photo}
                alt=""
                aria-hidden="true"
                className="mh-face-img"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            ) : null}
          </span>
          <span className="mh-num">{user.number}</span>
          <div className="mh-info">
            <strong>{user.name}</strong>
            <small>{user.role}</small>
          </div>
          <div
            className="mh-stamina"
            role="progressbar"
            aria-label="Stamina"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={staminaPct}
          >
            <i className={user.stamina < 0.3 ? 'low' : ''} style={{ width: `${staminaPct}%` }} />
          </div>
        </div>
      ) : null}

      <div className={cn('mh-power', hud?.charging && 'is-on')} aria-hidden={!hud?.charging}>
        <div className="mh-power-label">
          <span>{hud?.chargeLabel || 'Shot power'}</span>
          <span>{chargePct}%</span>
        </div>
        <div className="mh-power-track">
          <div className="mh-power-fill" style={{ width: `${chargePct}%` }} />
        </div>
      </div>

      {banner ? (
        <div
          key={banner.id}
          className={cn('mh-banner', banner.own && 'is-own')}
          style={{ '--mh-banner-color': banner.color || '#10241c' } as React.CSSProperties}
          role="status"
        >
          <span className="mh-banner-kicker">{banner.kicker}</span>
          <strong>{banner.title}</strong>
          <span className="mh-banner-sub">{banner.sub}</span>
        </div>
      ) : null}

      {cardPop ? (
        <div key={cardPop.id} className={cn('mh-card-pop', cardPop.red && 'is-red')} role="status">
          <span className="mh-card-shape" aria-hidden="true" />
          <div className="mh-card-text">
            <strong>{cardPop.title}</strong>
            <span>{cardPop.player}</span>
          </div>
        </div>
      ) : null}

      <div className={cn('mh-toast', toast && 'is-show')} role="status">{toast?.text || ''}</div>
    </div>
  );
}
