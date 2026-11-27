export type CategoryId = 'interes' | 'mision' | 'coleccionable' | 'tienda' | 'vehiculo' | 'otro';

export interface Category {
  id: CategoryId;
  label: string;
  /** Pin fill. Chosen to stay legible on ocean, land and city, day and night. */
  color: string;
}

export const CATEGORIES: readonly Category[] = [
  { id: 'interes', label: 'Interés', color: '#ff5c8a' },
  { id: 'mision', label: 'Misión', color: '#ffb020' },
  { id: 'coleccionable', label: 'Coleccionable', color: '#a47bff' },
  { id: 'tienda', label: 'Tienda', color: '#2fd08a' },
  { id: 'vehiculo', label: 'Vehículo', color: '#ff7a3d' },
  { id: 'otro', label: 'Otro', color: '#e8eef3' },
];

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

export interface AnnotationsDocument {
  version: 1;
  /** Epoch milliseconds of the last change. */
  updatedAt: number;
  annotations: Annotation[];
}

export const TITLE_MAX = 120;
export const DESCRIPTION_MAX = 4000;
