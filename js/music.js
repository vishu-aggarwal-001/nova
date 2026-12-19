/* NOVA Radio: live generated music with Web Audio + local file library */

import { esc, icon, toast } from './ui.js';
import { loadJSON, saveJSON } from './store.js';

const RADIO_KEY = 'nova_radio_v1';

const STATIONS = [
  {
    id: 'lofi', name: 'Lo-Fi Orbit', tag: 'Chill beats', icon: 'music', c1: '#8b5cf6', c2: '#ec4899',
    desc: 'Dusty chords, lazy drums and a warm bass line. Great for homework, coding or slowing down.',
    bpm: 78, rootMidi: 45, chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-5, -2, 2, 5]],
    scale: [0, 3, 5, 7, 10, 12],
    pad: { wave: 'sine', level: 0.055, filter: 820, attack: 0.55 },
    bass: { wave: 'triangle', level: 0.17, steps: [0, 8, 14], cutoff: 420 },
    drums: { kick: [0, 8, 10], snare: [4, 12], hat: [2, 6, 10, 14], hatLevel: 0.032 },
    lead: { wave: 'triangle', chance: 0.22, level: 0.065 },
    delay: 0.26, delayMix: 0.3, rain: 0,
  },
  {
    id: 'synthwave', name: 'Synthwave Drive', tag: 'Neon night', icon: 'bolt', c1: '#f43f5e', c2: '#8b5cf6',
    desc: 'Pulsing bass, a four-on-the-floor kick and bright arpeggios. Built for late-night focus.',
    bpm: 104, rootMidi: 41, chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]],
    scale: [0, 3, 5, 7, 10, 12],
    pad: { wave: 'sawtooth', level: 0.03, filter: 720, attack: 0.14 },
    bass: { wave: 'sawtooth', level: 0.115, steps: [0, 2, 4, 6, 8, 10, 12, 14], cutoff: 520 },
    drums: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [1, 3, 5, 7, 9, 11, 13, 15], hatLevel: 0.018 },
    lead: { wave: 'square', chance: 0.34, level: 0.045 },
    delay: 0.335, delayMix: 0.28, rain: 0,
  },
  {
    id: 'focus', name: 'Deep Focus', tag: 'Ambient study', icon: 'brain', c1: '#0ea5e9', c2: '#22d3ee',
    desc: 'Slow, spacious pads with sparse bells. Background music that stays out of your way.',
    bpm: 58, rootMidi: 40, chords: [[0, 7, 12, 16], [-5, 2, 7, 14], [-7, 0, 5, 12], [-3, 4, 9, 16]],
    scale: [0, 2, 4, 7, 9, 12],
    pad: { wave: 'triangle', level: 0.06, filter: 1100, attack: 1.2 },
    bass: { wave: 'sine', level: 0.12, steps: [0], cutoff: 300 },
    drums: { kick: [0], snare: [], hat: [], hatLevel: 0 },
    lead: { wave: 'sine', chance: 0.14, level: 0.06 },
    delay: 0.42, delayMix: 0.4, rain: 0,
  },
  {
    id: 'rainy', name: 'Rainy Night', tag: 'Rain + keys', icon: 'sparkles', c1: '#3b82f6', c2: '#64748b',
    desc: 'Soft rain noise with gentle keys and a slow beat. Like a window seat on a stormy evening.',
    bpm: 66, rootMidi: 43, chords: [[0, 3, 7, 10], [-2, 2, 5, 9], [3, 7, 10, 14], [-5, -2, 2, 5]],
    scale: [0, 3, 5, 7, 10, 12],
    pad: { wave: 'sine', level: 0.045, filter: 640, attack: 0.8 },
    bass: { wave: 'sine', level: 0.14, steps: [0, 10], cutoff: 320 },
    drums: { kick: [0, 10], snare: [], hat: [6, 14], hatLevel: 0.016 },
    lead: { wave: 'sine', chance: 0.17, level: 0.075 },
    delay: 0.36, delayMix: 0.44, rain: 0.035,
  },
];

let root = null;
let ctx = null, master = null, analyser = null, leadBus = null, delayNode = null, noiseBuf = null, rainSrc = null, rainGain = null;
let timer = null, playing = false, currentId = 'lofi', volume = 0.7, step = 0, bar = 0, nextTime = 0, stationCfg = null;
let player = null, localFiles = [], localIndex = -1;
let vizRaf = 0;

