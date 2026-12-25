import { cartItemBody, cartQuantityBody, cartReplaceBody, productIdParams } from '@apna-mart/validation';
import { ApiModule } from '../../utils/api-module';
import * as cart from './cart.service';

export const cartModule = new ApiModule('/cart', 'Cart')
  .route('get', '', { summary: 'My cart with current prices', access: 'CUSTOMER' }, ({ user }) => cart.getCart(user.id))
  .route('put', '', { summary: 'Replace the cart, or merge a guest cart after login', access: 'CUSTOMER', body: cartReplaceBody }, ({ user, body }) => cart.replaceCart(user.id, body.items, body.merge))
  .route('post', '/items', { summary: 'Add a product (adds to the existing quantity)', access: 'CUSTOMER', body: cartItemBody }, ({ user, body }) => cart.addItem(user.id, body.productId, body.quantity))
  .route('patch', '/items/:productId', { summary: 'Set a quantity', access: 'CUSTOMER', params: productIdParams, body: cartQuantityBody }, ({ user, params, body }) => cart.setQuantity(user.id, params.productId, body.quantity))
  .route('delete', '/items/:productId', { summary: 'Remove a product', access: 'CUSTOMER', params: productIdParams }, ({ user, params }) => cart.removeItem(user.id, params.productId))
  .route('delete', '', { summary: 'Empty the cart', access: 'CUSTOMER' }, ({ user }) => cart.clearCart(user.id));
