import type { CouponDto, ProductUnit } from '@apna-mart/shared-types';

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

type CouponRules = Pick<CouponDto, 'type' | 'value' | 'maxDiscountInPaise' | 'minimumOrderInPaise'>;
/** Why the coupon gives nothing on this bill, or null when it does. */
export function couponProblem(c: CouponRules, subtotal: number, delivery: number): string | null {
  if (subtotal < c.minimumOrderInPaise) return `Add ${formatPaise(c.minimumOrderInPaise - subtotal)} more to use this coupon`;
  if (c.type === 'FREE_DELIVERY' && !delivery) return 'Delivery is already free on this order';
  return couponDiscount(c, subtotal, delivery) ? null : 'This order is too small for this coupon';
}
/** Money off, never more than the items cost. Percentages are rounded down to a whole rupee, because customers pay in cash. */
export function couponDiscount(c: CouponRules, subtotal: number, delivery: number): number {
  if (subtotal < c.minimumOrderInPaise) return 0;
  if (c.type === 'FREE_DELIVERY') return delivery;
  const off = c.type === 'FLAT' ? c.value : Math.floor((subtotal * c.value) / 10_000) * 100;
  return Math.min(off, subtotal, c.type === 'PERCENT' && c.maxDiscountInPaise ? c.maxDiscountInPaise : Infinity);
}
/** The short promise on a coupon, such as "₹50 off" or "10% off, up to ₹100". */
export const couponOffer = (c: CouponRules) => (c.type === 'FREE_DELIVERY' ? 'Free delivery' : c.type === 'FLAT' ? `${formatPaise(c.value)} off` : `${c.value}% off${c.maxDiscountInPaise ? `, up to ${formatPaise(c.maxDiscountInPaise)}` : ''}`);
