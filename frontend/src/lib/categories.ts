import type { Category } from './api';

/** Enum order and display labels (DEC-016, DESIGN-SYSTEM §13.3). */
export const CATEGORIES: readonly Category[] = [
  'CONCERT',
  'CONFERENCE',
  'SPORTS',
  'THEATRE',
  'COMEDY',
  'OTHER',
];

export const CATEGORY_LABELS: Record<Category, string> = {
  CONCERT: 'Concert',
  CONFERENCE: 'Conference',
  SPORTS: 'Sports',
  THEATRE: 'Theatre',
  COMEDY: 'Comedy',
  OTHER: 'Other',
};
