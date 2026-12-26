import { clamp, rand } from './util';
import { TUNES, scheduleStep } from './audio.tunes';
import type { TuneKey } from './audio.tunes';
import { GRAPPLE_SOUNDS, type GrappleCue } from './audio.grapples';
import type { HeroId } from './heroes';
import type { SurfaceFamily } from './render/impacts';
import { Vector3 } from 'three';
import type { World } from './physics';
import type { WorldEvent } from './game/daily';
import { SURFACE_FAMILY } from './render/impacts';
const down = new Vector3(0, -1, 0), probe = new Vector3();

declare global {
  /** Safari's prefixed constructor. Absent from `lib.dom`, absent at runtime elsewhere. */
  var webkitAudioContext: typeof AudioContext | undefined;
}

/** The music sub-mix. `voices` counts live notes so a stopped bus outlives its tail. */
interface MusicBus {
  node: GainNode;
  voices: number;
  stopped: boolean;
}

/** The single grapple reel loop. */
interface Reel {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/** What a cue hands to `#noise` or `#tone`. */
interface Cue {
  freq: number;
  /** Sweep target. Absent holds `freq`. */
  end?: number;
  duration: number;
  gain: number;
  Q?: number;
  attack?: number;
  highpass?: number;
  delay?: number;
  /** World position: makes the voice positional. Absent means centred. */
  pos?: Vector3;
  ambient?: boolean;
  /** Music bus. Bypasses the positional stage. */
  output?: MusicBus;
  /** Absolute start time. Absent means now. */
  at?: number;
}
interface NoiseCue extends Cue { type?: BiquadFilterType }
interface ToneCue extends Cue { type?: OscillatorType }

/** The same cue once `#noise` / `#tone` have filled their defaults in. */
interface NoiseVoice extends NoiseCue { type: BiquadFilterType; attack: number }
interface ToneVoice extends ToneCue { type: OscillatorType; attack: number }

/**
 * `#voice` arguments as a pair, so testing the flag narrows the options with it.
 */
type VoiceArgs = [options: NoiseVoice, noise: true] | [options: ToneVoice, noise: false];

export class Audio {
  #ctx: AudioContext | null = null;
  #master: GainNode | null = null;
  #noiseBuffer: AudioBuffer | null = null;
  #eye = { x: 0, y: 0, z: 0 };
  #right = { x: 1, z: 0 };
  #tune: TuneKey = 'downtown';
  #intensity = 0;
  #effects = 1;
  #musicVolume = 1;
  #ambientVolume = 0.65;
  #nextAmbient = 0;
  #indoor = false;
  #room: GainNode | null = null;
  #stepsAt = 0;
  #stepCount = 0;
  #musicWanted = false;
  #musicBus: MusicBus | null = null;
  /** `Window.setInterval` handle, a number. Never `NodeJS.Timeout`. */
  #musicTimer: number | null = null;
  #nextStep = 0;
  #nextAt = 0;
  #reel: Reel | null = null;