const saved = loadJSON(RADIO_KEY, {});
if (saved && typeof saved === 'object') {
  if (STATIONS.some((s) => s.id === saved.station)) currentId = saved.station;
  if (typeof saved.volume === 'number') volume = Math.max(0, Math.min(1, saved.volume));
}

function persistRadio() {
  saveJSON(RADIO_KEY, { station: currentId, volume });
}

function station() {
  return STATIONS.find((s) => s.id === currentId) || STATIONS[0];
}

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = volume * 0.85;
  analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.82;
  master.connect(analyser);
  analyser.connect(ctx.destination);
  delayNode = ctx.createDelay(1.2);
  const fb = ctx.createGain();
  fb.gain.value = 0.3;
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  leadBus = ctx.createGain();
  leadBus.connect(master);
  leadBus.connect(delayNode);
  delayNode.connect(fb);
  fb.connect(delayNode);
  delayNode.connect(wet);
  wet.connect(master);
  const len = Math.floor(ctx.sampleRate * 2);
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

function mtof(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function note(freq, t, dur, opts = {}) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = opts.wave || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  const peak = opts.level ?? 0.1;
  const attack = opts.attack ?? 0.01;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (opts.filter) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(opts.filter, t);
    osc.connect(g);
    g.connect(f);
    f.connect(opts.bus || master);
  } else {
    osc.connect(g);
    g.connect(opts.bus || master);
  }
  osc.start(t);
  osc.stop(t + dur + 0.04);
}

function padNote(freq, t, barDur, cfg) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  const f = ctx.createBiquadFilter();
  osc.type = cfg.pad.wave;
  osc.frequency.setValueAtTime(freq, t);
  f.type = 'lowpass';
  f.frequency.setValueAtTime(cfg.pad.filter, t);
  constantPadEnvelope(g, t, barDur + 0.4, cfg.pad.level, cfg.pad.attack);
  osc.connect(g);
  g.connect(f);
  f.connect(master);
  osc.start(t);
  osc.stop(t + barDur + 0.55);
}

function constantPadEnvelope(g, t, dur, peak, attack) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + Math.max(attack + 0.05, dur * 0.74));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

function kick(t) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
  g.gain.setValueAtTime(0.8, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + 0.22);
}

function snare(t) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 1800;
  f.Q.value = 0.7;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.14, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t, Math.random());
  src.stop(t + 0.18);
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(190, t);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.06, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  o.connect(og);
  og.connect(master);
  o.start(t);
  o.stop(t + 0.1);
}

function hat(t, level) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 7000;
  const g = ctx.createGain();
  g.gain.setValueAtTime(level, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t, Math.random());
  src.stop(t + 0.06);
}

function startRain(level) {
  stopRain();
  if (!level) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 1500;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 350;
  rainGain = ctx.createGain();
  rainGain.gain.value = level;
  src.connect(hp);
  hp.connect(f);
  f.connect(rainGain);
  rainGain.connect(master);
  src.start();
  rainSrc = src;
}

function stopRain() {
  if (rainSrc) {
    try {
      rainSrc.stop();
      rainSrc.disconnect();
    } catch {}
    rainSrc = null;
  }
  if (rainGain) {
    try {
      rainGain.disconnect();
    } catch {}
    rainGain = null;
  }
}

function scheduleStep(s, barIdx, t) {
  const cfg = stationCfg;
  const chord = cfg.chords[barIdx % cfg.chords.length];
  const rootMidi = cfg.rootMidi;
  const stepDur = 60 / cfg.bpm / 4;
  const barDur = stepDur * 16;
  if (s === 0) {
    for (let i = 0; i < chord.length; i++) {
      padNote(mtof(rootMidi + 12 + chord[i]), t, barDur, cfg);
    }
  }
  if (cfg.bass.steps.includes(s)) {
    note(mtof(rootMidi + chord[0]), t, stepDur * 1.9, {
      wave: cfg.bass.wave,
      level: cfg.bass.level,
      filter: cfg.bass.cutoff,
      attack: 0.02,
    });
  }
  if (cfg.drums.kick.includes(s)) kick(t);
  if (cfg.drums.snare.includes(s)) snare(t);
  if (cfg.drums.hat.includes(s)) hat(t, cfg.drums.hatLevel || 0.025);
  if (Math.random() < cfg.lead.chance) {
    const deg = cfg.scale[Math.floor(Math.random() * cfg.scale.length)];
    const octave = Math.random() < 0.3 ? 12 : 0;
    const dur = stepDur * (Math.random() < 0.3 ? 3 : 2);
    note(mtof(rootMidi + 24 + deg + octave), t, dur, {
      wave: cfg.lead.wave,
      level: cfg.lead.level,
      bus: leadBus,
      attack: 0.012,
    });
  }
}

