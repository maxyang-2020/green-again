import type { GameEvent, GameView } from '../contracts';

const pentatonic = [0, 2, 4, 7, 9];
const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const pitch = (degree: number, root = 60) =>
  root + pentatonic[degree % pentatonic.length] + 12 * Math.floor(degree / pentatonic.length);
const unit = (value: number) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

function filteredNoise(context: AudioContext, buffer: AudioBuffer, output: AudioNode,
  band: number, resonance: number, kind: BiquadFilterType = 'bandpass') {
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = kind;
  filter.frequency.value = band;
  filter.Q.value = resonance;
  const gain = context.createGain();
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(output);
  return { source, filter, gain: gain.gain };
}

function oscillator(context: AudioContext, output: AudioNode, type: OscillatorType, hz: number) {
  const source = context.createOscillator();
  const gain = context.createGain();
  source.type = type;
  source.frequency.value = hz;
  gain.gain.value = 0;
  source.connect(gain).connect(output);
  return { source, gain: gain.gain };
}

function buildMix(context: AudioContext) {
  const master = context.createGain();
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -16;
  compressor.knee.value = 18;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.18;
  master.connect(compressor).connect(context.destination);

  const effects = context.createGain();
  const music = context.createGain();
  effects.connect(master);
  music.connect(master);

  const noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  const engine = oscillator(context, effects, 'triangle', 42);
  const engineHarmonic = oscillator(context, effects, 'sine', 84);
  const tracks = filteredNoise(context, noise, effects, 360, 0.65);
  const hydraulic = filteredNoise(context, noise, effects, 950, 1.8);
  const wind = filteredNoise(context, noise, effects, 220, 0.55, 'lowpass');
  const water = filteredNoise(context, noise, effects, 1100, 0.55);
  for (const [index, voice] of [tracks, hydraulic, wind, water].entries()) {
    voice.source.loop = true;
    voice.source.start(0, index * 0.57);
  }

  const rattle = context.createOscillator();
  const rattleDepth = context.createGain();
  rattle.frequency.value = 7;
  rattleDepth.gain.value = 0;
  rattle.connect(rattleDepth).connect(tracks.gain);
  engine.source.start();
  engineHarmonic.source.start();
  rattle.start();
  return {
    context, master, effects, music, noise, engine, engineHarmonic, tracks, hydraulic, wind, water,
    rattle, rattleDepth,
  };
}

type Mix = ReturnType<typeof buildMix>;

