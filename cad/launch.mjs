// Câteva calcule simple pentru lansator: constanta arcului, energia, viteza, înălțimea.
// Unități: mm în date, rezultate în SI (N/m, J, m/s, m).

const G_STEEL = 79.3e9; // modul de forfecare pentru oțel de arc (Pa)

/** k = G·d⁴ / (8·D³·n), cu d = sârma, D = diametrul mediu, n = spire active. */
export function springRate({ od, wire, coils, G = G_STEEL }) {
  const d = wire / 1000;
  const Dm = (od - wire) / 1000;
  return (G * d ** 4) / (8 * Dm ** 3 * coils);
}

export function springMass({ od, wire, coils, density = 7850 }) {
  const len = Math.PI * ((od - wire) / 1000) * coils;
  return len * Math.PI * (wire / 2000) ** 2 * density;
}

/**
 * Estimează lansarea: energia arcului între armat (armedLen) și desprindere (releaseLen),
 * minus pierderi (efficiency), împărțită la masele care se mișcă (microfon + piston + 1/3 din arc).
 */
export function launchEstimate({
  micMassKg,
  pistonMassKg = 0.012,
  spring,
  efficiency = 0.85,
  g = 9.81,
}) {
  const k = springRate(spring);
  const s1 = (spring.freeLen - spring.armedLen) / 1000;
  const s2 = (spring.freeLen - spring.releaseLen) / 1000;
  const E = 0.5 * k * (s1 ** 2 - s2 ** 2);
  const mSpring = springMass(spring);
  const mEff = micMassKg + pistonMassKg + mSpring / 3;
  const v = Math.sqrt((2 * efficiency * E) / mEff);
  return { k, E, mSpring, mEff, v, h: (v * v) / (2 * g) };
}

/** Estimarea masei microfonului din volumul STL (cm³) × densitatea PLA (g/cm³). */
export function micMassFromVolume(volumeCm3, densityGcm3 = 1.24) {
  return (volumeCm3 * densityGcm3) / 1000;
}