function scheduler() {
  if (!ctx || !playing || !stationCfg) return;
  const stepDur = 60 / stationCfg.bpm / 4;
  if (nextTime < ctx.currentTime - 0.5) nextTime = ctx.currentTime + 0.05;
  while (nextTime < ctx.currentTime + 0.15) {
    if (step === 0) {
      stationCfg = station();
      if (delayNode) delayNode.delayTime.setTargetAtTime(stationCfg.delay, ctx.currentTime, 0.05);
    }
    try {
      scheduleStep(step, bar, nextTime);
    } catch (err) {
      console.error('[nova radio]', err);
    }
    nextTime += stepDur;
    step++;
    if (step >= 16) {
      step = 0;
      bar++;
    }
  }
}

function playRadio() {
  const c = ensureCtx();
  if (!c) {
    toast('Web Audio is not available in this browser.', 'error');
    return;
  }
  if (player) player.pause();
  localIndex = -1;
  c.resume();
  stationCfg = station();
  step = 0;
  bar = 0;
  nextTime = c.currentTime + 0.1;
  startRain(stationCfg.rain);
  playing = true;
  clearInterval(timer);
  timer = setInterval(scheduler, 45);
  syncUI();
}

function stopRadio() {
  playing = false;
  clearInterval(timer);
  timer = null;
  stopRain();
  syncUI();
}

function setVolume(v) {
  volume = Math.max(0, Math.min(1, v));
  if (master && ctx) master.gain.setTargetAtTime(volume * 0.85, ctx.currentTime, 0.03);
  if (player) player.volume = volume;
  persistRadio();
}

/* ---------- local library ---------- */

function ensurePlayer() {
  if (!player) {
    player = new Audio();
    player.addEventListener('ended', () => {
      if (localIndex >= 0 && localIndex + 1 < localFiles.length) playLocal(localIndex + 1);
      else {
        localIndex = -1;
        syncUI();
      }
    });
  }
  return player;
}

function playLocal(i) {
  if (!localFiles[i]) return;
  if (playing) stopRadio();
  localIndex = i;
  const p = ensurePlayer();
  p.src = localFiles[i].url;
  p.volume = volume;
  p.play().catch(() => {
    toast('This audio file could not be played.', 'error');
  });
  syncUI();
}

function toggleLocal(i) {
  if (!localFiles[i]) return;
  if (localIndex === i) {
    const p = ensurePlayer();
    if (p.paused) p.play().catch(() => {});
    else p.pause();
    syncUI();
    return;
  }
  playLocal(i);
}

function addFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  for (const f of files) {
    localFiles.push({ name: f.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(f) });
  }
  toast(files.length + (files.length === 1 ? ' track added to your library' : ' tracks added to your library'), 'ok');
  syncUI();
}

function removeLocal(i) {
  const f = localFiles[i];
  if (!f) return;
  if (localIndex === i) {
    if (player) player.pause();
    localIndex = -1;
  } else if (localIndex > i) localIndex--;
  try {
    URL.revokeObjectURL(f.url);
  } catch {}
  localFiles.splice(i, 1);
  syncUI();
}

/* ---------- UI ---------- */

