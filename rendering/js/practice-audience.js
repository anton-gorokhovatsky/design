// Monthly audience snapshot: visitors, December 2026.
// Refresh on each month's first day using the complete previous calendar month.
// Metrica and Tilda monthly reports; source limits: docs/practice-audience.md.
// Only the two camps use the median. Hotline Camp is archived.
// These are relative weights, not live analytics and not a quality ranking.
export const audiencePeriod = { start: '2026-12-01', end: '2026-12-31' };
export const neutralAudienceProjects = ['dd-camp', 'hotline-camp'];
export const audienceWeights = {
  'ks-fish': 0.580569227477,
  'eleven': 0.252514444682,
  'herman': 0.006419858763,
  'tarski': 0.007917825808,
  'hotline-camp': 0.026321420929,
  'krainiuk': 0.022469505671,
  'shirokostup': 0.001069976461,
  'dusty': 0.046222983094,
  'dd-camp': 0.026321420929,
  'doronin': 0.030173336187,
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
