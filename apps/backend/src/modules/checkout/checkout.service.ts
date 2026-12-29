import type { CheckoutIssue, CheckoutPreviewDto } from '@apna-mart/shared-types';
import { couponDiscount, deliveryChargeFor, formatPaise } from '@apna-mart/shared-utils';
import { AddressModel } from '../addresses/address.model';
import { describeCart, readCart } from '../cart/cart.service';
import { findUsableCoupon } from '../coupons/coupon.service';
import { closedReason, getSettings } from '../settings/settings.model';

/** The one place totals are worked out. Placing an order uses the same function, so preview and charge cannot differ. */
export async function buildCheckout(userId: string, addressId?: string, couponCode?: string) {
  const [stored, settings] = await Promise.all([readCart(userId), getSettings()]);
  const cart = await describeCart(stored.items);
  const issues: CheckoutIssue[] = [];
  const closed = closedReason(settings);
  if (closed) issues.push({ code: 'STORE_CLOSED', message: closed });
  if (!cart.items.length) issues.push({ code: 'EMPTY_CART', message: 'Your cart is empty' });
  for (const l of cart.items) if (!l.available) issues.push({ code: 'PRODUCT_UNAVAILABLE', message: `${l.name} is no longer available. Remove it to continue.`, productId: l.productId });
  if (cart.itemCount && cart.subtotalInPaise < settings.minimumOrderInPaise) issues.push({ code: 'MINIMUM_NOT_MET', message: `Add ${formatPaise(settings.minimumOrderInPaise - cart.subtotalInPaise)} more to reach the ${formatPaise(settings.minimumOrderInPaise)} minimum` });
  const address = addressId ? await AddressModel.findOne({ _id: addressId, userId }).lean() : null;
  if (!address) issues.push({ code: 'ADDRESS_REQUIRED', message: 'Choose a delivery address' });

  const deliveryChargeInPaise = deliveryChargeFor(cart.subtotalInPaise, settings);
  // Asked after the cart is read: an order placed in between has already changed the cart's revision, so it cannot slip past the limits.
  const found = couponCode && cart.itemCount ? await findUsableCoupon(couponCode, userId, cart.subtotalInPaise, deliveryChargeInPaise) : null;
  const discountInPaise = found?.coupon ? couponDiscount(found.coupon, cart.subtotalInPaise, deliveryChargeInPaise) : 0;
  const preview: CheckoutPreviewDto = {
    ...cart, deliveryChargeInPaise, discountInPaise, coupon: found?.coupon, couponError: found?.error, totalAmountInPaise: cart.subtotalInPaise + deliveryChargeInPaise - discountInPaise, minimumOrderInPaise: settings.minimumOrderInPaise,
    freeDeliveryThresholdInPaise: settings.freeDeliveryThresholdInPaise, canPlaceOrder: !issues.length, issues, paymentMethod: 'COD',
    estimatedDeliveryMinutes: settings.estimatedDeliveryMinutes || undefined,
  };
  return { preview, address, revision: stored.revision };
}
