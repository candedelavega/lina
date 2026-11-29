import type { Category, CatKind } from './types';
import { uid } from './types';

type Seed = [name: string, icon: string, kind: CatKind];

export const PERSONAL_CATEGORIES: Seed[] = [
  ['Supermercado', '🛒', 'expense'],
  ['Comida y salidas', '🍝', 'expense'],
  ['Transporte', '🚌', 'expense'],
  ['Casa y servicios', '🏠', 'expense'],
  ['Salud', '💊', 'expense'],
  ['Gimnasio', '🧘', 'expense'],
  ['Ropa y belleza', '💄', 'expense'],
  ['Ocio', '🎬', 'expense'],
  ['Educación', '📚', 'expense'],
  ['Regalos', '🎁', 'expense'],
  ['Otros gastos', '✨', 'expense'],
  ['Sueldo', '💼', 'income'],
  ['Trabajos extra', '🌱', 'income'],
  ['Regalos recibidos', '💝', 'income'],
  ['Otros ingresos', '🌷', 'income'],
];

/** Categorías opcionales para un emprendimiento (por ejemplo, el espacio LINA). */
export const BUSINESS_CATEGORIES: Seed[] = [
  ['Ventas', '🛍️', 'income'],
  ['Mercadería', '📦', 'expense'],
  ['Envíos', '🚚', 'expense'],
  ['Embalaje', '🎀', 'expense'],
  ['Publicidad', '📣', 'expense'],
  ['Comisiones', '💳', 'expense'],
];

export const BASIC_CATEGORIES: Seed[] = [
  ['Otros gastos', '✨', 'expense'],
  ['Otros ingresos', '🌷', 'income'],
];

export const makeCategories = (spaceId: string, seeds: Seed[]): Category[] => {
  const now = Date.now();
  return seeds.map(([name, icon, kind], i) => ({ id: uid(), spaceId, name, icon, kind, createdAt: now + i }));
};

export const ACCOUNT_SUGGESTIONS = ['Efectivo', 'Banco', 'Mercado Pago'];
export const ICON_CHOICES = ['✨', '🛒', '🍝', '☕', '🚌', '🚕', '🏠', '💡', '📱', '💊', '🧘', '💄', '👗', '🎬', '📚', '🎁', '🐾', '✈️', '🌷', '💼', '🛍️', '📦', '🚚', '🎀', '📣', '💳', '🌱', '💝'];
