// Kisa efektler Web Audio ile sentezlenir; ses dosyasi yok.
let ctx: AudioContext | null = null;
let muted = localStorage.getItem('sound') === '0';

export const soundOn = (): boolean => !muted;

export function toggleSound(): boolean {
  muted = !muted;
  localStorage.setItem('sound', muted ? '0' : '1');
  initAudio();
  return !muted;
}

// Tarayicilar ilk kullanici hareketine kadar sesi kilitler.
export function initAudio(): void {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

const tone = (freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.08): void => {
  if (!ctx) return;
  const t = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
};

export type Sfx = 'dice' | 'build' | 'card' | 'turn' | 'error' | 'win' | 'chat';

export function sfx(name: Sfx): void {
  if (muted) return;
  initAudio();
  switch (name) {
    case 'dice':
    case 'turn':
      tone(659, 0, 0.1, 'sine', 0.06);
      break;
    case 'build':
      tone(392, 0, 0.08, 'triangle');
      tone(587, 0.07, 0.1, 'triangle');
      break;
    case 'card':
      [784, 988, 1175].forEach((n, i) => tone(n, i * 0.06, 0.09, 'triangle', 0.045));
      break;
    case 'error':
      tone(180, 0, 0.14, 'sawtooth', 0.05);
      tone(140, 0.12, 0.16, 'sawtooth', 0.04);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((n, i) => tone(n, i * 0.12, 0.18, 'triangle', 0.07));
      break;
    case 'chat':
      tone(880, 0, 0.08, 'sine', 0.05);
      tone(1175, 0.09, 0.12, 'sine', 0.045);
      break;
  }
}