function render() {
  const st = station();
  root.innerHTML = `<div class="page-wrap">
    <div class="page-head">
      <div>
        <div class="eyebrow">${icon('music', 13)}NOVA Radio</div>
        <h1>Music</h1>
        <p>Live music generated in your browser \u2014 every bar is new, nothing repeats exactly, and nothing is downloaded. You can also add your own audio files.</p>
      </div>
    </div>
    <div class="card music-hero">
      <div class="music-now">
        <span class="mn-badge">${icon('sparkles', 12)}Now playing <span class="dim">\u00b7</span> live generated</span>
        <h2 id="mn-title">${esc(st.name)}</h2>
        <p class="mn-desc" id="mn-desc">${esc(st.desc)}</p>
        <div class="mn-controls">
          <button class="mn-play" id="mn-play" aria-label="Play or pause" title="Play / pause">${icon(playing ? 'pause' : 'play', 21)}</button>
          <span class="pill" id="mn-state">${playing ? 'Playing live' : 'Paused'}</span>
          <div class="mn-volume">${icon('volume', 16)}<input type="range" id="mn-vol" min="0" max="100" value="${Math.round(volume * 100)}" aria-label="Volume"></div>
        </div>
      </div>
      <div class="viz-wrap"><span class="viz-tag"><i></i>Spectrum</span><canvas id="viz"></canvas></div>
    </div>
    <div class="music-stations" id="stations">
      ${STATIONS.map(
        (s) => `<button class="station ${s.id === currentId ? 'active' : ''}" data-station="${esc(s.id)}" style="--st1:${s.c1};--st2:${s.c2}">
          <span class="st-ic">${icon(s.icon, 19)}</span>
          <h3>${esc(s.name)}</h3>
          <p>${esc(s.desc)}</p>
          <span class="st-tag"><b>${s.id === currentId && playing ? 'Playing' : esc(s.tag)}</b><span>${s.bpm} BPM</span></span>
        </button>`
      ).join('')}
    </div>
    <div class="card library">
      <div class="library-head">
        <h3>${icon('folder', 16)}Your library</h3>
        <div class="row">
          <input type="file" id="lib-files" accept="audio/*" multiple hidden>
          <button class="btn small primary" id="lib-add">${icon('upload', 13)}Add audio files</button>
        </div>
      </div>
      <div class="lib-list" id="lib-list"></div>
    </div>
  </div>`;

  root.querySelector('#mn-play').addEventListener('click', () => {
    if (localIndex >= 0) {
      const p = ensurePlayer();
      if (p.paused) p.play().catch(() => {});
      else p.pause();
      syncUI();
      return;
    }
    if (playing) stopRadio();
    else playRadio();
  });
  root.querySelector('#mn-vol').addEventListener('input', (e) => setVolume(Number(e.target.value) / 100));
  root.querySelector('#stations').addEventListener('click', (e) => {
    const b = e.target.closest('[data-station]');
    if (!b) return;
    const id = b.dataset.station;
    if (id === currentId) {
      if (playing) stopRadio();
      else playRadio();
      return;
    }
    currentId = id;
    persistRadio();
    const c = station();
    root.querySelectorAll('[data-station]').forEach((x) => x.classList.toggle('active', x.dataset.station === id));
    root.querySelector('#mn-title').textContent = c.name;
    root.querySelector('#mn-desc').textContent = c.desc;
    if (playing) playRadio();
    else syncUI();
    updateStationTags();
  });
  const fileInput = root.querySelector('#lib-files');
  root.querySelector('#lib-add').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    addFiles(fileInput.files);
    fileInput.value = '';
  });
  root.querySelector('#lib-list').addEventListener('click', (e) => {
    const rm = e.target.closest('[data-remove]');
    if (rm) {
      e.stopPropagation();
      removeLocal(Number(rm.dataset.remove));
      return;
    }
    const item = e.target.closest('[data-track]');
    if (item) toggleLocal(Number(item.dataset.track));
  });
  syncUI();
  startViz();
}

function updateStationTags() {
  if (!root) return;
  root.querySelectorAll('[data-station]').forEach((x) => {
    const st = STATIONS.find((s) => s.id === x.dataset.station);
    const tag = x.querySelector('.st-tag b');
    if (st && tag) tag.textContent = st.id === currentId && playing ? 'Playing' : st.tag;
  });
}

