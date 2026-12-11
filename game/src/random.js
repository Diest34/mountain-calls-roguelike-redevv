// A small seeded random number generator (mulberry32): the same seed gives the
// same pass, the same quest and the same foes, which is what makes a run
// repeatable and the screenshot scenes fixed.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [0, n): the seeded roll every placement in the pass uses. */
export function roll(random, n) {
  return Math.floor(random() * n);
}

/** One element of `list`, picked by the seeded roll. */
export function pick(random, list) {
  return list[roll(random, list.length)];
}

/** A shuffled copy of `list`, by the seeded roll (Fisher-Yates). */
export function shuffle(random, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = roll(random, i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
