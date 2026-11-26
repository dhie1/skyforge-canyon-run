// Synthesised sound only — no audio files. A WebAudio engine hum whose pitch
// follows the throttle, a two-note chime for a ring, a low thud for a crash and
// a short rising fanfare for a finished mission. Nothing here runs until the
// player makes a first gesture; screenshot scenes never create audio.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let started = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 52;
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 26;
      engineFilter = context.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const osc2Gain = context.createGain();
      osc2Gain.gain.value = 0.4;
      engineOsc.connect(engineFilter);
      engineOsc2.connect(osc2Gain);
      osc2Gain.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      engineOsc2.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  /** Call from any user gesture (start, key press, click). */
  function unlock() {
    if (!ensure()) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  /** Continuous engine note: pitch and loudness follow throttle and speed. */
  function setEngine(throttle, speed01) {
    if (!started || !context) return;
    const t = context.currentTime;
    const freq = 46 + throttle * 66 + speed01 * 22;
    engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
    engineOsc2.frequency.setTargetAtTime(freq * 0.5, t, 0.08);
    engineFilter.frequency.setTargetAtTime(320 + throttle * 900, t, 0.1);
    engineGain.gain.setTargetAtTime(0.028 + throttle * 0.05, t, 0.12);
  }

  function blip(freq, at, dur, type, vol) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, context.currentTime + at);
    gain.gain.linearRampToValueAtTime(vol, context.currentTime + at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + at + dur);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(context.currentTime + at);
    osc.stop(context.currentTime + at + dur + 0.05);
  }

  function chime() {
    if (!ensure()) return;
    blip(1318.5, 0, 0.22, 'sine', 0.16);
    blip(1975.5, 0.09, 0.34, 'sine', 0.14);
  }

  function thud() {
    if (!ensure()) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, context.currentTime);
    osc.frequency.exponentialRampToValueAtTime(38, context.currentTime + 0.28);
    gain.gain.setValueAtTime(0.5, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.32);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start();
    osc.stop(context.currentTime + 0.35);
  }

  function fanfare() {
    if (!ensure()) return;
    blip(523.25, 0, 0.2, 'triangle', 0.18);
    blip(659.25, 0.12, 0.2, 'triangle', 0.18);
    blip(783.99, 0.24, 0.34, 'triangle', 0.2);
    blip(1046.5, 0.38, 0.5, 'triangle', 0.18);
  }

  function setMuted(muted) {
    if (engineGain && context) engineGain.gain.setTargetAtTime(muted ? 0 : 0.04, context.currentTime, 0.05);
  }

  return { unlock, setEngine, chime, thud, fanfare, setMuted };
}
