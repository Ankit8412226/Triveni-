import type { OrderStatus, Role } from '@apna-mart/shared-types';

/** Single source of truth for who may move an order where. The backend enforces it; UIs read it to choose buttons. */
export const ORDER_TRANSITIONS: Record<OrderStatus, Partial<Record<OrderStatus, readonly Role[]>>> = {
  PLACED: { ACCEPTED: ['ADMIN'], REJECTED: ['ADMIN'], CANCELLED: ['ADMIN', 'CUSTOMER'] },
  ACCEPTED: { PREPARING: ['ADMIN'], CANCELLED: ['ADMIN'] },
  PREPARING: { READY_FOR_DELIVERY: ['ADMIN'], CANCELLED: ['ADMIN'] },
  READY_FOR_DELIVERY: { ASSIGNED: ['ADMIN'], CANCELLED: ['ADMIN'] },
  ASSIGNED: { OUT_FOR_DELIVERY: ['DELIVERY_PERSON'], CANCELLED: ['ADMIN'] },
  OUT_FOR_DELIVERY: { DELIVERED: ['DELIVERY_PERSON'], DELIVERY_FAILED: ['DELIVERY_PERSON'] },
  DELIVERY_FAILED: { ASSIGNED: ['ADMIN'], CANCELLED: ['ADMIN'] },
  DELIVERED: {},
  CANCELLED: {},
  REJECTED: {},
};

export const canTransition = (from: OrderStatus, to: OrderStatus, role: Role): boolean =>
  ORDER_TRANSITIONS[from][to]?.includes(role) ?? false;

export const ACTIVE_STATUSES: OrderStatus[] = [
  'PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_DELIVERY', 'ASSIGNED', 'OUT_FOR_DELIVERY', 'DELIVERY_FAILED',
];
export const CLOSED_STATUSES: OrderStatus[] = ['DELIVERED', 'CANCELLED', 'REJECTED'];
/** Statuses where a customer must ask the store instead of cancelling directly. */
export const CANCEL_REQUEST_STATUSES: OrderStatus[] = ['ACCEPTED', 'PREPARING', 'READY_FOR_DELIVERY', 'ASSIGNED'];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: 'Placed', ACCEPTED: 'Accepted', PREPARING: 'Preparing', READY_FOR_DELIVERY: 'Ready for delivery',
  ASSIGNED: 'Assigned', OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Delivered', CANCELLED: 'Cancelled',
  REJECTED: 'Rejected', DELIVERY_FAILED: 'Delivery failed',
};