function syncUI() {
  if (!root) return;
  const title = root.querySelector('#mn-title');
  if (!title) return;
  const st = station();
  title.textContent = st.name;
  const desc = root.querySelector('#mn-desc');
  if (desc) desc.textContent = st.desc;
  const playBtn = root.querySelector('#mn-play');
  const localPaused = localIndex >= 0 && player && player.paused;
  if (playBtn) playBtn.innerHTML = icon(playing || (localIndex >= 0 && !localPaused) ? 'pause' : 'play', 21);
  const state = root.querySelector('#mn-state');
  if (state) {
    if (localIndex >= 0) state.textContent = localPaused ? 'Library paused' : 'Playing from library';
    else state.textContent = playing ? 'Playing live' : 'Paused';
  }
  root.querySelectorAll('[data-station]').forEach((x) => x.classList.toggle('active', x.dataset.station === currentId));
  updateStationTags();
  const list = root.querySelector('#lib-list');
  if (!list) return;
  if (!localFiles.length) {
    list.innerHTML = `<p class="empty" style="padding:10px 4px">No local tracks yet. Add MP3, WAV or any audio file from this device \u2014 they never leave your browser.</p>`;
    return;
  }
  list.innerHTML = localFiles
    .map((f, i) => {
      const isCurrent = localIndex === i;
      const isPlaying = isCurrent && player && !player.paused;
      return `<div class="lib-item ${isCurrent ? 'playing' : ''}">
        <button class="btn icon small plain" data-track="${i}" aria-label="${isPlaying ? 'Pause' : 'Play'} ${esc(f.name)}">${icon(isPlaying ? 'pause' : 'play', 14)}</button>
        <span class="li-ic">${icon('music', 13)}</span>
        <span class="li-name">${esc(f.name)}</span>
        <button class="btn icon small plain" data-remove="${i}" aria-label="Remove ${esc(f.name)}" title="Remove">${icon('x', 13)}</button>
      </div>`;
    })
    .join('');
}

function startViz() {
  cancelAnimationFrame(vizRaf);
  const canvas = root && root.querySelector('#viz');
  if (!canvas) return;
  const c2d = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1;
  const bins = 44;
  const freq = new Uint8Array(128);

  function draw(t) {
    if (!canvas.isConnected) return;
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (!cw || !ch) {
      vizRaf = requestAnimationFrame(draw);
      return;
    }
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cw !== w || ch !== h) {
      w = cw;
      h = ch;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    c2d.clearRect(0, 0, w, h);
    const cs = getComputedStyle(document.documentElement);
    const accent = cs.getPropertyValue('--accent').trim() || '#7c5cff';
    const accent2 = cs.getPropertyValue('--accent-2').trim() || '#22d3ee';
    const active = (playing || (localIndex >= 0 && player && !player.paused)) && analyser;
    if (analyser) analyser.getByteFrequencyData(freq);
    const gap = 4;
    const bw = (w - gap * (bins - 1)) / bins;
    for (let i = 0; i < bins; i++) {
      let v;
      if (active) {
        const start = Math.floor((i / bins) * 80);
        const end = Math.max(start + 1, Math.floor(((i + 1) / bins) * 80));
        let sum = 0;
        for (let k = start; k < end; k++) sum += freq[k];
        v = sum / (end - start) / 255;
        v = Math.pow(v, 1.15);
      } else {
        v = 0.06 + 0.05 * Math.sin(t * 0.002 + i * 0.45) + 0.03 * Math.sin(t * 0.0013 + i * 0.9);
      }
      const bh = Math.max(3, v * (h - 22));
      const x = i * (bw + gap);
      const y = h - bh - 6;
      const grad = c2d.createLinearGradient(0, y, 0, h);
      grad.addColorStop(0, accent2);
      grad.addColorStop(1, accent);
      c2d.fillStyle = grad;
      c2d.globalAlpha = active ? 0.95 : 0.45;
      const r = Math.min(bw / 2, 3);
      c2d.beginPath();
      c2d.moveTo(x + r, y);
      c2d.arcTo(x + bw, y, x + bw, y + bh, r);
      c2d.arcTo(x + bw, y + bh, x, y + bh, r);
      c2d.arcTo(x, y + bh, x, y, r);
      c2d.arcTo(x, y, x + bw, y, r);
      c2d.closePath();
      c2d.fill();
    }
    c2d.globalAlpha = 1;
    vizRaf = requestAnimationFrame(draw);
  }
  vizRaf = requestAnimationFrame(draw);
}

export function mountMusic(el) {
  root = el;
  render();
}
