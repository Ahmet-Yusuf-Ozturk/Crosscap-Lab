// Torsional springs between concentric rings. Time and angle are normalized
// so that scrubbing, replaying and changing playback speed use the same motion.
(function () {
  "use strict";

  const rings = 48; // intervals between the driven and stationary rims
  const frames = 240;
  const substeps = 4;
  const steps = frames * substeps;
  const stride = rings + 1;
  const table = new Float64Array((frames + 1) * stride);
  const clamp = x => Math.min(1, Math.max(0, x));
  const ease = t => t * t * (3 - 2 * t);
  const mix = (a, b, t) => a + (b - a) * t;

  function simulate() {
    const angle = new Float64Array(stride);
    const velocity = new Float64Array(stride); // angle per substep
    const speed = 11; // wave speed in band widths per unit time
    const stiffness = (speed * rings / steps) ** 2;
    const drag = 2 * Math.PI * speed / steps; // near critical for the slowest mode

    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      angle[0] = ease(t);
      // Semi-implicit Euler. Evaluate all torques before moving any ring.
      for (let i = 1; i < rings; i++) {
        const strain = angle[i - 1] - 2 * angle[i] + angle[i + 1];
        velocity[i] += stiffness * strain - drag * velocity[i];
      }
      for (let i = 1; i < rings; i++) angle[i] += velocity[i];

      if (step % substeps !== 0) continue;
      const row = step / substeps * stride;
      // Ease out the residual lag over the last eighth of the move. This
      // lands exactly on the prescribed homeomorphism at finite time.
      const settle = ease(clamp(8 * t - 7));
      for (let i = 0; i <= rings; i++) {
        const equilibrium = angle[0] * (1 - i / rings);
        table[row + i] = mix(angle[i], equilibrium, settle);
      }
    }
  }

  function sample(progress, distance) {
    const d = clamp(distance);
    if (progress <= 0 || d === 1) return 0;
    if (progress >= 1) return 1 - d;
    const t = progress * frames, x = d * rings;
    const frame = Math.floor(t), ring = Math.floor(x);
    const i = frame * stride + ring;
    const here = mix(table[i], table[i + 1], x - ring);
    const next = mix(table[i + stride], table[i + stride + 1], x - ring);
    return mix(here, next, t - frame);
  }

  simulate();
  const Shear = Object.freeze({ sample });
  if (typeof module !== "undefined" && module.exports) module.exports = Shear;
  else globalThis.Shear = Shear;
})();
