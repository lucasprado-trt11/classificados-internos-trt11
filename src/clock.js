// Relógio injetável: permite testar prazos (RF06) de forma determinística.
let fixo = null;

export const clock = {
  now: () => (fixo ? new Date(fixo) : new Date()),
  iso: () => clock.now().toISOString(),
  set: (iso) => { fixo = iso; },
  reset: () => { fixo = null; },
};
