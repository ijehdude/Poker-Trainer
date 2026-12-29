/** Small synthesized sounds, so there are no audio files to load. */

export type Sound = 'deal' | 'check' | 'chips' | 'fold' | 'win';

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  return context;
}

function tone(
  ac: AudioContext,
  frequency: number,
  at: number,
  length: number,
  volume: number,
): void {
  const start = ac.currentTime + at;
  const oscillator = ac.createOscillator();
  const gain = ac.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  oscillator.connect(gain).connect(ac.destination);
  oscillator.start(start);
  oscillator.stop(start + length + 0.02);
}

function brush(ac: AudioContext, at: number, length: number, volume: number, cutoff: number): void {
  const samples = Math.floor(ac.sampleRate * length);
  const buffer = ac.createBuffer(1, samples, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < samples; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / samples) ** 2;
  const source = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  source.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.value = cutoff;
  gain.gain.value = volume;
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start(ac.currentTime + at);
}

export function play(sound: Sound): void {
  const ac = audio();
  if (!ac) return;
  switch (sound) {
    case 'deal':
      brush(ac, 0, 0.07, 0.35, 2600);
      brush(ac, 0.09, 0.07, 0.35, 2900);
      break;
    case 'check':
      brush(ac, 0, 0.03, 0.5, 320);
      brush(ac, 0.09, 0.03, 0.5, 320);
      break;
    case 'chips':
      [0, 0.035, 0.08].forEach((at, i) => tone(ac, 2100 + i * 240, at, 0.05, 0.05));
      break;
    case 'fold':
      brush(ac, 0, 0.12, 0.25, 1100);
      break;
    case 'win':
      [523, 659, 784].forEach((f, i) => tone(ac, f, i * 0.09, 0.24, 0.1));
  }
}
