import { checkoutPreviewBody } from '@apna-mart/validation';
import { ApiModule } from '../../utils/api-module';
import { buildCheckout } from './checkout.service';

export const checkoutModule = new ApiModule('/checkout', 'Checkout')
  .route('post', '/preview', { summary: 'Server-calculated totals and anything blocking the order', access: 'CUSTOMER', body: checkoutPreviewBody }, async ({ user, body }) => (await buildCheckout(user.id, body.addressId, body.couponCode)).preview);
