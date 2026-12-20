import { Howl, Howler } from 'howler';

export type SfxName =
  | 'footstep'
  | 'plate_on'
  | 'plate_off'
  | 'door_open'
  | 'alarm'
  | 'diamond_grab'
  | 'rewind'
  | 'decoy_ping'
  | 'level_win'
  | 'ui_click';

const SFX_VOLUMES: Record<SfxName, number> = {
  footstep: 0.28,
  plate_on: 0.55,
  plate_off: 0.42,
  door_open: 0.5,
  alarm: 0.65,
  diamond_grab: 0.72,
  rewind: 0.48,
  decoy_ping: 0.58,
  level_win: 0.75,
  ui_click: 0.45,
};

export class AudioManager {
  private bgm: Howl | null = null;
  private sfx = new Map<SfxName, Howl>();
  private unlocked = false;
  private userMuted = false;
  private systemAudioEnabled = true;
  private systemPaused = false;
  private pulseEnabled = true;
  private lastFootstepTime = 0;
  private lastHackTickTime = 0;
  private noiseBuffer: AudioBuffer | null = null;

  // Custom Museum Acoustic Echo / Reverb Bus (stereo ping-pong delay + filtered feedback)
  private echoCtx: AudioContext | null = null;
  private echoInput: GainNode | null = null;
  // Soft-limiting dynamics compressor bus so heartbeat, synth pulse, and echo never clip
  private masterLimiterCtx: AudioContext | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;

  // Dynamic stealth heartbeat state (driven by guard proximity to thief/ghosts + security detection meter)
  private smoothGuardThreat = 0;
  private smoothDetection = 0;
  private heartbeatAcc = 0;
  private currentHeartbeatBpm = 0;
  private heartbeatPulse = 0;

  // Dynamic stealth synth pulse state
  private pulseStepAcc = 0;
  private pulseStepIdx = 0;
  private lastUrgentSec = -1;
  private smoothDanger = 0;
  private smoothUrgency = 0;
  private currentMusicBpm = 100;
  private lastBgmRate = 1.0;

  // Dynamic alarm & police siren layer state (escalates in frequency, pulse rate, and reverb/echo)
  private smoothSirenIntensity = 0;
  private sirenAlertSpike = 0;
  private sirenPhase = 0;
  private currentSirenFreqHz = 0;
  private sirenCtx: AudioContext | null = null;
  private sirenOscA: OscillatorNode | null = null;
  private sirenOscB: OscillatorNode | null = null;
  private sirenFilter: BiquadFilterNode | null = null;
  private sirenDryGain: GainNode | null = null;
  private sirenEchoSend: GainNode | null = null;

  // Subtle dark-stealth D-minor / Phrygian bassline frequencies (Hz)
  private readonly bassPattern = [
    73.42, // D2
    73.42, // D2
    87.31, // F2
    73.42, // D2
    55.00, // A1
    73.42, // D2
    77.78, // Eb2 (Phrygian tension)
    65.41, // C2
  ];

  // Tense D-Phrygian stealth arpeggio notes layered in as danger rises (Hz)
  private readonly arpPattern = [
    293.66, // D4
    349.23, // F4
    440.00, // A4
    311.13, // Eb4
    587.33, // D5
    466.16, // Bb4
    440.00, // A4
    392.00, // G4
  ];

  constructor(initialMuted = false, initialPulseEnabled = true, initialSystemAudioEnabled = true) {
    this.userMuted = initialMuted;
    this.pulseEnabled = initialPulseEnabled;
    this.systemAudioEnabled = initialSystemAudioEnabled;
    Howler.mute(this.muted);
  }

  private get muted(): boolean {
    return this.userMuted || !this.systemAudioEnabled || this.systemPaused;
  }

  private syncAudioOutput(): void {
    const effectiveMuted = this.muted;
    Howler.mute(effectiveMuted);
    if (effectiveMuted) {
      this.stopDynamicSiren();
      if (this.bgm && this.bgm.playing()) {
        this.bgm.pause();
      }
      if (Howler.ctx && Howler.ctx.state === 'running') {
        void Howler.ctx.suspend().catch(() => {});
      }
    } else {
      if (Howler.ctx && Howler.ctx.state === 'suspended') {
        void Howler.ctx.resume().catch(() => {});
      }
      if (this.unlocked && this.bgm && !this.bgm.playing()) {
        this.bgm.play();
      }
    }
  }

  public unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;

    this.bgm = new Howl({
      src: ['assets/audio/heist_bgm.mp3'],
      loop: true,
      volume: 0.28,
      html5: false,
    });

    (Object.keys(SFX_VOLUMES) as SfxName[]).forEach((name) => {
      this.sfx.set(
        name,
        new Howl({
          src: [`assets/audio/${name}.wav`],
          volume: SFX_VOLUMES[name],
        })
      );
    });

    this.syncAudioOutput();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isUserMuted(): boolean {
    return this.userMuted;
  }

  public toggleMute(): boolean {
    this.userMuted = !this.userMuted;
    this.syncAudioOutput();
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.userMuted = muted;
    this.syncAudioOutput();
  }

  public setSystemAudioEnabled(enabled: boolean): void {
    this.systemAudioEnabled = enabled;
    this.syncAudioOutput();
  }

  public setSystemPaused(paused: boolean): void {
    if (this.systemPaused === paused) return;
    this.systemPaused = paused;
    this.syncAudioOutput();
  }

  public isPulseEnabled(): boolean {
    return this.pulseEnabled;
  }

  public setPulseEnabled(enabled: boolean): void {
    this.pulseEnabled = enabled;
    if (!enabled) {
      this.stopDynamicSiren();
    }
  }

  public togglePulse(): boolean {
    this.pulseEnabled = !this.pulseEnabled;
    if (!this.pulseEnabled) {
      this.stopDynamicSiren();
    }
    return this.pulseEnabled;
  }

  public resetPulsePhase(): void {
    this.pulseStepAcc = 0;
    this.pulseStepIdx = 0;
    this.lastUrgentSec = -1;
    this.smoothDanger = 0;
    this.smoothUrgency = 0;
    this.currentMusicBpm = 100;
    this.smoothGuardThreat = 0;
    this.smoothDetection = 0;
    this.heartbeatAcc = 0;
    this.currentHeartbeatBpm = 0;
    this.heartbeatPulse = 0;
    this.stopDynamicSiren();
    if (this.bgm && Math.abs(this.lastBgmRate - 1.0) > 0.002) {
      this.lastBgmRate = 1.0;
      this.bgm.rate(1.0);
    }
  }

