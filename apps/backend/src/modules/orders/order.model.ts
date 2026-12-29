import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { ORDER_STATUSES, PRODUCT_UNITS, ROLES, type CancellationRequestDto, type OrderDto, type ProductUnit, type TimelineEntryDto } from '@apna-mart/shared-types';
import { mediaUrl } from '../../services/storage';
import { iso } from '../../utils/helpers';
import { addressFieldsDef, pickAddress } from '../addresses/address.model';

const paise = { type: Number, required: true, min: 0, validate: Number.isInteger } as const;
const schema = new Schema({
  orderNumber: { type: String, required: true, unique: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  // Snapshots: immutable, so later catalog or address edits cannot rewrite history.
  items: { type: [{ _id: false, productId: { type: Schema.Types.ObjectId, required: true }, productName: { type: String, required: true }, productImageKey: { type: String, required: true }, unit: { type: String, enum: PRODUCT_UNITS, required: true }, unitValue: { type: Number, required: true }, quantity: { type: Number, required: true, min: 1 }, unitPriceInPaise: paise, totalPriceInPaise: paise }], immutable: true, required: true },
  deliveryAddress: { type: new Schema(addressFieldsDef, { _id: false }), required: true, immutable: true },
  subtotalInPaise: { ...paise, immutable: true }, deliveryChargeInPaise: { ...paise, immutable: true },
  discountInPaise: { ...paise, default: 0, immutable: true }, couponId: { type: Schema.Types.ObjectId, ref: 'Coupon', immutable: true }, couponCode: { type: String, immutable: true }, totalAmountInPaise: { ...paise, immutable: true },
  paymentMethod: { type: String, enum: ['COD'], default: 'COD', required: true },
  paymentStatus: { type: String, enum: ['PENDING', 'COLLECTED'], default: 'PENDING', required: true },
  status: { type: String, enum: ORDER_STATUSES, default: 'PLACED', required: true },
  deliveryPersonId: { type: Schema.Types.ObjectId, ref: 'User' },
  customerInstructions: String, deliveryNote: String, cancellationReason: String, rejectionReason: String, failureReason: String,
  assignedAt: Date, pickedUpAt: Date, failedAt: Date, deliveredAt: Date, collectedAt: Date, collectedAmountInPaise: Number, collectedBy: Schema.Types.ObjectId,
  estimatedDeliveryMinutes: Number,
  idempotencyKey: { type: String, required: true },
}, { timestamps: true });
schema.index({ customerId: 1, idempotencyKey: 1 }, { unique: true });
schema.index({ customerId: 1, createdAt: -1 });
schema.index({ status: 1, createdAt: -1 });
schema.index({ createdAt: -1 });
schema.index({ deliveryPersonId: 1, status: 1 });
schema.index({ couponId: 1 }, { sparse: true });
schema.index({ deliveredAt: -1 }, { sparse: true });
schema.index({ 'items.productImageKey': 1 });
interface OrderItem {
  productId: Types.ObjectId; productName: string; productImageKey: string; unit: ProductUnit; unitValue: number;
  quantity: number; unitPriceInPaise: number; totalPriceInPaise: number;
}
export type Order = Omit<InferSchemaType<typeof schema>, 'items'> & { items: OrderItem[] };
export const OrderModel = model('Order', schema);

const history = new Schema({
  orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true }, previousStatus: { type: String, enum: ORDER_STATUSES }, newStatus: { type: String, enum: ORDER_STATUSES, required: true },
  updatedBy: { type: Schema.Types.ObjectId, required: true }, updatedByRole: { type: String, enum: ROLES, required: true }, reason: String,
}, { timestamps: { createdAt: true, updatedAt: false } });
history.index({ orderId: 1, createdAt: 1 });
export const OrderStatusHistoryModel = model('OrderStatusHistory', history);

const cancellation = new Schema({
  orderId: { type: Schema.Types.ObjectId, required: true }, customerId: { type: Schema.Types.ObjectId, required: true }, reason: { type: String, required: true },
  status: { type: String, enum: ['PENDING', 'APPROVED', 'DECLINED'], default: 'PENDING', required: true }, note: String, resolvedBy: Schema.Types.ObjectId, resolvedAt: Date,
}, { timestamps: true });
cancellation.index({ orderId: 1 }, { unique: true, partialFilterExpression: { status: 'PENDING' } });
cancellation.index({ status: 1 });
export const CancellationRequestModel = model('CancellationRequest', cancellation);

const counter = new Schema({ _id: { type: String, required: true }, seq: { type: Number, default: 0, required: true } });
export const CounterModel = model('Counter', counter);

type WithId<T> = T & { _id: unknown };
export async function toOrderDto(o: WithId<Order>, request?: WithId<InferSchemaType<typeof cancellation>> | null): Promise<OrderDto> {
  const cancellationRequest: CancellationRequestDto | undefined = request ? { id: String(request._id), reason: request.reason, status: request.status, note: request.note ?? undefined, createdAt: iso(request.createdAt)!, resolvedAt: iso(request.resolvedAt) } : undefined;
  return {
    id: String(o._id), orderNumber: o.orderNumber, customerId: String(o.customerId), itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
    items: await Promise.all(o.items.map(async (i) => ({ productId: String(i.productId), productName: i.productName, productImageKey: i.productImageKey, imageUrl: await mediaUrl(i.productImageKey), unit: i.unit, unitValue: i.unitValue, quantity: i.quantity, unitPriceInPaise: i.unitPriceInPaise, totalPriceInPaise: i.totalPriceInPaise }))),
    deliveryAddress: pickAddress(o.deliveryAddress), subtotalInPaise: o.subtotalInPaise, deliveryChargeInPaise: o.deliveryChargeInPaise, discountInPaise: o.discountInPaise ?? 0, couponCode: o.couponCode ?? undefined, totalAmountInPaise: o.totalAmountInPaise,
    paymentMethod: o.paymentMethod, paymentStatus: o.paymentStatus, status: o.status, deliveryPersonId: o.deliveryPersonId ? String(o.deliveryPersonId) : undefined,
    customerInstructions: o.customerInstructions ?? undefined, deliveryNote: o.deliveryNote ?? undefined, cancellationReason: o.cancellationReason ?? undefined, rejectionReason: o.rejectionReason ?? undefined, failureReason: o.failureReason ?? undefined,
    assignedAt: iso(o.assignedAt), pickedUpAt: iso(o.pickedUpAt), failedAt: iso(o.failedAt), deliveredAt: iso(o.deliveredAt), collectedAt: iso(o.collectedAt), collectedAmountInPaise: o.collectedAmountInPaise ?? undefined,
    estimatedDeliveryMinutes: o.estimatedDeliveryMinutes ?? undefined, cancellationRequest, createdAt: iso(o.createdAt)!, updatedAt: iso(o.updatedAt)!,
  };
}
export const toTimelineDto = (h: WithId<InferSchemaType<typeof history>>): TimelineEntryDto => ({ id: String(h._id), previousStatus: h.previousStatus ?? undefined, newStatus: h.newStatus, updatedBy: String(h.updatedBy), updatedByRole: h.updatedByRole, reason: h.reason ?? undefined, createdAt: iso(h.createdAt)! });
