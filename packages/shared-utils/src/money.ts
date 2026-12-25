import type { ProductUnit } from '@apna-mart/shared-types';

/** Integer paise -> "₹1,240" or "₹12.50". */
export function formatPaise(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(Math.round(paise));
  const rupees = String(Math.floor(abs / 100));
  const last3 = rupees.slice(-3);
  const rest = rupees.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const cents = abs % 100;
  return `${sign}₹${rest ? `${rest},` : ''}${last3}${cents ? `.${String(cents).padStart(2, '0')}` : ''}`;
}

export const rupeesToPaise = (rupees: number): number => Math.round(rupees * 100);

export const formatUnit = (unitValue: number, unit: ProductUnit): string =>
  `${unitValue} ${(unit === 'piece' || unit === 'packet') && unitValue > 1 ? `${unit}s` : unit}`;

export interface PricedLine { priceInPaise: number; quantity: number }
export interface DeliveryRules { deliveryChargeInPaise: number; freeDeliveryThresholdInPaise: number }

export const subtotalOf = (lines: PricedLine[]): number => lines.reduce((sum, l) => sum + l.priceInPaise * l.quantity, 0);

/** A threshold of 0 means free delivery is switched off, not that everything is free. */
export function deliveryChargeFor(subtotal: number, rules: DeliveryRules): number {
  if (subtotal <= 0) return 0;
  if (rules.freeDeliveryThresholdInPaise > 0 && subtotal >= rules.freeDeliveryThresholdInPaise) return 0;
  return rules.deliveryChargeInPaise;
}
