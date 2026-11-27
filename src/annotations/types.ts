export type CategoryId = 'interes' | 'mision' | 'coleccionable' | 'tienda' | 'vehiculo' | 'otro';

export interface Category {
  /** Stored in annotations: never rename. The visible label is translated. */
  id: CategoryId;
  /** Pin fill. Chosen to stay legible on ocean, land and city, day and night. */
  color: string;
}

export const CATEGORIES: readonly Category[] = [
  { id: 'interes', color: '#ff5c8a' },
  { id: 'mision', color: '#ffb020' },
  { id: 'coleccionable', color: '#a47bff' },
  { id: 'tienda', color: '#2fd08a' },
  { id: 'vehiculo', color: '#ff7a3d' },
  { id: 'otro', color: '#e8eef3' },
];

/** Translation key of a category's visible name. */
export const categoryKey = (id: CategoryId) => `category.${id}` as const;

export const CATEGORY_BY_ID: Record<CategoryId, Category> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, Category>;

export const DEFAULT_CATEGORY: CategoryId = 'interes';

export interface Annotation {
  id: string;
  lat: number;
  lng: number;
  title: string;
  description: string;
  category: CategoryId;
  completed: boolean;
  /** Epoch milliseconds. */
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
}

/** The user's progress with one easter egg (see src/eggs), keyed by egg id. */
export interface EggProgress {
  /** Epoch milliseconds when it was marked as found. */
  foundAt: number;
}

export interface AnnotationsDocument {
  version: 1;
  /** Epoch milliseconds of the last change. */
  updatedAt: number;
  annotations: Annotation[];
  /** Easter eggs marked as found. Optional in files written before it existed. */
  eggs: Record<string, EggProgress>;
}

export const TITLE_MAX = 120;
export const DESCRIPTION_MAX = 4000;
