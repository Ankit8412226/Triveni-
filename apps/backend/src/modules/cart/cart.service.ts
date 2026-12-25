import { Schema, model } from 'mongoose';
import type { CartDto, CartLineDto } from '@apna-mart/shared-types';
import { MAX_CART_LINES, MAX_QUANTITY } from '@apna-mart/validation';
import { subtotalOf } from '@apna-mart/shared-utils';
import { mediaUrl } from '../../services/storage';
import { badRequest, conflict, notFound } from '../../utils/errors';
import { ProductModel } from '../products/product.model';
import { sellableProducts } from '../products/product.service';

const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  items: [{ _id: false, productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true }, quantity: { type: Number, required: true, min: 1, max: MAX_QUANTITY } }],
  /** Guards against two devices, or an order and an edit, overwriting each other. */
  revision: { type: Number, default: 0, required: true },
}, { timestamps: true });
export const CartModel = model('Cart', schema);

export interface CartItem { productId: string; quantity: number }

export async function readCart(userId: string): Promise<{ items: CartItem[]; revision: number }> {
  const cart = await CartModel.findOne({ userId }).lean();
  return { items: (cart?.items ?? []).map((i) => ({ productId: String(i.productId), quantity: i.quantity })), revision: cart?.revision ?? 0 };
}

async function mutate(userId: string, change: (items: CartItem[]) => CartItem[] | Promise<CartItem[]>): Promise<CartDto> {
  await CartModel.updateOne({ userId }, { $setOnInsert: { items: [] } }, { upsert: true });
  for (let attempt = 0; attempt < 5; attempt++) {
    const { items, revision } = await readCart(userId);
    const next = await change(items);
    if (next.length > MAX_CART_LINES) throw badRequest('CART_FULL', `A cart can hold up to ${MAX_CART_LINES} different products`);
    const r = await CartModel.updateOne({ userId, revision }, { items: next, $inc: { revision: 1 } });
    if (r.modifiedCount) return describeCart(next);
  }
  throw conflict('CART_BUSY', 'Your cart is being updated. Please try again.');
}

export async function describeCart(items: CartItem[]): Promise<CartDto> {
  const ids = items.map((i) => i.productId);
  const [sellable, all] = await Promise.all([sellableProducts(ids), ProductModel.find({ _id: { $in: ids } }).lean()]);
  const any = new Map(all.map((p) => [String(p._id), p]));
  const lines: CartLineDto[] = [];
  for (const { productId, quantity } of items) {
    const p = any.get(productId);
    if (!p) continue;
    lines.push({ productId, name: p.name, imageUrl: await mediaUrl(p.imageKey), unit: p.unit, unitValue: p.unitValue, priceInPaise: p.priceInPaise, quantity, lineTotalInPaise: p.priceInPaise * quantity, available: sellable.has(productId) });
  }
  const available = lines.filter((l) => l.available);
  return { items: lines, itemCount: available.reduce((n, l) => n + l.quantity, 0), subtotalInPaise: subtotalOf(available) };
}

export const getCart = async (userId: string) => describeCart((await readCart(userId)).items);

const requireSellable = async (id: string) => { if (!(await sellableProducts([id])).size) throw badRequest('PRODUCT_UNAVAILABLE', 'This product is not available right now'); };

export async function addItem(userId: string, productId: string, quantity: number) {
  await requireSellable(productId);
  return mutate(userId, (items) => {
    const found = items.find((i) => i.productId === productId);
    if (!found) return [...items, { productId, quantity }];
    if (found.quantity + quantity > MAX_QUANTITY) throw badRequest('QUANTITY_LIMIT', `You can order up to ${MAX_QUANTITY} of one product`);
    return items.map((i) => (i === found ? { ...i, quantity: i.quantity + quantity } : i));
  });
}
export const setQuantity = (userId: string, productId: string, quantity: number) => mutate(userId, (items) => {
  if (!items.some((i) => i.productId === productId)) throw notFound('Cart item');
  return items.map((i) => (i.productId === productId ? { productId, quantity } : i));
});
export const removeItem = (userId: string, productId: string) => mutate(userId, (items) => items.filter((i) => i.productId !== productId));
export const clearCart = (userId: string) => mutate(userId, () => []);

/** Replaces the cart, or merges a guest cart at login keeping the larger quantity (safe to repeat). */
export async function replaceCart(userId: string, incoming: CartItem[], merge: boolean) {
  const known = new Set((await ProductModel.find({ _id: { $in: incoming.map((i) => i.productId) } }).select('_id').lean()).map((p) => String(p._id)));
  return mutate(userId, (items) => {
    const result = new Map(merge ? items.map((i) => [i.productId, i.quantity]) : []);
    for (const { productId, quantity } of incoming) if (known.has(productId)) result.set(productId, Math.max(quantity, merge ? result.get(productId) ?? 0 : 0));
    return [...result].map(([productId, quantity]) => ({ productId, quantity }));
  });
}