  get ctx(): AudioContext | null { return this.#ctx; }
  get musicPlaying(): boolean { return this.#musicTimer !== null && this.#ctx?.state === 'running'; }

  init(): void {
    if (this.#ctx) return;
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) return;
    let context: AudioContext | undefined;
    try {
      context = new Context();
      const master = context.createGain();
      master.gain.value = 0.55;
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.ratio.value = 5;
      master.connect(compressor);
      compressor.connect(context.destination);
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = rand(-1, 1);
      this.#ctx = context;
      this.#master = master;
      this.#noiseBuffer = buffer;
      // Two short, filtered early reflections. Share the delay lines across world sounds.
      if (typeof context.createDelay === 'function') {
        const room = this.#room = context.createGain();
        room.gain.value = 0;
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass'; filter.frequency.value = 2600;
        room.connect(filter);
        for (const [seconds, level] of [[0.036, 0.16], [0.079, 0.075]] as const) {
          const delay = context.createDelay(0.1), tap = context.createGain();
          delay.delayTime.value = seconds; tap.gain.value = level;
          filter.connect(delay); delay.connect(tap); tap.connect(master);
        }
      }
    } catch {
      context?.close().catch(() => {});
    }
  }

  dispose(): void {
    this.reelLoop(false);
    this.music(false);
    this.#stopMusic();
    const context = this.#ctx;
    this.#ctx = null;
    this.#master = null;
    this.#noiseBuffer = null;
    this.#room?.disconnect(); this.#room = null;
    this.#stepsAt = this.#stepCount = this.#nextAmbient = 0;
    context?.close().catch(() => {});
  }

  resume(): void {
    const context = this.#ctx;
    if (!context || context.state === 'closed') return;
    if (context.state === 'running') {
      if (this.#musicWanted) this.#startMusic();
      return;
    }
    context.resume().then(() => {
      if (this.#musicWanted) this.#startMusic();
    }).catch(() => {}); // The next user gesture or the main-loop retry can resume it.
  }

  setListener(eye: Vector3, right: Vector3): void {
    if (eye && [eye.x, eye.y, eye.z].every(Number.isFinite)) {
      this.#eye.x = eye.x;
      this.#eye.y = eye.y;
      this.#eye.z = eye.z;
    }
    if (right && Number.isFinite(right.x) && Number.isFinite(right.z)) {
      this.#right.x = right.x;
      this.#right.z = right.z;
    }
  }

  setTune(key: string): void {
    const tune: TuneKey = Object.hasOwn(TUNES, key) ? key as TuneKey : 'downtown';
    if (tune === this.#tune) return;
    const running = this.#musicTimer !== null;
    this.#tune = tune;
    if (running) {
      this.#stopMusic();
      this.#startMusic();
    }
  }

  music(on: boolean): void {
    this.#musicWanted = Boolean(on);
    if (on) this.#startMusic();
    else this.#stopMusic();
  }

  mix(music: number, effects: number, ambience: number): void {
    this.#musicVolume = music / 100;
    this.#effects = effects / 100;
    this.#ambientVolume = ambience / 100;
    const now = this.#ctx?.currentTime ?? 0;
    this.#musicBus?.node.gain.setTargetAtTime(0.05 * this.#musicVolume, now, 0.04);
    this.#reel?.gain.gain.setTargetAtTime(0.05 * this.#effects, now, 0.04);
  }

  /** Gentle overlapping swells. Scheduled only during play, with no extra audio timers. */
  environment(map: string, indoors: boolean, event: WorldEvent = 'clear'): void {
    this.#indoor = indoors;
    const ctx = this.#ctx;
    if (ctx && this.#room) this.#room.gain.setTargetAtTime(indoors ? 1 : 0, ctx.currentTime, 0.12);
    if (!ctx || ctx.state !== 'running' || !this.#ambientVolume || ctx.currentTime < this.#nextAmbient) return;
    this.#nextAmbient = ctx.currentTime + 2.8;
    const city = map === 'shibuya' || map === 'downtown';
    this.#noise({ ambient: true, type: 'bandpass', freq: indoors ? 200 : city ? 330 : 780,
      end: indoors ? 120 : city ? 145 : 410, Q: 0.6, attack: 1.25, duration: 4.6, gain: indoors ? 0.025 : 0.045 });
    if (event === 'storm') {
      this.#noise({ ambient: true, type: 'lowpass', freq: 340, end: 82, gain: indoors ? 0.045 : 0.105, attack: 0.65, duration: 3.8 });
    } else if (event === 'lockdown') {
      for (const delay of [0, 0.32]) this.#tone({ ambient: true, freq: 440, end: 370, gain: 0.014, delay, duration: 0.26 });
    } else if (event === 'blackout') {
      this.#tone({ ambient: true, freq: 90, end: 57, gain: 0.028, attack: 0.14, duration: 2.1 });
    } else if (map === 'arcade' && Math.floor(ctx.currentTime / 2.8) % 4 === 0) {
      // Somewhere, a machine takes a coin.
      for (const [i, freq] of [988, 1319].entries()) this.#tone({ ambient: true, freq, delay: i * 0.09, duration: i ? 0.5 : 0.1, gain: 0.006 });
    } else if (map === 'gravehollow' && Math.floor(ctx.currentTime / 2.8) % 4 === 0) {
      // An owl.
      for (const delay of [0, 0.5, 0.75]) this.#tone({ ambient: true, freq: 392, end: 340, delay, attack: 0.05, duration: delay ? 0.2 : 0.4, gain: 0.008 });
    } else if (map === 'outpost' && Math.floor(ctx.currentTime / 2.8) % 5 === 0) {
      // Guns a long way off.
      for (const delay of [0, 0.35, 1.1]) this.#noise({ ambient: true, type: 'lowpass', freq: 190, end: 60, delay, attack: 0.02, duration: 0.9, gain: 0.05 });
    } else if (map === 'shibuya' && Math.floor(ctx.currentTime / 2.8) % 5 === 0) {
      for (const [i, freq] of [659, 784, 988, 880].entries()) {
        this.#tone({ ambient: true, freq, delay: i * 0.21, duration: 0.65, gain: indoors ? 0.013 : 0.006 });
      }
    }
  }

  setIntensity(v: number): void { this.#intensity = Number.isFinite(v) ? clamp(v, 0, 1) : 0; }

  #startMusic(): void {
    const context = this.#ctx;
    const master = this.#master;
    if (this.#musicTimer !== null || context?.state !== 'running' || !master) return;
    const node = context.createGain();
    node.gain.value = 0.05 * this.#musicVolume;
    node.connect(master);
    this.#musicBus = { node, voices: 0, stopped: false };
    this.#nextStep = 0;
    this.#nextAt = context.currentTime + 0.1;
    this.#musicTimer = window.setInterval(() => this.#scheduleMusic(), 100);
    this.#scheduleMusic();
  }

  #stopMusic(): void {
    if (this.#musicTimer !== null) window.clearInterval(this.#musicTimer);
    this.#musicTimer = null;
    const bus = this.#musicBus;
    this.#musicBus = null;
    if (!bus) return;
    bus.stopped = true;
    const context = this.#ctx;
    if (context) bus.node.gain.setTargetAtTime(0, context.currentTime, 0.2);
    if (!bus.voices) bus.node.disconnect();
  }

  #scheduleMusic(): void {
    const context = this.#ctx;
    if (context?.state !== 'running' || !this.#musicBus) return;
    const now = context.currentTime;
    if (this.#nextAt < now - 0.8) this.#nextAt = now + 0.05;
    const tune = TUNES[this.#tune];
    const output = this.#musicBus;
    while (this.#nextAt < now + 0.7) {
      scheduleStep(this.#tune, this.#nextStep, this.#nextAt, this.#intensity,
        options => this.#tone({ ...options, output }),
        options => this.#noise({ ...options, attack: 0.003, output }));
      this.#nextAt += 60 / tune.bpm / 4;
      this.#nextStep = (this.#nextStep + 1) % tune.steps;
    }
  }

  #noise(options: NoiseCue): void { this.#voice({ type: 'lowpass', attack: 0.002, ...options }, true); }
  #tone(options: ToneCue): void { this.#voice({ type: 'sine', attack: 0.005, ...options }, false); }

  #voice(...[options, noise]: VoiceArgs): void {
    const { freq, end, duration, Q = 1, attack, highpass, delay = 0, pos, output, at } = options;
    let { gain } = options;
    if (!output) gain *= options.ambient ? this.#ambientVolume : this.#effects;
    const context = this.#ctx;
    const master = this.#master;
    if (context?.state !== 'running' || !master || !(gain > 0)) return;
    const start = (at ?? context.currentTime) + delay;
    const source = noise ? context.createBufferSource() : context.createOscillator();
    const envelope = context.createGain();
    const nodes: AudioNode[] = [source, envelope];
    let tail: AudioNode = source;
    // `noise` chose the node kind on the line above; both halves are tested so
    // the options and the node narrow together.
    if (noise && source instanceof AudioBufferSourceNode) {
      source.buffer = this.#noiseBuffer;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = options.type;
      filter.Q.value = Q;
      this.#sweep(filter.frequency, freq, end, start, duration);
      source.connect(filter);
      nodes.push(filter);
      tail = filter;
      if (highpass) {
        const high = context.createBiquadFilter();
        high.type = 'highpass';
        high.frequency.value = highpass;
        tail.connect(high);
        nodes.push(high);
        tail = high;
      }
    } else if (!noise && source instanceof OscillatorNode) {
      source.type = options.type;
      this.#sweep(source.frequency, freq, end, start, duration);
    }
    tail.connect(envelope);
    let destination: AudioNode = output?.node || master;
    if (!output && pos && [pos.x, pos.y, pos.z].every(Number.isFinite)) {
      const dx = pos.x - this.#eye.x;
      const dy = pos.y - this.#eye.y;
      const dz = pos.z - this.#eye.z;
      const distance = Math.hypot(dx, dy, dz);
      gain /= 1 + 0.09 * distance;
      if (distance > 0.5 && typeof context.createStereoPanner === 'function') {
        const pan = context.createStereoPanner();
        pan.pan.value = clamp((dx * this.#right.x + dz * this.#right.z) / distance, -1, 1) * 0.75;
        pan.connect(destination);
        nodes.push(pan);
        destination = pan;
      }
    }
    envelope.connect(destination);
    if (pos && !output && this.#room) (destination === master ? envelope : destination).connect(this.#room);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.linearRampToValueAtTime(Math.max(0.0001, gain), start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    if (output) output.voices++;
    source.onended = () => {
      for (const node of nodes) node.disconnect();
      if (output && --output.voices === 0 && output.stopped) output.node.disconnect();
    };
    if (source instanceof AudioBufferSourceNode) source.start(start, rand(0, 1.5));
    else source.start(start);
    source.stop(start + duration + 0.05);
  }

  #sweep(param: AudioParam, freq: number, end: number | undefined, start: number, duration: number): void {
    param.setValueAtTime(Math.max(20, freq), start);
    if (end !== undefined) param.exponentialRampToValueAtTime(Math.max(20, end), start + duration);
  }

  reelLoop(on: boolean, hz = 380): void {
    if (!on) {
      const reel = this.#reel;
      if (!reel) return;
      const stopping = this.#ctx;
      if (stopping) {
        reel.gain.gain.setTargetAtTime(0, stopping.currentTime, 0.05);
        reel.source.stop(stopping.currentTime + 0.3);
      }
      this.#reel = null;
      return;
    }
    const context = this.#ctx;
    const master = this.#master;
    if (this.#reel || context?.state !== 'running' || !master) return;
    const source = context.createBufferSource();
    source.buffer = this.#noiseBuffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = hz;
    filter.Q.value = 0.7;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.setTargetAtTime(0.05 * this.#effects, context.currentTime, 0.12);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start(context.currentTime, rand(0, 1.5));
    this.#reel = { source, gain };
  }

  shot(pos?: Vector3): void {
    this.#noise({ type: 'bandpass', freq: 1200, end: 250, Q: 0.7, duration: 0.17, gain: 0.7, pos });
    this.#noise({ type: 'highpass', freq: 2800, duration: 0.06, gain: 0.45, pos });
    this.#tone({ type: 'triangle', freq: 160, end: 40, duration: 0.15, gain: 0.6, pos });
  }
  mp5Fire(pos?: Vector3): void {
    this.#noise({ type: 'bandpass', freq: 1550, end: 420, Q: 0.7, duration: 0.09, gain: 0.52, pos });
    this.#noise({ type: 'highpass', freq: 3400, duration: 0.028, gain: 0.32, pos });
    this.#tone({ type: 'triangle', freq: 185, end: 70, duration: 0.075, gain: 0.36, pos });
  }
  /** The .50: a hard crack over a deep, short boom. */
  pistolFire(pos?: Vector3): void {
    this.#noise({ type: 'bandpass', freq: 1100, end: 150, Q: 0.6, duration: 0.2, gain: 0.82, pos });
    this.#noise({ type: 'highpass', freq: 3000, duration: 0.05, gain: 0.55, pos });
    this.#tone({ type: 'sawtooth', freq: 150, end: 35, duration: 0.18, gain: 0.55, pos });
    this.#tone({ freq: 75, end: 32, duration: 0.14, gain: 0.5, pos });
  }
  shotgunFire(): void {
    this.#noise({ freq: 1800, end: 120, duration: 0.32, gain: 0.9 });
    this.#noise({ type: 'highpass', freq: 2500, duration: 0.08, gain: 0.5 });
    this.#tone({ type: 'triangle', freq: 110, end: 30, duration: 0.28, gain: 0.7 });
  }
  sniperFire(): void {
    this.#noise({ type: 'bandpass', freq: 1400, end: 90, Q: 0.5, duration: 0.45, gain: 0.95 });
    this.#noise({ type: 'highpass', freq: 3500, duration: 0.07, gain: 0.7 });
    this.#tone({ type: 'sawtooth', freq: 260, end: 30, duration: 0.4, gain: 0.8 });
    this.#tone({ freq: 1800, end: 400, duration: 0.5, gain: 0.16, delay: 0.05 });
  }
  revolver(): void {
    this.#noise({ type: 'bandpass', freq: 900, end: 180, Q: 0.6, duration: 0.22, gain: 0.85 });
    this.#noise({ type: 'highpass', freq: 3000, duration: 0.05, gain: 0.6 });
    this.#tone({ type: 'sawtooth', freq: 200, end: 35, duration: 0.22, gain: 0.7 });
    this.#tone({ freq: 2600, end: 900, duration: 0.12, gain: 0.12 });
  }
  pump(): void {
    this.#noise({ type: 'bandpass', freq: 1500, Q: 1.5, duration: 0.05, gain: 0.35 });
    this.#noise({ type: 'bandpass', freq: 900, Q: 1.5, duration: 0.06, gain: 0.35, delay: 0.09 });
  }
  shellCue(): void {
    this.#noise({ type: 'highpass', freq: 2500, duration: 0.04, gain: 0.3 });
    this.#tone({ type: 'square', freq: 1400, end: 900, duration: 0.05, gain: 0.08 });
  }
  cylinder(): void {
    this.#noise({ type: 'highpass', freq: 2000, duration: 0.05, gain: 0.3 });
    this.#tone({ type: 'square', freq: 700, end: 400, duration: 0.12, gain: 0.1, delay: 0.05 });
    this.#noise({ type: 'highpass', freq: 1800, duration: 0.06, gain: 0.35, delay: 1.6 });
  }
  reload(): void {
    this.#noise({ type: 'highpass', freq: 2500, duration: 0.04, gain: 0.35 });
    this.#noise({ type: 'bandpass', freq: 600, Q: 2, duration: 0.12, gain: 0.2, delay: 0.25 });
    this.#noise({ type: 'highpass', freq: 2000, duration: 0.05, gain: 0.4, delay: 0.9 });
    this.#tone({ type: 'square', freq: 900, end: 500, duration: 0.06, gain: 0.15, delay: 1.25 });
  }
  empty(): void { this.#noise({ type: 'highpass', freq: 3000, duration: 0.03, gain: 0.3 }); }
  /** A squadmate marked a point. */
  mark(): void {
    this.#tone({ type: 'sine', freq: 1320, end: 1760, duration: 0.09, gain: 0.12 });
  }
  winded(): void { this.#tone({ type: 'triangle', freq: 220, end: 140, duration: 0.14, gain: 0.1 }); }
  switchWeapon(): void { this.#noise({ type: 'bandpass', freq: 1800, Q: 1.5, duration: 0.05, gain: 0.25 }); }
  katanaSwing(): void { this.#noise({ type: 'bandpass', freq: 500, end: 3000, Q: 1.5, duration: 0.2, gain: 0.35 }); }
  katanaHit(): void {
    this.#noise({ freq: 900, end: 200, duration: 0.14, gain: 0.6 });
    this.#noise({ type: 'bandpass', freq: 2500, Q: 0.6, duration: 0.1, gain: 0.35 });
    this.#tone({ type: 'triangle', freq: 180, end: 70, duration: 0.12, gain: 0.4 });
  }
  parry(): void {
    for (const freq of [2200, 3300, 4700]) this.#tone({ freq, end: freq * 0.92, duration: 0.35, gain: 0.16 });
    this.#noise({ type: 'highpass', freq: 4000, duration: 0.05, gain: 0.5 });
  }
  perfectParry(): void {
    this.parry();
    this.#tone({ type: 'triangle', freq: 880, end: 1760, duration: 0.25, gain: 0.2, delay: 0.03 });
  }
  /** The grapple as `hero`'s sounds (audio.grapples.ts; null the operator's): thrown, bitten or let go. */
  grapple(when: 'fire' | 'hit' | 'release', hero: HeroId | null): void {
    for (const cue of GRAPPLE_SOUNDS[hero ?? 'operator'][when]) this.#cue(cue);
  }
  #cue(cue: GrappleCue): void {
    if ('noise' in cue) { const { noise: type, ...rest } = cue; this.#noise({ ...rest, type }); }
    else { const { tone: type, ...rest } = cue; this.#tone({ ...rest, type }); }
  }
  /** A plain launch: a thrown grenade, the hologram. The grapple has its own (`grapple`). */
  grappleFire(): void {
    this.#noise({ type: 'highpass', freq: 1500, duration: 0.1, gain: 0.4 });
    this.#tone({ type: 'sawtooth', freq: 500, end: 1500, duration: 0.18, gain: 0.18 });
  }
  machinery(pos: Vector3, lift: boolean): void {
    this.#noise({ pos, freq: lift ? 330 : 780, end: 170, duration: 0.44, gain: 0.12 });
    this.#tone({ pos, freq: lift ? 520 : 130, end: lift ? 520 : 82, duration: 0.32, gain: 0.065 });
  }

  nearbyStep(world: World, pos: Vector3, listener: Vector3, volume: number): void {
    const ctx = this.#ctx;
    if (!ctx || ctx.state !== 'running' || !this.#effects || listener.distanceToSquared(pos) > 16 ** 2) return;
    if (ctx.currentTime >= this.#stepsAt) { this.#stepsAt = ctx.currentTime + 0.1; this.#stepCount = 0; }
    if (this.#stepCount >= 2) return;
    this.#stepCount++;
    probe.copy(pos).y += 0.3;
    const tag = world.raycast(probe, down, 0.85)?.box.data.material;
    const audible = world.lineOfSight(listener, probe);
    this.footstep(volume * (audible ? 0.8 : 0.18), tag ? SURFACE_FAMILY[tag] : 'masonry', pos);
  }

  footstep(vol: number, surface: SurfaceFamily = 'masonry', pos?: Vector3): void {
    const pitch = { masonry: 680, metal: 1550, glass: 1950, soil: 380, wood: 490 }[surface];
    const freq = pitch * rand(0.84, 1.16);
    this.#noise({ pos, freq, duration: surface === 'soil' ? 0.13 : 0.07, gain: 0.12 * vol });
    if (surface === 'metal' || surface === 'wood') this.#tone({ pos, freq: surface === 'metal' ? 810 : 160,
      end: surface === 'metal' ? 760 : 92, duration: 0.12, gain: 0.035 * vol });
    if (this.#indoor && !pos) this.#noise({ freq: freq * 0.7, delay: 0.055, duration: 0.14, gain: 0.038 * vol });
  }
  jump(): void {
    this.#tone({ type: 'triangle', freq: 260, end: 480, duration: 0.1, gain: 0.1 });
    this.#noise({ freq: 600, duration: 0.05, gain: 0.1 });
  }
  land(h: number): void { this.#noise({ freq: 350, duration: 0.14, gain: 0.15 + 0.35 * h }); }
  slide(): void { this.#noise({ freq: 1200, end: 300, duration: 0.45, gain: 0.18 }); }
  wallJump(): void {
    this.#noise({ freq: 700, duration: 0.08, gain: 0.25 });
    this.#tone({ type: 'triangle', freq: 300, end: 600, duration: 0.12, gain: 0.12 });
  }
  mantle(): void { this.#noise({ freq: 900, end: 300, duration: 0.2, gain: 0.2 }); }
  dash(): void { this.#noise({ type: 'bandpass', freq: 800, end: 2500, duration: 0.25, gain: 0.3 }); }
  hurt(): void {
    this.#tone({ type: 'sawtooth', freq: 200, end: 90, duration: 0.2, gain: 0.35 });
    this.#noise({ freq: 500, duration: 0.12, gain: 0.3 });
  }
  death(): void {
    this.#tone({ type: 'sawtooth', freq: 220, end: 30, duration: 1.2, gain: 0.4 });
    this.#noise({ freq: 800, end: 80, duration: 0.8, gain: 0.35 });
  }
  // Hit confirms are shooter feedback, not world sounds: centred, full volume at any range.
  hitEnemy(): void {
    this.#noise({ freq: 900, duration: 0.06, gain: 0.3 });
    this.#tone({ type: 'square', freq: rand(200, 260), end: 120, duration: 0.1, gain: 0.15 });
  }
  headshot(): void {
    this.#noise({ type: 'highpass', freq: 3000, duration: 0.05, gain: 0.5 });
    this.#tone({ type: 'triangle', freq: 1500, end: 500, duration: 0.09, gain: 0.2 });
  }
  kill(strong = false): void {
    this.#tone({ type: 'square', freq: 880, duration: 0.07, gain: 0.22 });
    this.#tone({ type: 'square', freq: 1320, duration: 0.16, gain: 0.2, delay: 0.07 });
    this.#tone({ freq: 140, end: 50, duration: 0.16, gain: strong ? 0.6 : 0.35 });
    if (strong) this.#tone({ type: 'triangle', freq: 1760, duration: 0.22, gain: 0.12, delay: 0.14 });
  }
  enemyDie(pos: Vector3): void {
    this.#tone({ type: 'sawtooth', freq: rand(160, 220), end: 40, duration: 0.4, gain: 0.3, pos });
    this.#noise({ freq: 600, end: 100, duration: 0.3, gain: 0.4, pos });
    this.#noise({ type: 'bandpass', freq: 1400, duration: 0.12, gain: 0.3, delay: 0.03, pos });
  }
  gib(pos: Vector3): void {
    this.#noise({ freq: 500, end: 120, duration: 0.2, gain: 0.45, pos });
    this.#noise({ type: 'bandpass', freq: 2000, Q: 0.8, duration: 0.1, gain: 0.3, delay: 0.02, pos });
  }
  spawn(pos: Vector3): void {
    for (let i = 0; i < 5; i++) this.#noise({ type: 'bandpass', freq: rand(2500, 5000), Q: 2, duration: 0.04, gain: 0.25, delay: i * 0.05, pos });
  }
  lunge(pos: Vector3): void { this.#tone({ type: 'sawtooth', freq: 200, end: 700, duration: 0.3, gain: 0.25, pos }); }
  bulletImpact(pos: Vector3): void { this.#noise({ type: 'highpass', freq: 1500, duration: 0.05, gain: 0.25, pos }); }
  ricochet(pos: Vector3): void { this.#tone({ freq: rand(2000, 3500), end: 800, duration: 0.15, gain: 0.12, pos }); }
  pickup(): void {
    this.#tone({ type: 'triangle', freq: 700, end: 1100, duration: 0.1, gain: 0.2 });
    this.#tone({ type: 'triangle', freq: 1100, end: 1500, duration: 0.15, gain: 0.2, delay: 0.09 });
  }
  wave(): void {
    [440, 554, 659, 880].forEach((freq, i) => this.#tone({ type: 'triangle', freq, duration: 0.22, gain: 0.18, delay: i * 0.11 }));
  }
  waveClear(): void {
    [659, 880, 1108, 1318].forEach((freq, i) => this.#tone({ type: 'triangle', freq, duration: 0.3, gain: 0.16, delay: i * 0.13 }));
  }
  focusIn(): void {
    this.#tone({ freq: 1200, end: 420, duration: 0.45, gain: 0.3 });
    this.#noise({ type: 'bandpass', freq: 2400, end: 500, Q: 1.2, duration: 0.35, gain: 0.2 });
  }
  /** A target locked for an execution: a short rising tick, higher for each. */
  markTick(n = 1): void {
    const freq = 900 + 260 * Math.min(3, Math.max(1, n));
    this.#tone({ type: 'square', freq, end: freq * 1.35, duration: 0.07, gain: 0.12 });
    this.#noise({ type: 'highpass', freq: 4200, duration: 0.03, gain: 0.12 });
  }
  /** The blade back in its scabbard: a slide and a click, as the cut fall. */
  sheathe(): void {
    this.#noise({ type: 'bandpass', freq: 3200, end: 1800, Q: 2, duration: 0.16, gain: 0.22 });
    this.#tone({ type: 'square', freq: 2400, end: 1600, duration: 0.03, gain: 0.18, delay: 0.15 });
    this.#noise({ type: 'highpass', freq: 5000, duration: 0.025, gain: 0.25, delay: 0.15 });
  }
  focusSlash(): void {
    this.#noise({ type: 'bandpass', freq: 600, end: 4000, Q: 1.2, duration: 0.3, gain: 0.55 });
    this.#tone({ type: 'triangle', freq: 180, end: 60, duration: 0.3, gain: 0.55 });
    for (const freq of [1600, 2400]) this.#tone({ freq, end: freq * 0.6, duration: 0.35, gain: 0.14, delay: 0.04 });
  }
  explosion(pos: Vector3): void {
    this.#noise({ freq: 900, end: 60, duration: 0.7, gain: 0.9, pos });
    this.#tone({ type: 'triangle', freq: 80, end: 25, duration: 0.6, gain: 0.7, pos });
    this.#noise({ type: 'bandpass', freq: 3000, Q: 0.7, duration: 0.15, gain: 0.4, pos });
  }
  fuse(pos: Vector3): void { this.#noise({ type: 'highpass', freq: 5000, duration: 0.12, gain: 0.25, pos }); }
  flyerDive(pos: Vector3): void {
    this.#tone({ type: 'sawtooth', freq: 900, end: 300, duration: 0.35, gain: 0.2, pos });
    this.#noise({ type: 'bandpass', freq: 2500, end: 800, duration: 0.3, gain: 0.15, pos });
  }
  flyerBuzz(pos: Vector3): void { this.#tone({ type: 'sawtooth', freq: rand(380, 460), duration: 0.14, gain: 0.05, pos }); }
  stomp(pos: Vector3): void {
    this.#noise({ freq: 400, end: 60, duration: 0.4, gain: 0.8, pos });
    this.#tone({ freq: 60, end: 25, duration: 0.5, gain: 0.7, pos });
  }
  bossRoar(pos: Vector3): void {
    this.#tone({ type: 'sawtooth', freq: 90, end: 60, duration: 0.9, gain: 0.5, pos });
    this.#noise({ type: 'bandpass', freq: 500, Q: 0.8, duration: 0.8, gain: 0.4, pos });
  }
  shieldHit(pos: Vector3): void {
    this.#tone({ type: 'square', freq: rand(600, 800), end: 300, duration: 0.12, gain: 0.2, pos });
    this.#noise({ type: 'highpass', freq: 3000, duration: 0.05, gain: 0.3, pos });
  }
  glass(pos: Vector3): void {
    this.#noise({ type: 'highpass', freq: 2300, duration: 0.18, gain: 0.36, pos });
    for (const [i, freq] of [2640, 4080, 3320, 4860, 2830].entries()) {
      this.#tone({ freq, end: freq * 0.95, delay: i * i * 0.028, duration: 0.16, gain: 0.09 / (i + 1), pos });
    }
  }
  smash(pos: Vector3, big = false): void {
    this.#noise({ freq: big ? 900 : 1600, end: 200, duration: big ? 0.28 : 0.14, gain: big ? 0.7 : 0.45, pos });
    this.#noise({ type: 'highpass', freq: 3500, duration: 0.05, gain: 0.35, pos });
    this.#tone({ type: 'triangle', freq: big ? 120 : 220, end: 60, duration: 0.12, gain: 0.25, pos });
  }
  remoteShot(kind: string, pos: Vector3): void {
    if (kind === 'shotgun') {
      this.#noise({ freq: 1600, end: 150, duration: 0.32, gain: 1, pos });
      this.#tone({ type: 'triangle', freq: 95, end: 30, duration: 0.26, gain: 0.7, pos });
    } else if (kind === 'sniper') {
      this.#noise({ type: 'bandpass', freq: 750, end: 120, Q: 0.5, duration: 0.4, gain: 1, pos });
      this.#tone({ type: 'sawtooth', freq: 420, end: 50, duration: 0.32, gain: 0.5, pos });
    } else if (kind === 'pistol') this.pistolFire(pos);
    else if (kind === 'r4c') this.shot(pos);
    else this.mp5Fire(pos);
  }
  enemyShot(pos: Vector3): void {
    this.#noise({ type: 'bandpass', freq: rand(900, 1500), end: 200, Q: 0.8, duration: 0.14, gain: 0.5, pos });
    this.#tone({ type: 'square', freq: 220, end: 60, duration: 0.1, gain: 0.3, pos });
  }
  enemyShotgun(pos: Vector3): void {
    this.#noise({ freq: 1500, end: 150, duration: 0.3, gain: 0.7, pos });
    this.#tone({ type: 'triangle', freq: 90, end: 30, duration: 0.25, gain: 0.5, pos });
  }
  enemySniper(pos: Vector3): void {
    this.#noise({ type: 'bandpass', freq: 700, end: 120, Q: 0.5, duration: 0.35, gain: 0.7, pos });
    this.#tone({ type: 'sawtooth', freq: 400, end: 50, duration: 0.3, gain: 0.35, pos });
  }
  /** A gun coming up to fire. Quiet, and placed: it warns of the one behind you. */
  enemyReady(pos: Vector3): void {
    this.#noise({ type: 'bandpass', freq: 2600, end: 1500, Q: 3, duration: 0.05, gain: 0.35, pos });
    this.#noise({ type: 'bandpass', freq: 1300, end: 900, Q: 3, duration: 0.06, gain: 0.3, delay: 0.07, pos });
  }
  sniperAim(pos: Vector3): void { this.#tone({ freq: 1800, duration: 0.12, gain: 0.12, pos }); }
}
