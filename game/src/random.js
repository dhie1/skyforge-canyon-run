// A small seeded random number generator (mulberry32): the same seed gives the
// same canyon, the same ring course and the same storm cells, which is what
// makes the screenshot scenes repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A deterministic 1-D value-noise helper built on a seeded random stream. */
export function makeNoise(random) {
  const phases = [];
  const freqs = [0.00021, 0.00053, 0.0013, 0.0004, 0.0011, 0.0003, 0.0009];
  for (let i = 0; i < freqs.length; i += 1) phases.push(random() * Math.PI * 2);
  return function noise(z, index) {
    return Math.sin(z * freqs[index % freqs.length] + phases[index % phases.length]);
  };
}
