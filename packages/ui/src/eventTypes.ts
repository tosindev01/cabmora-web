/**
 * Standard Cabmora event categories used across project creation,
 * editing, and client inquiry/booking forms.
 */
export const CABMORA_EVENT_TYPES = [
  'Corporate & Business Events',
  'Weddings & Engagements',
  'Birthday & Private Celebrations',
  'Religious & Church Events',
  'Entertainment & Social Events',
  'Educational Events',
  'Political & Community Events',
  'Sports Events',
  'Media & Creative Productions',
  'Other Events',
] as const;

export type CabmoraEventType = (typeof CABMORA_EVENT_TYPES)[number];
