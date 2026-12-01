// Monthly audience snapshot: visitors, November 2026.
// Refresh on each month's first day using the complete previous calendar month.
// Metrica and Tilda monthly reports; source limits: docs/practice-audience.md.
// Missing counters use the measured median, explicitly approved by the author.
// These are relative weights, not live analytics and not a quality ranking.
export const audiencePeriod = { start: '2026-11-01', end: '2026-11-30' };
export const neutralAudienceProjects = ['dd-camp'];
export const audienceWeights = {
  'ks-fish': 0.536173338230,
  'eleven': 0.149467499082,
  'herman': 0.014322438487,
  'tarski': 0.024237972824,
  'hotline-camp': 0.013955196474,
  'krainiuk': 0.043701799486,
  'shirokostup': 0.001101726037,
  'dusty': 0.111641571796,
  'dd-camp': 0.043701799486,
  'doronin': 0.061696658098,
};

// Every project has a base mass; monthly audience adds a gentle logarithmic share.
// Measure the reference before including neutral substitutes.
const measured = Object.entries(audienceWeights)
  .filter(([id]) => !neutralAudienceProjects.includes(id))
  .map(([, weight]) => weight).sort((a, b) => a - b);
const middle = Math.floor(measured.length / 2);
const median = (measured[middle] + measured[Math.floor((measured.length - 1) / 2)]) / 2;
export const audienceMassWeights = Object.fromEntries(Object.entries(audienceWeights)
  .map(([id, audience]) => [id, 1 + Math.log1p(audience / median)]));

// Visible area, not diameter, follows the same mass. The median project's
// diameter remains the reference across months and all three renderers.
export const audienceSizeScales = Object.fromEntries(Object.entries(audienceMassWeights)
  .map(([id, mass]) => [id, Math.sqrt(mass / (1 + Math.LN2))]));