export function createAudio() {
  let mix: Mix | undefined;
  let sfxVolume = 0.7;
  let musicVolume = 0.42;
  let disposed = false;
  let nextNote = 0;
  let nextBird = 0;
  let measure = 0;
  let lastMelody = 0;
  let lastBump = -1;

  function visibility() {
    if (!mix) return;
    const now = mix.context.currentTime;
    mix.master.gain.cancelScheduledValues(now);
    if (document.hidden) {
      mix.master.gain.setValueAtTime(0, now);
    } else {
      mix.master.gain.setTargetAtTime(0.72, now, 0.06);
      nextNote = now + 0.25;
      nextBird = now + 1.5;
    }
  }

  function setVolume(sfx: number, music: number) {
    sfxVolume = unit(sfx);
    musicVolume = unit(music);
    if (!mix) return;
    const now = mix.context.currentTime;
    mix.effects.gain.setTargetAtTime(sfxVolume, now, 0.04);
    mix.music.gain.setTargetAtTime(musicVolume, now, 0.04);
  }

  function unlock() {
    if (disposed) return;
    if (!mix) {
      try {
        mix = buildMix(new AudioContext());
      } catch {
        return;
      }
      mix.master.gain.value = 0;
      mix.effects.gain.value = sfxVolume;
      mix.music.gain.value = musicVolume;
      document.addEventListener('visibilitychange', visibility);
      visibility();
    }
    if (mix.context.state !== 'running') void mix.context.resume().catch(() => {});
  }

  function audible(): boolean {
    return Boolean(mix?.context.state === 'running' && !document.hidden);
  }

  function note(active: Mix, output: AudioNode, start: number, hz: number, length: number, strength: number,
    options: { type?: OscillatorType; endHz?: number; attack?: number } = {}) {
    const { type = 'sine', endHz, attack = 0.012 } = options;
    const voice = oscillator(active.context, output, type, hz);
    voice.gain.setValueAtTime(0, start);
    voice.gain.linearRampToValueAtTime(strength, start + attack);
    voice.gain.exponentialRampToValueAtTime(0.0001, start + length);
    if (endHz) voice.source.frequency.exponentialRampToValueAtTime(endHz, start + length * 0.85);
    voice.source.start(start);
    voice.source.stop(start + length + 0.015);
  }

  function burst(active: Mix, start: number, band: number, length: number, strength: number, resonance = 0.9) {
    const voice = filteredNoise(active.context, active.noise, active.effects, band, resonance);
    voice.gain.setValueAtTime(0, start);
    voice.gain.linearRampToValueAtTime(strength, start + 0.006);
    voice.gain.exponentialRampToValueAtTime(0.0001, start + length);
    voice.source.start(start, Math.random() * 2);
    voice.source.stop(start + length + 0.01);
  }

  function chime(active: Mix, degrees: readonly number[], now: number, spacing = 0.11, root = 65) {
    for (const [index, degree] of degrees.entries()) {
      const start = now + index * spacing;
      const hz = frequency(pitch(degree, root));
      note(active, active.effects, start, hz, 0.32, 0.055, { type: 'triangle' });
      note(active, active.effects, start, hz * 2, 0.14, 0.012);
    }
  }

  function onEvent(event: GameEvent) {
    if (!mix || !audible() || !sfxVolume) return;
    const now = mix.context.currentTime;
    switch (event.type) {
      case 'dig': {
        const weight = 0.37 + 0.63 * Math.sqrt(unit(event.amount / 24));
        note(mix, mix.effects, now, 86, 0.24, weight * 0.16, { endHz: 39 });
        burst(mix, now, 570, 0.18, weight * 0.35);
        burst(mix, now + 0.018, 1800, 0.095, weight * 0.18, 2.3);
        for (let i = 0; i < 4; i++) {
          const start = now + 0.035 + i * 0.028;
          note(mix, mix.effects, start, 540 + Math.random() * 830, 0.062, weight * 0.023,
            { type: 'triangle', attack: 0.004 });
        }
        break;
      }
      case 'unload': {
        const weight = 0.4 + 0.6 * Math.sqrt(unit(event.amount / 160));
        for (let i = 0; i < 7; i++) {
          burst(mix, now + i * 0.041, 360 + Math.random() * 980, 0.14, weight * (0.25 - i * 0.024));
        }
        chime(mix, [4, 6], now + 0.27, 0.08, 69);
        break;
      }
      case 'upgrade': chime(mix, [0, 2, 3, 5], now); break;
      case 'treasure': chime(mix, [2, 4, 6, 7], now, 0.085); break;
      case 'zoneUnlocked': chime(mix, [0, 3, 5], now, 0.15, 60); break;
      case 'zoneRestored': chime(mix, [3, 5, 7, 5], now, 0.16, 60); break;
      case 'finished': chime(mix, [0, 2, 4, 5, 7, 10], now + 2.2, 0.3, 60); break;
      case 'magnet':
        note(mix, mix.effects, now + 0.12, 770, 0.12, 0.024, { endHz: 1120 });
        break;
      case 'bark':
        for (const at of [0, 0.17]) {
          note(mix, mix.effects, now + at, 640, 0.11, 0.05, { type: 'triangle', endHz: 330, attack: 0.006 });
          burst(mix, now + at, 950, 0.08, 0.10, 2.5);
        }
        break;
      case 'friendJoined': chime(mix, [0, 2, 4, 3, 5], now, 0.12, 67); break;
      case 'squeak':
        for (const at of [0, 0.13, 0.26]) note(mix, mix.effects, now + at, 1250, 0.09, 0.035, { endHz: 1900, attack: 0.008 });
        break;
      case 'damBroken':
        note(mix, mix.effects, now, 70, 0.7, 0.2, { endHz: 32 });
        for (let i = 0; i < 26; i++) burst(mix, now + i * 0.32, 420 + Math.random() * 700, 0.75, 0.2 * (1 - i / 30), 0.5);
        break;
      case 'throw':
        note(mix, mix.effects, now, 420, 0.16, 0.03, { endHz: 900 });
        burst(mix, now + 0.6, 520, 0.12, 0.12);
        if (event.money) chime(mix, [5, 7], now + 0.1, 0.08);
        break;
      case 'honey': chime(mix, [4, 5, 7], now, 0.08, 69); break;
      case 'corridorOpen': chime(mix, [0, 2, 4, 5, 7], now, 0.15, 60); break;
      case 'dogJoined': chime(mix, [0, 2, 4, 3, 5], now, 0.12, 67); break;
      case 'happeningStart':
        if (event.kind === 'truck') {
          for (const at of [0, 0.3]) for (const hz of [311, 392]) note(mix, mix.effects, now + at, hz, 0.24, 0.045, { type: 'triangle' });
        } else chime(mix, [7, 5, 4, 2, 0], now, 0.09, 65);
        break;
      case 'catch': chime(mix, [Math.min(12, event.combo + 1)], now, 0.1, 65); break;
      case 'happeningEnd': if (event.bonus) chime(mix, [2, 4, 5, 7, 9], now, 0.09); break;
      case 'digFail':
        note(mix, mix.effects, now, 265, 0.13, 0.034, { endHz: 185 });
        break;
      case 'spiritStir':
        for (let i = 0; i < 4; i++) note(mix, mix.effects, now + i * 0.4, 52, 0.7, 0.16, { endHz: 38, attack: 0.08 });
        break;
      case 'spiritWake':
        note(mix, mix.effects, now + 1, 74, 2.4, 0.2, { type: 'sawtooth', endHz: 46, attack: 0.35 });
        note(mix, mix.effects, now + 1, 111, 2.2, 0.07, { type: 'triangle', endHz: 70, attack: 0.3 });
        for (let i = 0; i < 16; i++) burst(mix, now + i * 0.17, 180 + Math.random() * 420, 0.4, 0.2, 0.6);
        break;
      case 'spiritThrow':
        note(mix, mix.effects, now, 190, 0.32, 0.07, { type: 'triangle', endHz: 90 });
        burst(mix, now, 620, 0.26, 0.14, 0.7);
        break;
      case 'spiritLand':
        note(mix, mix.effects, now, 92, 0.26, event.hit ? 0.2 : 0.1, { endHz: 40 });
        burst(mix, now, 420, 0.2, event.hit ? 0.34 : 0.17);
        break;
      case 'spiritTired': note(mix, mix.effects, now, 120, 0.9, 0.09, { type: 'triangle', endHz: 62, attack: 0.12 }); break;
      case 'spiritHit':
        burst(mix, now, 760, 0.22, 0.3); burst(mix, now + 0.03, 2100, 0.1, 0.14, 2.3);
        chime(mix, [4 - event.piece], now + 0.05, 0.1, 60);
        break;
      case 'spiritLayer':
        note(mix, mix.effects, now, 66, 0.8, 0.22, { endHz: 30 });
        for (let i = 0; i < 9; i++) burst(mix, now + i * 0.06, 380 + Math.random() * 900, 0.3, 0.2);
        if (event.layer < 3) chime(mix, [0, 2, 4, 7], now + 0.3, 0.1, 60);
        break;
      case 'spiritFree': chime(mix, [0, 2, 4, 5, 7, 9, 11, 14], now + 1.2, 0.3, 60); break;
      case 'bell':
        // Partials of a bronze bell. The two lowest are slightly apart, which makes the long hum beat.
        for (const [ratio, strength, length] of [[0.5, 0.11, 7], [0.503, 0.08, 7], [1, 0.13, 5], [1.19, 0.07, 3.6], [1.5, 0.05, 2.8], [2, 0.07, 2.4], [2.51, 0.03, 1.5], [3.01, 0.025, 1.1], [4.2, 0.02, 0.6]]) {
          note(mix, mix.effects, now, 233 * ratio, length, strength, { attack: 0.004 });
        }
        burst(mix, now, 1500, 0.05, 0.12, 1.4);
        break;
      case 'bump':
        if (now - lastBump < 0.24) break;
        lastBump = now;
        note(mix, mix.effects, now, 75, 0.19, 0.10, { endHz: 41 });
        burst(mix, now, 180, 0.12, 0.18);
        break;
    }
  }

  function update(view: Readonly<GameView>, dt: number) {
    if (!mix || !audible()) return;
    const now = mix.context.currentTime;
    const progress = unit(view.totalProgress);
    const playing = view.phase === 'playing';
    const speed = playing ? unit(Math.abs(view.vehicle.speed) / 7.2) : 0;
    const turn = playing ? unit(Math.abs(view.vehicle.turnRate) / 2) : 0;
    const digging = playing && view.dig.phase !== 'idle';
    const load = digging ? (view.dig.phase === 'scoop' ? 1 : 0.55) : 0;
    const smooth = Math.min(0.18, Math.max(0.04, dt * 4));
    const fade = (param: AudioParam, value: number) => {
      param.cancelScheduledValues(now);
      param.setTargetAtTime(value, now, smooth);
    };
    const revs = 42 + speed * 39 + turn * 9 + load * 12;
    fade(mix.engine.source.frequency, revs);
    fade(mix.engineHarmonic.source.frequency, revs * 1.99);
    fade(mix.engine.gain, playing ? 0.081 + speed * 0.046 + load * 0.038 : 0);
    fade(mix.engineHarmonic.gain, playing ? 0.030 + speed * 0.026 + load * 0.016 : 0);
    fade(mix.tracks.filter.frequency, 270 + speed * 500);
    fade(mix.tracks.gain, speed * 0.15 + turn * 0.035);
    fade(mix.rattle.frequency, 7 + speed * 24 + turn * 5);
    fade(mix.rattleDepth.gain, speed * 0.045 + turn * 0.012);
    fade(mix.hydraulic.gain, load * (0.095 + Math.sin(view.dig.t * Math.PI) * 0.07));
    fade(mix.hydraulic.filter.frequency, 600 + load * 470 + view.dig.t * 220);
    fade(mix.wind.gain, (0.065 - progress * 0.018) * (0.86 + 0.14 * Math.sin(now * 0.46)));
    fade(mix.water.gain, progress ** 1.5 * (0.065 + 0.013 * Math.sin(now * 0.81)));

    if (now >= nextBird && sfxVolume) {
      nextBird = now + 14 - progress * 8 + Math.random() * 4;
      if (progress > 0.06) {
        const voice = 1220 + Math.random() * 440;
        for (let i = 0; i < 3; i++) {
          note(mix, mix.effects, now + i * 0.12, voice * (1 + 0.05 * i), 0.085,
            0.011 + progress * 0.019, { endHz: voice * (1.23 - 0.04 * i), attack: 0.019 });
        }
      }
    }

    if (now >= nextNote && musicVolume) {
      nextNote = now + 0.92 + Math.random() * 0.19;
      const root = [45, 45, 48, 43][Math.floor(measure / 4) % 4];
      const step = measure % 4;
      if (step === 0) {
        note(mix, mix.music, now, frequency(root), 3.85, 0.054, { attack: 0.7 });
        note(mix, mix.music, now + 0.12, frequency(root + 7), 3.7, 0.026, { attack: 0.78 });
        if (progress > 0.24) {
          note(mix, mix.music, now + 0.55, frequency(root + 12), 3.28, progress * 0.043, { attack: 0.9 });
        }
      }
      if (step !== 3 && Math.random() < 0.35 + progress * 0.42) {
        lastMelody = (lastMelody + (Math.random() < 0.45 ? 1 : 4)) % 5;
        const rootMidi = progress > 0.64 && step === 2 ? 72 : 60;
        note(mix, mix.music, now, frequency(pitch(lastMelody, rootMidi)), 1.68, 0.038,
          { type: 'triangle', attack: 0.075 });
      }
      measure++;
    }
  }

  return {
    unlock, setVolume, update, onEvent,
    dispose() {
      disposed = true;
      document.removeEventListener('visibilitychange', visibility);
      if (mix) void mix.context.close().catch(() => {});
      mix = undefined;
    },
  };
}
