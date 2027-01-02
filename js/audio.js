/* Golden Goal — synthesized sound effects and crowd ambience (WebAudio, no files). */
import { clamp } from './util.js';
import { PITCH as P } from './config.js';

export function createAudio() {
  let ac = null;
  let master = null;
  let crowdGain = null;
  let crowdBand = null;
  let noiseBuf = null;
  let muted = false;

  function makeNoise() {
    const len = ac.sampleRate * 2;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.06 * white) / 1.06;
      data[i] = white * 0.55 + last * 2.2;
    }
    return buf;
  }

  function init() {
    if (ac) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.8;
      master.connect(ac.destination);
      noiseBuf = makeNoise();

      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 430;
      lp.Q.value = 0.4;
      crowdGain = ac.createGain();
      crowdGain.gain.value = 0.05;
      src.connect(lp).connect(crowdGain).connect(master);
      src.start();

      const src2 = ac.createBufferSource();
      src2.buffer = noiseBuf;
      src2.loop = true;
      src2.playbackRate.value = 1.37;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1050;
      bp.Q.value = 0.7;
      crowdBand = ac.createGain();
      crowdBand.gain.value = 0.012;
      src2.connect(bp).connect(crowdBand).connect(master);
      src2.start();
    } catch (err) {
      ac = null;
    }
  }

  function unlock() {
    init();
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  }

  function setMuted(v) {
    muted = !!v;
    if (master && ac) {
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setTargetAtTime(muted ? 0 : 0.8, ac.currentTime, 0.03);
    }
  }

  function tone(f0, f1, dur, type = 'sine', gain = 0.3, delay = 0) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + delay;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.02, dur * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    } catch (err) { /* ignore audio errors */ }
  }

  function noise(dur, type, freq, q, gain, delay = 0) {
    if (!ac || muted) return;
    try {
      const t0 = ac.currentTime + delay;
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const f = ac.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(0.025, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f).connect(g).connect(master);
      src.start(t0, Math.random() * 1.5);
      src.stop(t0 + dur + 0.05);
    } catch (err) { /* ignore audio errors */ }
  }

  let swellUntil = 0;

  function crowdSwell(amount, dur = 1.6) {
    if (!ac || !crowdGain) return;
    const t = ac.currentTime;
    const base = 0.05;
    swellUntil = t + dur;
    try {
      crowdGain.gain.cancelScheduledValues(t);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
      crowdGain.gain.linearRampToValueAtTime(base + amount, t + 0.12);
      crowdGain.gain.linearRampToValueAtTime(base, t + dur);
      if (crowdBand) {
        crowdBand.gain.cancelScheduledValues(t);
        crowdBand.gain.setValueAtTime(crowdBand.gain.value, t);
        crowdBand.gain.linearRampToValueAtTime(0.012 + amount * 0.34, t + 0.1);
        crowdBand.gain.linearRampToValueAtTime(0.012, t + dur);
      }
    } catch (err) { /* ignore */ }
  }

  function whistle(dur = 0.14, gain = 0.13, delay = 0) {
    tone(2450, 2380, dur, 'triangle', gain, delay);
    tone(3080, 2960, dur, 'sine', gain * 0.6, delay);
    noise(dur, 'bandpass', 2800, 3, gain * 0.5, delay);
  }

  const sfx = {
    pass() { tone(190, 95, 0.07, 'sine', 0.32); noise(0.05, 'lowpass', 900, 0.6, 0.16); },
    shot(power = 0.6) { tone(155, 55, 0.14, 'triangle', 0.42 + power * 0.25); noise(0.09, 'bandpass', 800, 0.8, 0.28 + power * 0.14); },
    bounce(power = 0.4) { tone(120, 70, 0.07, 'sine', 0.2 + power * 0.2); noise(0.04, 'lowpass', 600, 0.5, 0.12); },
    post() { tone(760, 700, 0.32, 'triangle', 0.34); tone(1380, 1300, 0.2, 'sine', 0.16); },
    save(parry) { noise(0.09, 'bandpass', 1300, 0.8, parry ? 0.4 : 0.24); tone(130, 80, 0.09, 'sine', 0.26); },
    slide() { noise(0.15, 'lowpass', 620, 0.5, 0.3); },
    tackle() { noise(0.11, 'bandpass', 900, 0.6, 0.3); tone(170, 100, 0.06, 'sine', 0.2); },
    burst() { noise(0.09, 'bandpass', 1500, 0.7, 0.16); },
    click() { tone(660, 880, 0.05, 'sine', 0.12); },
    goal() {
      whistle(0.16, 0.14);
      [196, 246.9, 293.7].forEach((f, i) => tone(f, f, 0.85, 'sawtooth', 0.1, 0.04 + i * 0.01));
      noise(0.5, 'highpass', 1100, 0.4, 0.22, 0.02);
      crowdSwell(0.26, 2.2);
    },
    halftime() { whistle(0.16, 0.14); whistle(0.16, 0.14, 0.22); crowdSwell(0.06, 1.2); },
    fulltime() { whistle(0.6, 0.15); crowdSwell(0.14, 2.2); },
  };

  function handleEvents(evts, opts = {}) {
    if (!ac) return;
    const silent = opts.silent;
    for (const e of evts) {
      switch (e.type) {
        case 'kickoff': if (!silent) { whistle(0.09, 0.09); crowdSwell(0.04, 0.9); } break;
        case 'pass': if (!silent) sfx.pass(); break;
        case 'shot': if (!silent) sfx.shot(e.power); break;
        case 'bounce': if (!silent) sfx.bounce(e.power); break;
        case 'post': case 'bar': if (!silent) sfx.post(); break;
        case 'save': if (!silent) sfx.save(e.parry); break;
        case 'slide': if (!silent) sfx.slide(); break;
        case 'tackle': if (!silent) sfx.tackle(); break;
        case 'burst': if (!silent) sfx.burst(); break;
        case 'foul': if (!silent) { whistle(0.12, 0.1); crowdSwell(0.035, 0.9); } break;
        case 'offside': if (!silent) { whistle(0.11, 0.09); } break;
        case 'restart':
          if (!silent && (e.reason === 'foul' || e.reason === 'offside')) whistle(0.09, 0.07);
          break;
        case 'penalty': if (!silent) { whistle(0.14, 0.11); crowdSwell(0.08, 1.4); } break;
        case 'card': if (!silent) whistle(0.08, 0.06); break;
        case 'goal': if (!silent) sfx.goal(); break;
        case 'halftime': if (!silent) sfx.halftime(); break;
        case 'fulltime': if (!silent) sfx.fulltime(); break;
        default: break;
      }
    }
  }

  function update(state) {
    if (!ac || !crowdGain || muted) return;
    if (ac.currentTime < swellUntil) return; // let a goal or whistle swell play out
    // Crowd gets louder as the ball nears either goal.
    let ex = 0;
    if (state.phase === 'play') {
      const b = state.ball;
      const d = Math.min(Math.abs(b.x - P.x0), Math.abs(P.x1 - b.x));
      ex = clamp(1 - d / 460, 0, 1) * 0.05;
    }
    try {
      crowdGain.gain.setTargetAtTime(0.05 + ex, ac.currentTime, 0.4);
    } catch (err) { /* ignore */ }
  }

  return {
    unlock, setMuted, isMuted: () => muted, handleEvents, update, sfx,
    get ready() { return !!ac; },
  };
}
