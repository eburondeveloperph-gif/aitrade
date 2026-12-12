'use client';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

/**
 * Original "Ka-ching" winning trade sound synthesized via Web Audio API:
 * Metallic register snap + ascending bright bell chime harmonics.
 */
export function playKaChingSound(volume = 0.7): void {
  const ctx = getAudioContext();
  if (!ctx || volume <= 0) return;

  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.min(1, Math.max(0.01, volume * 0.45)), now);
  master.connect(ctx.destination);

  // 1. Crisp register drawer "Ka-" transient
  const bufferSize = ctx.sampleRate * 0.06;
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
  }
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(3400, now);
  bandpass.Q.setValueAtTime(3.2, now);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.65, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.06);
  noise.connect(bandpass);
  bandpass.connect(noiseGain);
  noiseGain.connect(master);
  noise.start(now);

  // 2. First chime ("-ch")
  const bellNotes = [
    { freq: 1567.98, start: 0.055, dur: 0.22, gain: 0.45 }, // G6
    { freq: 2093.0, start: 0.115, dur: 0.55, gain: 0.65 },  // C7
    { freq: 4186.01, start: 0.115, dur: 0.42, gain: 0.25 }, // C8 shimmer
  ];

  bellNotes.forEach(({ freq, start, dur, gain }) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + start);
    g.gain.setValueAtTime(0.001, now + start);
    g.gain.linearRampToValueAtTime(gain, now + start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.02);
  });
}

/**
 * Original "Mr. Doom" losing trade sound synthesized via Web Audio API:
 * Deep ominous sub-brass descending tritone impact.
 */
export function playMrDoomSound(volume = 0.7): void {
  const ctx = getAudioContext();
  if (!ctx || volume <= 0) return;

  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(Math.min(1, Math.max(0.01, volume * 0.5)), now);
  master.connect(ctx.destination);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(620, now);
  filter.frequency.exponentialRampToValueAtTime(160, now + 0.75);
  filter.connect(master);

  const doomSteps = [
    { freq: 130.81, start: 0.0, dur: 0.24 },  // C3
    { freq: 116.54, start: 0.18, dur: 0.24 }, // Bb2
    { freq: 92.5, start: 0.36, dur: 0.58 },   // F#2 tritone drop
  ];

  doomSteps.forEach(({ freq, start, dur }) => {
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const g = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now + start);
    osc.frequency.linearRampToValueAtTime(freq * 0.94, now + start + dur);

    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq * 0.5, now + start);

    g.gain.setValueAtTime(0.001, now + start);
    g.gain.linearRampToValueAtTime(0.55, now + start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + start + dur);

    osc.connect(g);
    sub.connect(g);
    g.connect(filter);

    osc.start(now + start);
    sub.start(now + start);
    osc.stop(now + start + dur + 0.03);
    sub.stop(now + start + dur + 0.03);
  });
}

export async function triggerBrowserPushNotification(title: string, body: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    new Notification(title, { body, icon: '/pwa-192x192.png' });
  }
}