  public getMusicUrgency(): number {
    return Math.round(this.smoothUrgency * 1000) / 1000;
  }

  public getMusicBpm(): number {
    return Math.round(this.currentMusicBpm);
  }

  public getHeartbeatBpm(): number {
    return Math.round(this.currentHeartbeatBpm);
  }

  public getHeartbeatPulse(): number {
    return this.heartbeatPulse;
  }

  public getSirenIntensity(): number {
    return Math.round(this.smoothSirenIntensity * 1000) / 1000;
  }

  public getSirenFreqHz(): number {
    return Math.round(this.currentSirenFreqHz);
  }

  public play(name: SfxName): void {
    if (!this.unlocked || this.muted) return;
    const sound = this.sfx.get(name);
    if (!sound) return;
    if (name === 'footstep') {
      const now = performance.now();
      if (now - this.lastFootstepTime < 240) return;
      this.lastFootstepTime = now;
      sound.rate(0.9 + Math.random() * 0.22);
      this.playMarbleFootstepEcho();
    } else if (name === 'decoy_ping') {
      this.playDecoyPingEcho();
    }
    sound.play();
  }

  private getReadyContext(): AudioContext | null {
    if (!this.unlocked || this.muted) return null;
    const ctx = Howler.ctx;
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  }

  /**
   * Soft-limiting dynamics compressor bus so heartbeat, adaptive synth, and acoustic echoes
   * blend cleanly without digital clipping during intense moments.
   */
  private ensureMasterLimiter(ctx: AudioContext): AudioNode {
    if (this.masterLimiter && this.masterLimiterCtx === ctx) {
      return this.masterLimiter;
    }
    this.masterLimiterCtx = ctx;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -9.5;
      comp.knee.value = 14;
      comp.ratio.value = 6.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      comp.connect(ctx.destination);
      this.masterLimiter = comp;
      return comp;
    }
    return ctx.destination;
  }

  /**
   * Custom Museum Acoustic Echo / Reverb Bus:
   * Stereo ping-pong delay with warm marble low-pass filtering + early gallery reflection tap
   * so footsteps, decoy pings, holograms, terminal hacks, and rewinds resonate in a cavernous hall.
   */
  private ensureEchoBus(ctx: AudioContext): GainNode {
    if (this.echoInput && this.echoCtx === ctx) {
      return this.echoInput;
    }
    this.echoCtx = ctx;
    const limiter = this.ensureMasterLimiter(ctx);

    const input = ctx.createGain();
    input.gain.value = 1.0;

    // Early marble slap reflection (~54ms)
    const earlyDelay = ctx.createDelay(0.5);
    earlyDelay.delayTime.value = 0.054;
    const earlyHp = ctx.createBiquadFilter();
    earlyHp.type = 'highpass';
    earlyHp.frequency.value = 240;
    const earlyLp = ctx.createBiquadFilter();
    earlyLp.type = 'lowpass';
    earlyLp.frequency.value = 4200;
    const earlyGain = ctx.createGain();
    earlyGain.gain.value = 0.34;

    input.connect(earlyDelay);
    earlyDelay.connect(earlyHp);
    earlyHp.connect(earlyLp);
    earlyLp.connect(earlyGain);

    // Stereo ping-pong cavernous gallery delay taps (148ms Left <-> 224ms Right)
    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.148;
    const lpL = ctx.createBiquadFilter();
    lpL.type = 'lowpass';
    lpL.frequency.value = 2850;
    const fbL = ctx.createGain();
    fbL.gain.value = 0.42;

    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.value = 0.224;
    const lpR = ctx.createBiquadFilter();
    lpR.type = 'lowpass';
    lpR.frequency.value = 2300;
    const fbR = ctx.createGain();
    fbR.gain.value = 0.38;

    const wetMaster = ctx.createGain();
    wetMaster.gain.value = 0.56;
    wetMaster.connect(limiter);
    earlyGain.connect(wetMaster);

    // Wire cross-coupled stereo feedback
    input.connect(delayL);
    delayL.connect(lpL);
    lpL.connect(fbL);
    fbL.connect(delayR);

    delayR.connect(lpR);
    lpR.connect(fbR);
    fbR.connect(delayL);

    if (typeof ctx.createStereoPanner === 'function') {
      const panL = ctx.createStereoPanner();
      panL.pan.value = -0.68;
      const panR = ctx.createStereoPanner();
      panR.pan.value = 0.68;
      lpL.connect(panL);
      panL.connect(wetMaster);
      lpR.connect(panR);
      panR.connect(wetMaster);
    } else {
      lpL.connect(wetMaster);
      lpR.connect(wetMaster);
    }

    this.echoInput = input;
    return input;
  }

  /**
   * Crisp cavernous marble-and-glass hall acoustic reflection layered onto player footsteps.
   */
  private playMarbleFootstepEcho(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const echo = this.ensureEchoBus(ctx);
    const now = ctx.currentTime;

    // 1. Marble heel scuff transient into echo bus
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.ensureNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1350 + Math.random() * 520, now);
    bp.Q.setValueAtTime(3.0, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.145, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);

    noiseSrc.connect(bp);
    bp.connect(g);
    g.connect(echo);
    noiseSrc.start(now, Math.random() * 0.25, 0.05);

    // 2. Short stone-floor tap resonance for unmistakable gallery slapback
    const tap = ctx.createOscillator();
    tap.type = 'triangle';
    tap.frequency.setValueAtTime(940 + Math.random() * 280, now);
    tap.frequency.exponentialRampToValueAtTime(420, now + 0.024);

    const tapG = ctx.createGain();
    tapG.gain.setValueAtTime(0.001, now);
    tapG.gain.linearRampToValueAtTime(0.065, now + 0.003);
    tapG.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);

    tap.connect(tapG);
    tapG.connect(echo);
    tap.start(now);
    tap.stop(now + 0.032);
  }

  /**
   * Crystalline gallery echo tail layered onto Decoy Pings so the sonar bounces through the hall.
   */
  private playDecoyPingEcho(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const echo = this.ensureEchoBus(ctx);
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, now);
    osc.frequency.exponentialRampToValueAtTime(1318.51, now + 0.095);

    const overtone = ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(2093.0, now);
    overtone.frequency.exponentialRampToValueAtTime(2637.02, now + 0.08);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.17, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);

    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.065, now + 0.008);
    og.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);

    osc.connect(g);
    g.connect(echo);
    overtone.connect(og);
    og.connect(echo);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.26);
    overtone.stop(now + 0.18);
  }

  /**
   * Dynamic stealth heartbeat cue (low-pass filtered double-beat "lub-dub" with warm mid-bass punch)
   * that dynamically accelerates in tempo and rises in pitch/volume as patrolling guards close in
   * on the live thief or active ghosts, OR as the security detection meter rises.
   */
  public updateStealthHeartbeat(
    dt: number,
    isPlaying: boolean,
    guardThreat: number,
    detectionMeter = 0
  ): void {
    this.heartbeatPulse = Math.max(0, this.heartbeatPulse - dt * 3.8);

    if (!isPlaying) {
      this.smoothGuardThreat += (0 - this.smoothGuardThreat) * Math.min(1, dt * 5.0);
      this.smoothDetection += (0 - this.smoothDetection) * Math.min(1, dt * 5.0);
      this.currentHeartbeatBpm = 0;
      return;
    }

    const clampedThreat = Math.max(0, Math.min(1, guardThreat));
    const threatRate = clampedThreat > this.smoothGuardThreat ? 5.6 : 2.1;
    this.smoothGuardThreat += (clampedThreat - this.smoothGuardThreat) * Math.min(1, dt * threatRate);

    const clampedDet = Math.max(0, Math.min(1, detectionMeter));
    const detRate = clampedDet > this.smoothDetection ? 6.5 : 2.4;
    this.smoothDetection += (clampedDet - this.smoothDetection) * Math.min(1, dt * detRate);

    // Unified heartbeat driver combining nearest guard proximity (thief or ghosts) + security detection meter
    const combined = Math.min(
      1,
      Math.max(this.smoothGuardThreat, this.smoothDetection * 0.96) +
        Math.min(this.smoothGuardThreat, this.smoothDetection) * 0.18
    );

    if (combined < 0.06) {
      this.currentHeartbeatBpm = 0;
      // Prime accumulator so the very first beat fires quickly when a guard closes in or detection rises
      this.heartbeatAcc = 0.85;
      return;
    }

    // Nonlinear tension curve: [0.06..1.0] -> [60..168 BPM]
    const norm = (combined - 0.06) / 0.94;
    const curved = Math.pow(norm, 0.88);
    const bpm = 60 + curved * 108;
    this.currentHeartbeatBpm = bpm;
    const interval = 60 / bpm;

    this.heartbeatAcc += dt / interval;
    if (this.heartbeatAcc >= 1.0) {
      this.heartbeatAcc = Math.min(this.heartbeatAcc - 1.0, 0.35);
      this.heartbeatPulse = Math.min(1, 0.42 + curved * 0.58);
      const ctx = this.getReadyContext();
      if (ctx) {
        this.triggerHeartbeatDoubleBeat(ctx, combined, this.smoothDetection, interval);
      }
    }
  }

  private triggerHeartbeatDoubleBeat(
    ctx: AudioContext,
    threat: number,
    detection: number,
    interval: number
  ): void {
    const now = ctx.currentTime;
    const limiter = this.ensureMasterLimiter(ctx);
    const intensity = Math.max(0, Math.min(1, (threat - 0.05) / 0.95));
    // Smooth volume ramp capped safely under limiter headroom so it sits cleanly with adaptive synth + echo
    const peak = 0.11 + Math.pow(intensity, 0.85) * 0.23;
    const secondOffset = Math.min(0.21, Math.max(0.095, interval * 0.235));

    const playThump = (t0: number, startHz: number, endHz: number, gainPeak: number, dur: number) => {
      // Deep sub-bass fundamental
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startHz, t0);
      osc.frequency.exponentialRampToValueAtTime(endHz, t0 + dur);

      // Warm chest-thump octave harmonic so the heartbeat stays crisp on laptop & phone speakers
      const harm = ctx.createOscillator();
      harm.type = 'triangle';
      harm.frequency.setValueAtTime(startHz * 1.92, t0);
      harm.frequency.exponentialRampToValueAtTime(endHz * 1.72, t0 + dur * 0.72);

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.36 + intensity * 0.16, t0);
      harmGain.gain.exponentialRampToValueAtTime(0.015, t0 + dur * 0.76);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(220 + intensity * 195 + detection * 65, t0);
      lp.Q.setValueAtTime(1.4 + intensity * 0.9, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0008, t0);
      g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);

      osc.connect(lp);
      harm.connect(harmGain);
      harmGain.connect(lp);
      lp.connect(g);
      g.connect(limiter);
      osc.start(t0);
      harm.start(t0);
      osc.stop(t0 + dur + 0.02);
      harm.stop(t0 + dur + 0.02);
    };

    // Dynamic pitch escalation: rises noticeably as guards close in or detection meter surges
    const pitchLift = intensity * 26 + detection * 12;
    const beatDur = Math.max(0.095, 0.145 - intensity * 0.042);

    // "Lub" (primary beat) followed by "Dub" (secondary beat)
    playThump(now, 68 + pitchLift, 34 + intensity * 10, peak, beatDur);
    playThump(now + secondOffset, 56 + pitchLift * 0.88, 30 + intensity * 9, peak * 0.76, beatDur * 0.86);
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
      const len = Math.floor(ctx.sampleRate * 0.6);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  /**
   * Adaptive stealth synth groove during active runs.
   * Dynamically intensifies in real time based on guard proximity/alertness, nearby active lasers,
   * and a dramatic final-5-second countdown ramp — accelerating tempo/beat, layering driving kick
   * & hi-hat/snare percussion, opening bassline/synth filters with octave energy, and gently
   * pushing BGM rate before smoothly resetting on loop rewind.
   */
  public updateStealthPulse(
    dt: number,
    isPlaying: boolean,
    timeRemaining: number,
    dangerLevel = 0
  ): void {
    if (!isPlaying || !this.pulseEnabled) {
      this.lastUrgentSec = -1;
      this.smoothDanger += (0 - this.smoothDanger) * Math.min(1, dt * 3.0);
      this.smoothUrgency += (0 - this.smoothUrgency) * Math.min(1, dt * 4.5);
      this.currentMusicBpm = 100;
      if (this.bgm && Math.abs(this.lastBgmRate - 1.0) > 0.004) {
        this.lastBgmRate += (1.0 - this.lastBgmRate) * Math.min(1, dt * 5.0);
        if (Math.abs(this.lastBgmRate - 1.0) < 0.005) this.lastBgmRate = 1.0;
        this.bgm.rate(this.lastBgmRate);
      }
      return;
    }

    // Smoothly ramp danger up fast when threatened, relax smoothly when clear
    const clampedDanger = Math.max(0, Math.min(1, dangerLevel));
    const lerpRate = clampedDanger > this.smoothDanger ? 3.8 : 1.45;
    this.smoothDanger += (clampedDanger - this.smoothDanger) * Math.min(1, dt * lerpRate);

    const urgent = timeRemaining <= 5.0;
    const rawUrgency = urgent ? Math.max(0, Math.min(1, (5.0 - timeRemaining) / 5.0)) : 0;
    // Fast ramp up during final 5s, smooth decay on reset/above 5s
    const urgencyRate = rawUrgency > this.smoothUrgency ? 8.0 : 5.0;
    this.smoothUrgency += (rawUrgency - this.smoothUrgency) * Math.min(1, dt * urgencyRate);
    const urgencyCurve = Math.pow(this.smoothUrgency, 0.85);

    // Subtle BGM playback-rate ramp during final 5s (1.00x -> 1.15x), smoothly resetting on rewind
    const targetBgmRate = 1.0 + urgencyCurve * 0.15;
    if (this.bgm && Math.abs(targetBgmRate - this.lastBgmRate) > 0.006) {
      this.lastBgmRate = targetBgmRate;
      this.bgm.rate(targetBgmRate);
    }

    // Unified adaptive intensity (0 = cool stealth groove, 1 = peak final-second frenzy)
    const intensity = Math.max(
      0,
      Math.min(
        1,
        Math.max(this.smoothDanger * 0.82, urgencyCurve) +
          Math.min(this.smoothDanger, urgencyCurve) * 0.22
      )
    );

    // Dramatic tempo ramp:
    // Normal stealth: 0.30s (~100 BPM) -> 0.185s (~162 BPM) with danger
    // Final 5s urgency: accelerates sharply down to 0.108s (~278 8th-note steps/min) as timer approaches 0!
    const baseStepInterval = 0.30 - this.smoothDanger * 0.115;
    const urgentStepInterval = 0.215 - urgencyCurve * 0.107;
    const stepInterval = urgent
      ? Math.min(baseStepInterval, urgentStepInterval)
      : baseStepInterval;
    this.currentMusicBpm = 30 / Math.max(0.08, stepInterval);

    const ctx = this.getReadyContext();
    if (!ctx) return;

    this.pulseStepAcc += dt;
    if (this.pulseStepAcc >= stepInterval) {
      this.pulseStepAcc = Math.min(this.pulseStepAcc - stepInterval, stepInterval * 0.5);
      this.triggerAdaptiveStep(
        ctx,
        this.pulseStepIdx,
        intensity,
        this.smoothDanger,
        urgencyCurve,
        stepInterval
      );
      this.pulseStepIdx = (this.pulseStepIdx + 1) % this.bassPattern.length;
    }

    // Escalating countdown synth chime on each final second (5, 4, 3, 2, 1)
    if (urgent) {
      const secCeil = Math.ceil(timeRemaining);
      if (secCeil >= 1 && secCeil <= 5 && secCeil !== this.lastUrgentSec) {
        this.lastUrgentSec = secCeil;
        this.triggerUrgentCountdownPing(ctx, secCeil, urgencyCurve);
      }
    } else {
      this.lastUrgentSec = -1;
    }
  }

  private triggerAdaptiveStep(
    ctx: AudioContext,
    stepIdx: number,
    intensity: number,
    danger: number,
    urgency: number,
    stepInterval: number
  ): void {
    const now = ctx.currentTime;
    const limiter = this.ensureMasterLimiter(ctx);
    const baseFreq = this.bassPattern[stepIdx % this.bassPattern.length];
    const isDownbeat = stepIdx % 4 === 0;
    const isBackbeat = stepIdx % 4 === 2;
    const isOffbeat = stepIdx % 2 === 1;
    const noteDur = Math.max(0.085, (0.21 - intensity * 0.075) * (1 - urgency * 0.18));

    // 1. Main adaptive stealth bassline (opens filter dramatically & adds octave sawtooth drive in final 5s)
    const osc = ctx.createOscillator();
    osc.type = intensity > 0.26 || urgency > 0.05 ? 'sawtooth' : 'triangle';
    const bassFreq = urgency > 0.38 && isOffbeat ? baseFreq * 2.0 : baseFreq;
    osc.frequency.setValueAtTime(bassFreq, now);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(baseFreq * 0.5, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const cutoff = 260 + intensity * 1200 + urgency * 1250 + (isDownbeat ? 180 : 0);
    filter.frequency.setValueAtTime(cutoff, now);
    filter.frequency.exponentialRampToValueAtTime(140 + intensity * 260 + urgency * 320, now + noteDur);
    filter.Q.setValueAtTime(2.1 + intensity * 3.1 + urgency * 2.6, now);

    const gain = ctx.createGain();
    const peakGain = (isDownbeat ? 0.092 : 0.058) + intensity * 0.052 + urgency * 0.048;
    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + noteDur);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(limiter);

    osc.start(now);
    sub.start(now);
    osc.stop(now + noteDur + 0.012);
    sub.stop(now + noteDur + 0.012);

    // 2. Driving electronic kick drum + sub-bass throb (ramps into four-on-the-floor pulse during final 5s)
    const kickTrigger =
      (urgency > 0.05 && (isDownbeat || (urgency > 0.35 && stepIdx % 2 === 0))) ||
      (intensity > 0.24 && (isDownbeat || (intensity > 0.62 && stepIdx % 2 === 0)));
    if (kickTrigger) {
      const kickOsc = ctx.createOscillator();
      kickOsc.type = 'sine';
      const kickStartHz = urgency > 0.05 ? 132 + urgency * 48 : baseFreq * 0.65;
      const kickEndHz = urgency > 0.05 ? 42 : baseFreq * 0.5;
      const kickDur = urgency > 0.05 ? 0.14 : 0.21;
      kickOsc.frequency.setValueAtTime(kickStartHz, now);
      kickOsc.frequency.exponentialRampToValueAtTime(kickEndHz, now + kickDur * 0.72);

      const kickGain = ctx.createGain();
      const kickLevel =
        (0.055 + intensity * 0.075 + urgency * 0.095) * (isDownbeat ? 1.0 : 0.78);
      kickGain.gain.setValueAtTime(0.001, now);
      kickGain.gain.linearRampToValueAtTime(kickLevel, now + 0.008);
      kickGain.gain.exponentialRampToValueAtTime(0.0008, now + kickDur);

      kickOsc.connect(kickGain);
      kickGain.connect(limiter);
      kickOsc.start(now);
      kickOsc.stop(now + kickDur + 0.015);
    }

    // 2b. Snappy electronic snare / clap accent on backbeats during final 5 seconds
    if (urgency > 0.12 && isBackbeat) {
      const snareSrc = ctx.createBufferSource();
      snareSrc.buffer = this.ensureNoiseBuffer(ctx);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1750 + urgency * 1100, now);
      bp.Q.setValueAtTime(1.4, now);

      const sg = ctx.createGain();
      const snarePeak = 0.032 + urgency * 0.068;
      const snareDur = 0.075 + urgency * 0.035;
      sg.gain.setValueAtTime(0.001, now);
      sg.gain.linearRampToValueAtTime(snarePeak, now + 0.005);
      sg.gain.exponentialRampToValueAtTime(0.0006, now + snareDur);

      snareSrc.connect(bp);
      bp.connect(sg);
      sg.connect(limiter);
      snareSrc.start(now, Math.random() * 0.25, snareDur + 0.01);
    }

    // 3. Layered tense D-Phrygian synth arpeggio (escalates to every step + octave shimmer in final 5s)
    const arpActive =
      urgency > 0.08 ||
      (intensity > 0.24 && isOffbeat) ||
      intensity > 0.56;
    if (arpActive) {
      const baseArpFreq =
        this.arpPattern[(stepIdx + (danger > 0.6 || urgency > 0.45 ? 2 : 0)) % this.arpPattern.length];
      // Push up an octave on energetic urgency steps for rising heist climax
      const arpFreq = urgency > 0.55 && isOffbeat ? baseArpFreq * 2.0 : baseArpFreq;

      const arpOsc = ctx.createOscillator();
      arpOsc.type = intensity > 0.55 || urgency > 0.22 ? 'sawtooth' : 'triangle';
      arpOsc.frequency.setValueAtTime(arpFreq, now);

      const arpFilter = ctx.createBiquadFilter();
      arpFilter.type = 'bandpass';
      arpFilter.frequency.setValueAtTime(720 + intensity * 1650 + urgency * 1450, now);
      arpFilter.Q.setValueAtTime(2.4 + intensity * 1.8 + urgency * 1.4, now);

      const arpGain = ctx.createGain();
      const arpPeak = Math.min(0.088, Math.max(0.018, (intensity - 0.15) * 0.068 + urgency * 0.042));
      const arpDur = Math.max(0.065, 0.095 + (1 - intensity) * 0.042);
      arpGain.gain.setValueAtTime(0.0008, now);
      arpGain.gain.linearRampToValueAtTime(arpPeak, now + 0.006);
      arpGain.gain.exponentialRampToValueAtTime(0.0006, now + arpDur);

      arpOsc.connect(arpFilter);
      arpFilter.connect(arpGain);
      arpGain.connect(limiter);
      arpOsc.start(now);
      arpOsc.stop(now + arpDur + 0.01);
    }

    // 4. Driving hi-hat / clockwork percussion (accelerates to 16th-note double-hit ratchets in final 3s!)
    const hatActive =
      urgency > 0.04 ||
      (intensity > 0.18 && isOffbeat) ||
      intensity > 0.58;
    if (hatActive) {
      const fireHat = (t0: number, gainScale: number, dur: number) => {
        const noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = this.ensureNoiseBuffer(ctx);

        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(5200 + intensity * 2400 + urgency * 1600, t0);

        const tg = ctx.createGain();
        const hatPeak = (0.015 + intensity * 0.032 + urgency * 0.034) * gainScale;
        tg.gain.setValueAtTime(hatPeak, t0);
        tg.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);

        noiseSrc.connect(hp);
        hp.connect(tg);
        tg.connect(limiter);
        noiseSrc.start(t0, Math.random() * 0.25, dur + 0.01);
      };

      fireHat(now, isOffbeat ? 1.0 : 0.68, isOffbeat ? 0.038 : 0.022);

      // Sub-step 16th hi-hat ratchet during final 3.2 seconds for intense forward drive
      if (urgency > 0.36 && stepInterval > 0.09) {
        fireHat(now + stepInterval * 0.5, 0.58 + urgency * 0.28, 0.02);
      }
    }
  }

  private triggerUrgentCountdownPing(ctx: AudioContext, secRemaining: number, urgency: number): void {
    const now = ctx.currentTime;
    // Ascending D-minor tension scale for 5, 4, 3, 2, 1 seconds left
    const pitchTable: Record<number, number> = {
      5: 783.99,  // G5
      4: 880.00,  // A5
      3: 932.33,  // Bb5
      2: 1046.50, // C6
      1: 1174.66, // D6 (climax)
    };
    const freq = pitchTable[secRemaining] ?? 880;
    const osc = ctx.createOscillator();
    osc.type = secRemaining <= 2 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * (secRemaining === 1 ? 1.06 : 0.96), now + 0.11);

    const g = ctx.createGain();
    const peak = 0.085 + urgency * 0.055;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);

    // On final 2 seconds, add a crisp high harmonic shimmer ping
    if (secRemaining <= 2) {
      const hi = ctx.createOscillator();
      hi.type = 'sine';
      hi.frequency.setValueAtTime(freq * 2.0, now);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.001, now);
      hg.gain.linearRampToValueAtTime(0.045, now + 0.006);
      hg.gain.exponentialRampToValueAtTime(0.0006, now + 0.11);
      hi.connect(hg);
      hg.connect(ctx.destination);
      hi.start(now);
      hi.stop(now + 0.12);
    }
  }

  /**
   * Shimmering holographic projection chime when deploying a Hologram Decoy gadget.
   */
  public playHoloDeploy(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const echo = this.ensureEchoBus(ctx);

    const now = ctx.currentTime;
    const notes = [440, 659.25, 880, 1174.66];
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.035;
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * 0.92, t0);
      osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.09);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.11, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.22);

      osc.connect(g);
      g.connect(ctx.destination);
      g.connect(echo);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  /**
   * Descending holographic static fizzle when a Hologram Decoy expires.
   */
  public playHoloFizzle(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const echo = this.ensureEchoBus(ctx);

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.22);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.22);
    bp.Q.setValueAtTime(2.5, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);

    osc.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    g.connect(echo);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  /**
   * Lush slow-motion cinematic victory chord swell on synchronized extraction.
   */
  public playVictorySwell(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const chord = [293.66, 440.0, 554.37, 659.25, 880.0]; // Dmaj9 shimmer
    chord.forEach((freq, idx) => {
      const t0 = now + idx * 0.06;
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0008, t0);
      g.gain.linearRampToValueAtTime(0.065, t0 + 0.28);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 1.65);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 1.7);
    });
  }

  /**
   * Subtle rising data-blip while standing in a terminal's hack radius.
   */
  public playTerminalTick(progress: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastHackTickTime < 220) return;
    this.lastHackTickTime = nowMs;

    const ctx = this.getReadyContext();
    if (!ctx) return;
    const echo = this.ensureEchoBus(ctx);

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = 520 + Math.min(1, Math.max(0, progress)) * 540;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.15, now + 0.045);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.07, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.06);

    osc.connect(g);
    g.connect(ctx.destination);
    g.connect(echo);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  /**
   * Crisp crystalline cyber-chime arpeggio when a Security Terminal is hacked.
   */
  public playTerminalHacked(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const echo = this.ensureEchoBus(ctx);

    const now = ctx.currentTime;
    const notes = [659.25, 830.61, 987.77, 1318.51]; // E5, G#5, B5, E6
    notes.forEach((freq, idx) => {
      const t0 = now + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(idx === notes.length - 1 ? 0.16 : 0.12, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + (idx === notes.length - 1 ? 0.34 : 0.18));

      osc.connect(g);
      g.connect(ctx.destination);
      g.connect(echo);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  /**
   * Sharp security detection klaxon stinger layered on guard/camera/laser alerts.
   */
  public playAlarmStinger(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const echo = this.ensureEchoBus(ctx);

    const now = ctx.currentTime;
    const pairs: [number, number, number][] = [
      [0.0, 740, 784],    // Dissonant minor-second hit 1
      [0.11, 587.33, 622.25], // Descending urgent hit 2
    ];

    for (const [offset, f1, f2] of pairs) {
      const t0 = now + offset;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sawtooth';
      o2.type = 'square';
      o1.frequency.setValueAtTime(f1, t0);
      o2.frequency.setValueAtTime(f2, t0);
      o1.frequency.exponentialRampToValueAtTime(f1 * 0.86, t0 + 0.095);
      o2.frequency.exponentialRampToValueAtTime(f2 * 0.86, t0 + 0.095);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150, t0);
      bp.Q.setValueAtTime(1.8, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.18, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);

      o1.connect(bp);
      o2.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      g.connect(echo);

      o1.start(t0);
      o2.start(t0);
      o1.stop(t0 + 0.12);
      o2.stop(t0 + 0.12);
    }
  }

  /**
   * Synthesized Web Audio quantum tape-rewind whoosh + pitch-drop glitch effect.
   * Layered cleanly on Howler's AudioContext so it obeys mute & autoplay unlock.
   */
  public playRewindGlitch(isAlarm = false): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const echo = this.ensureEchoBus(ctx);

    const now = ctx.currentTime;
    const duration = isAlarm ? 0.34 : 0.46;

    // Master envelope for the glitch synth + museum gallery echo send
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(isAlarm ? 0.26 : 0.32, now + 0.03);
    master.gain.exponentialRampToValueAtTime(0.001, now + duration);
    master.connect(ctx.destination);

    const echoSend = ctx.createGain();
    echoSend.gain.value = 0.52;
    master.connect(echoSend);
    echoSend.connect(echo);

    // 1. Filtered noise tape-rewind whoosh
    if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
      const len = Math.floor(ctx.sampleRate * 0.6);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.6, now);
    filter.frequency.setValueAtTime(isAlarm ? 1600 : 480, now);
    filter.frequency.exponentialRampToValueAtTime(isAlarm ? 320 : 3400, now + duration * 0.48);
    filter.frequency.exponentialRampToValueAtTime(240, now + duration);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.55, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.02, now + duration);

    noiseSrc.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(master);
    noiseSrc.start(now);
    noiseSrc.stop(now + duration);

    // 2. Tape spin-back pitch-drop oscillator with glitch stutter steps
    const osc = ctx.createOscillator();
    osc.type = isAlarm ? 'sawtooth' : 'triangle';
    if (isAlarm) {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
      osc.frequency.setValueAtTime(380, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(85, now + duration);
    } else {
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.13);
      osc.frequency.setValueAtTime(760, now + 0.15);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.30);
      osc.frequency.setValueAtTime(540, now + 0.32);
      osc.frequency.exponentialRampToValueAtTime(125, now + duration);
    }

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.45, now);
    oscGain.gain.exponentialRampToValueAtTime(0.01, now + duration);
    osc.connect(oscGain);
    oscGain.connect(master);
    osc.start(now);
    osc.stop(now + duration);

    // 3. Reverse-arpeggio quantum snap-back micro-blips
    if (!isAlarm) {
      const freqs = [1180, 880, 660, 1320];
      freqs.forEach((f, idx) => {
        const t0 = now + idx * 0.068;
        const blip = ctx.createOscillator();
        blip.type = 'sine';
        blip.frequency.setValueAtTime(f, t0);
        blip.frequency.exponentialRampToValueAtTime(f * 0.72, t0 + 0.055);

        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.22, t0);
        bg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.06);

        blip.connect(bg);
        bg.connect(master);
        blip.start(t0);
        blip.stop(t0 + 0.065);
      });
    }
  }

  /**
   * Punchy sub-bass shockwave impulse + crystalline resonant sweep routed through the museum
   * acoustic echo bus when the 20-second loop resets and blasts nearby guards back.
   */
  public playRewindShockwave(isAlarm = false): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const echo = this.ensureEchoBus(ctx);
    const now = ctx.currentTime;

    // 1. Deep resonant sub-bass drop
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isAlarm ? 118 : 152, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.38);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.32, now + 0.014);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.44);

    sub.connect(subGain);
    subGain.connect(ctx.destination);
    subGain.connect(echo);
    sub.start(now);
    sub.stop(now + 0.46);

    // 2. Filtered crystalline shockwave air-burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.ensureNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isAlarm ? 980 : 1580, now);
    bp.frequency.exponentialRampToValueAtTime(240, now + 0.34);
    bp.Q.setValueAtTime(2.0, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.22, now + 0.012);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    nGain.connect(echo);
    noise.start(now, 0, 0.38);

    // 3. Resonant gallery shockwave harmonic sweep so the museum echo tail rings clearly
    const ring = ctx.createOscillator();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(isAlarm ? 460 : 620, now);
    ring.frequency.exponentialRampToValueAtTime(isAlarm ? 170 : 210, now + 0.28);

    const ringGain = ctx.createGain();
    ringGain.gain.setValueAtTime(0.001, now);
    ringGain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    ringGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.30);

    ring.connect(ringGain);
    ringGain.connect(ctx.destination);
    ringGain.connect(echo);
    ring.start(now);
    ring.stop(now + 0.32);
  }

  /**
   * High-tech magnetic latch + rising arming beep when placing an EMP Sticky Mine.
   */
  public playEmpDeploy(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [520, 780, 1040];
    freqs.forEach((f, idx) => {
      const t0 = now + idx * 0.06;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.075);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.085);
    });
  }

  /**
   * Deep electromagnetic EMP burst + electric static discharge when EMP Sticky Mine detonates.
   */
  public playEmpDetonate(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const echo = this.ensureEchoBus(ctx);
    const now = ctx.currentTime;

    // Sub-bass electromagnetic drop
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(220, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    const subG = ctx.createGain();
    subG.gain.setValueAtTime(0.001, now);
    subG.gain.linearRampToValueAtTime(0.28, now + 0.012);
    subG.gain.exponentialRampToValueAtTime(0.0008, now + 0.46);
    sub.connect(subG);
    subG.connect(ctx.destination);
    subG.connect(echo);
    sub.start(now);
    sub.stop(now + 0.48);

    // Electric high-voltage crackle sweep
    const zap = ctx.createOscillator();
    zap.type = 'sawtooth';
    zap.frequency.setValueAtTime(1480, now);
    zap.frequency.exponentialRampToValueAtTime(180, now + 0.28);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.28);
    bp.Q.setValueAtTime(3.0, now);
    const zapG = ctx.createGain();
    zapG.gain.setValueAtTime(0.001, now);
    zapG.gain.linearRampToValueAtTime(0.14, now + 0.01);
    zapG.gain.exponentialRampToValueAtTime(0.0008, now + 0.30);
    zap.connect(bp);
    bp.connect(zapG);
    zapG.connect(ctx.destination);
    zapG.connect(echo);
    zap.start(now);
    zap.stop(now + 0.32);
  }

  /**
   * Pressurized canister pop + soft billowing hiss when deploying a Decoy Smoke Bomb.
   */
  public playSmokeThrow(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const echo = this.ensureEchoBus(ctx);
    const now = ctx.currentTime;

    // Canister pop
    const pop = ctx.createOscillator();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(280, now);
    pop.frequency.exponentialRampToValueAtTime(75, now + 0.09);
    const popG = ctx.createGain();
    popG.gain.setValueAtTime(0.001, now);
    popG.gain.linearRampToValueAtTime(0.16, now + 0.008);
    popG.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
    pop.connect(popG);
    popG.connect(ctx.destination);
    pop.start(now);
    pop.stop(now + 0.12);

    // Filtered white-noise vapor hiss
    const bufLen = Math.floor(ctx.sampleRate * 0.65);
    const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = nBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.55));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = nBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(1650, now);
    lp.frequency.exponentialRampToValueAtTime(480, now + 0.58);
    lp.Q.setValueAtTime(0.9, now);
    const nG = ctx.createGain();
    nG.gain.setValueAtTime(0.001, now);
    nG.gain.linearRampToValueAtTime(0.19, now + 0.03);
    nG.gain.exponentialRampToValueAtTime(0.0008, now + 0.62);
    noise.connect(lp);
    lp.connect(nG);
    nG.connect(ctx.destination);
    nG.connect(echo);
    noise.start(now);
  }

  /**
   * Focused high-frequency plasma laser hum + sizzling cut when using Glass-Cutter Laser.
   */
  public playGlassCutter(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const echo = this.ensureEchoBus(ctx);
    const now = ctx.currentTime;

    const beam = ctx.createOscillator();
    beam.type = 'sawtooth';
    beam.frequency.setValueAtTime(920, now);
    beam.frequency.linearRampToValueAtTime(1340, now + 0.25);
    beam.frequency.exponentialRampToValueAtTime(520, now + 0.58);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.Q.setValueAtTime(4.2, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.03);
    g.gain.setValueAtTime(0.1, now + 0.32);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.6);

    beam.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    g.connect(echo);
    beam.start(now);
    beam.stop(now + 0.62);

    // Subtle high harmonic chime at end of cut
    const chime = ctx.createOscillator();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(1760, now + 0.28);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.001, now + 0.28);
    cg.gain.linearRampToValueAtTime(0.075, now + 0.30);
    cg.gain.exponentialRampToValueAtTime(0.0008, now + 0.54);
    chime.connect(cg);
    cg.connect(ctx.destination);
    chime.start(now + 0.28);
    chime.stop(now + 0.56);
  }

  /**
   * Cyber-deck wireless data-injection chirp + emerald-cyan loop-lock chime when hacking a camera.
   */
  public playCameraHack(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const limiter = this.ensureMasterLimiter(ctx);
    const echo = this.ensureEchoBus(ctx);
    const now = ctx.currentTime;

    // Rapid 3-pulse digital handshake modem burst
    const dataFreqs = [880, 1318.5, 1174.66, 1760];
    dataFreqs.forEach((freq, idx) => {
      const t0 = now + idx * 0.048;
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t0 + 0.04);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq * 1.2, t0);
      bp.Q.setValueAtTime(3.2, t0);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0008, t0);
      g.gain.linearRampToValueAtTime(idx === dataFreqs.length - 1 ? 0.12 : 0.085, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + (idx === dataFreqs.length - 1 ? 0.28 : 0.065));

      osc.connect(bp);
      bp.connect(g);
      g.connect(limiter);
      g.connect(echo);
      osc.start(t0);
      osc.stop(t0 + (idx === dataFreqs.length - 1 ? 0.30 : 0.075));
    });
  }

  /**
   * Brief alert spike pushed into the dynamic siren when a security lock-on or alarm happens.
   */
  public triggerSirenAlertSpike(amount = 0.85): void {
    this.sirenAlertSpike = Math.max(this.sirenAlertSpike, Math.min(1, amount));
  }

  /**
   * Cleanly silences and tears down the continuous police siren & alarm oscillators
   * (invoked on loop rewind, level exit, mute, or synth disable).
   */
  public stopDynamicSiren(): void {
    this.smoothSirenIntensity = 0;
    this.sirenAlertSpike = 0;
    this.sirenPhase = 0;
    this.currentSirenFreqHz = 0;

    if (this.sirenCtx && this.sirenDryGain && this.sirenEchoSend) {
      const now = this.sirenCtx.currentTime;
      try {
        this.sirenDryGain.gain.cancelScheduledValues(now);
        this.sirenDryGain.gain.setTargetAtTime(0.0001, now, 0.015);
        this.sirenEchoSend.gain.cancelScheduledValues(now);
        this.sirenEchoSend.gain.setTargetAtTime(0.0001, now, 0.015);
      } catch {
        // Ignore already-closed context errors
      }
    }

    const oscA = this.sirenOscA;
    const oscB = this.sirenOscB;
    this.sirenOscA = null;
    this.sirenOscB = null;
    this.sirenFilter = null;
    this.sirenDryGain = null;
    this.sirenEchoSend = null;
    this.sirenCtx = null;

    if (oscA) {
      try {
        oscA.stop();
        oscA.disconnect();
      } catch {
        // Already stopped
      }
    }
    if (oscB) {
      try {
        oscB.stop();
        oscB.disconnect();
      } catch {
        // Already stopped
      }
    }
  }

  private ensureSirenNodes(ctx: AudioContext): boolean {
    if (this.sirenOscA && this.sirenOscB && this.sirenFilter && this.sirenDryGain && this.sirenEchoSend && this.sirenCtx === ctx) {
      return true;
    }
    this.stopDynamicSiren();
    try {
      const limiter = this.ensureMasterLimiter(ctx);
      const echo = this.ensureEchoBus(ctx);

      const oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.value = 540;

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 764;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = 2.6;

      const dryGain = ctx.createGain();
      dryGain.gain.value = 0.0001;

      const echoSend = ctx.createGain();
      echoSend.gain.value = 0.0001;

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(dryGain);
      filter.connect(echoSend);
      dryGain.connect(limiter);
      echoSend.connect(echo);

      oscA.start();
      oscB.start();

      this.sirenCtx = ctx;
      this.sirenOscA = oscA;
      this.sirenOscB = oscB;
      this.sirenFilter = filter;
      this.sirenDryGain = dryGain;
      this.sirenEchoSend = echoSend;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Dynamic alarm & police siren audio layer.
   * Escalates in frequency (Hz), wail/pulse rate, and cavernous museum reverb/echo send
   * as security alert levels peak (high detection meter / camera lock-on) and during the
   * final seconds of the 20-second time loop.
   */
  public updateDynamicSiren(
    dt: number,
    isPlaying: boolean,
    detectionMeter: number,
    timeRemaining: number,
    loopDuration = 20.0
  ): void {
    this.sirenAlertSpike = Math.max(0, this.sirenAlertSpike - dt * 1.4);

    if (!isPlaying || this.muted || !this.pulseEnabled) {
      if (this.smoothSirenIntensity > 0.001 || this.sirenOscA) {
        this.stopDynamicSiren();
      }
      return;
    }

    // 1. Security alert drive (ramps up steeply once detection exceeds 0.30)
    const clampedDet = Math.max(0, Math.min(1, detectionMeter));
    const detDrive = clampedDet > 0.28 ? Math.pow((clampedDet - 0.28) / 0.72, 0.9) : 0;

    // 2. Final-seconds countdown drive (kicks in during final 5s of 20s loop, or final 3.5s on 10s Tight Loop)
    const urgentWindow = loopDuration <= 10.5 ? 3.5 : 5.0;
    const finalDrive =
      timeRemaining <= urgentWindow
        ? Math.pow(Math.max(0, Math.min(1, (urgentWindow - timeRemaining) / urgentWindow)), 0.92)
        : 0;

    const rawTarget = Math.min(
      1,
      Math.max(detDrive, finalDrive * 0.92, this.sirenAlertSpike) +
        Math.min(detDrive, finalDrive) * 0.28
    );

    const smoothRate = rawTarget > this.smoothSirenIntensity ? 5.2 : 2.6;
    this.smoothSirenIntensity += (rawTarget - this.smoothSirenIntensity) * Math.min(1, dt * smoothRate);

    if (this.smoothSirenIntensity < 0.035) {
      this.currentSirenFreqHz = 0;
      if (this.sirenOscA) {
        this.stopDynamicSiren();
      }
      return;
    }

    const intensity = this.smoothSirenIntensity;
    // Escalating pulse / wail rate: 1.25 Hz (tense distant siren) -> 4.65 Hz (frantic lockdown wail)
    const pulseHz = 1.25 + Math.pow(intensity, 1.1) * 3.4;
    this.sirenPhase = (this.sirenPhase + dt * pulseHz * Math.PI * 2) % (Math.PI * 2);

    // Police siren frequency contour: sweeps upward and narrows/sharpens as alert peaks
    const wave = 0.5 + 0.5 * Math.sin(this.sirenPhase);
    // Secondary crisp hi-lo accent pulse blended in at peak alert levels
    const hiLo = Math.sin(this.sirenPhase) >= 0 ? 1 : 0;
    const blendWave = wave * (1 - intensity * 0.35) + hiLo * (intensity * 0.35);

    const lowHz = 510 + intensity * 230;   // 510 Hz -> 740 Hz
    const highHz = 780 + intensity * 540;  // 780 Hz -> 1320 Hz
    const freqA = lowHz + (highHz - lowHz) * blendWave;
    const freqB = freqA * (1.414 + intensity * 0.085); // Tense tritone-to-fifth police harmonic
    this.currentSirenFreqHz = freqA;

    const ctx = this.getReadyContext();
    if (!ctx) return;
    if (!this.ensureSirenNodes(ctx)) return;

    const now = ctx.currentTime;
    const filterHz = 950 + intensity * 1650 + blendWave * 480;
    // Subtle amplitude pulsing synced with the siren sweep so it breathes with the stealth groove
    const ampPulse = 0.65 + 0.35 * wave;
    const dryLevel = (0.012 + Math.pow(intensity, 1.15) * 0.064) * ampPulse;
    // Dynamic reverb/echo send escalates dramatically as alert levels peak (0.16 -> 0.92 relative send)
    const echoLevel = dryLevel * (0.28 + Math.pow(intensity, 0.9) * 1.15);

    this.sirenOscA!.frequency.setTargetAtTime(freqA, now, 0.022);
    this.sirenOscB!.frequency.setTargetAtTime(freqB, now, 0.022);
    this.sirenFilter!.frequency.setTargetAtTime(filterHz, now, 0.028);
    this.sirenFilter!.Q.setTargetAtTime(2.4 + intensity * 2.2, now, 0.03);
    this.sirenDryGain!.gain.setTargetAtTime(dryLevel, now, 0.025);
    this.sirenEchoSend!.gain.setTargetAtTime(echoLevel, now, 0.025);
  }
}
