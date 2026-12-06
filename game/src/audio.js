// A tiny WebAudio synth: every sound the game makes is an oscillator shaped here, so the
// entry ships no audio files. The context wakes on the first key or click, as browsers ask.

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function wake() {
    if (context !== null) {
      if (context.state === 'suspended') context.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    context = new Ctor();
    master = context.createGain();
    master.gain.value = 0.16;
    master.connect(context.destination);
  }

  /** One shaped tone: frequency glides to `slideTo` while the gain envelope rises and falls. */
  function tone(freq, seconds, type, slideTo, delay) {
    if (context === null || muted) return;
    const start = context.currentTime + (delay || 0);
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(1, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    wake,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** Short UI tick for starting a run or pressing a key that matters. */
    click() {
      tone(660, 0.07, 'triangle');
    },
    /** The rising two-note answer of a finished scan. */
    scanDone() {
      tone(520, 0.12, 'sine');
      tone(780, 0.18, 'sine', null, 0.09);
    },
    /** A small arpeggio when a discovery lands in the log. */
    discovery() {
      tone(523, 0.14, 'triangle');
      tone(659, 0.14, 'triangle', null, 0.08);
      tone(784, 0.22, 'triangle', null, 0.16);
    },
    /** A low thud for rock on hull. */
    thud() {
      tone(120, 0.22, 'sawtooth', 55);
    },
    /** A short two-beep proximity warning: rising, urgent, but quiet. */
    warning() {
      tone(880, 0.07, 'square');
      tone(880, 0.07, 'square', null, 0.11);
    },
    /** Two falling notes when the survey ends badly. */
    alarm() {
      tone(392, 0.25, 'square');
      tone(311, 0.4, 'square', null, 0.22);
    },
  };
}
