import { z } from 'zod';
import { ADDRESS_LABELS, BANNER_LINK_TYPES, COUPON_TYPES, ORDER_STATUSES, PRODUCT_UNITS, UPLOAD_KINDS } from '@apna-mart/shared-types';

export const MAX_QUANTITY = 99;
export const MAX_CART_LINES = 100;
export const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const text = (max: number, label = 'This field') => z.string().trim().min(1, `${label} is required`).max(max);
/** Empty form inputs mean "not provided". */
const optionalText = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
export const phone = z.string().trim().transform((v) => v.replace(/[\s-]/g, '').replace(/^(\+91|0)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'));
// bcrypt ignores input past 72 bytes, so longer passwords are refused rather than silently truncated.
export const password = z.string().min(8, 'Use at least 8 characters').max(72, 'Use at most 72 characters')
  .refine((v) => /[a-z]/i.test(v) && /\d/.test(v), 'Include at least one letter and one number');
export const pincode = z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code');
const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)');
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date');
const paise = z.number().int().min(0).max(100_000_000);
const queryBool = z.enum(['true', 'false']).transform((v) => v === 'true');

export const idParams = z.object({ id: objectId });
export const productIdParams = z.object({ productId: objectId });
export const pageQuery = z.object({ page: z.coerce.number().int().min(1).max(10_000).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) });
export const dateRangeQuery = z.object({ from: dateKey.optional(), to: dateKey.optional() });

// Auth
export const registerBody = z.object({ name: text(80, 'Name'), phone, password, promoOptIn: z.boolean().default(false) });
export const phoneLoginBody = z.object({ phone, password: z.string().min(1, 'Password is required').max(200) });
export const adminLoginBody = z.object({ email: z.email().trim().toLowerCase(), password: z.string().min(1, 'Password is required').max(200) });
export const refreshBody = z.object({ refreshToken: z.string().max(500).optional() });
export const changePasswordBody = z.object({ currentPassword: z.string().min(1, 'Current password is required').max(200), newPassword: password });
export const updateProfileBody = z.object({ name: text(80, 'Name'), email: z.union([z.literal(''), z.email()]).optional().transform((v) => v || undefined), promoOptIn: z.boolean() }).partial();

// Addresses
export const addressBody = z.object({
  fullName: text(80, 'Full name'), phone, houseNumber: text(60, 'House or flat number'), street: text(120, 'Street'),
  locality: text(120, 'Area'), landmark: optionalText(120), village: optionalText(80), city: text(80, 'City'), state: text(80, 'State'),
  pincode, label: z.enum(ADDRESS_LABELS).default('HOME'), instructions: optionalText(300), isDefault: z.boolean().optional(),
});

// Catalog. .partial() keeps defaults, so defaults live only on the create schemas.
const categoryFields = z.object({ name: text(60, 'Name'), imageKey: text(300, 'Image'), description: optionalText(500), displayOrder: z.number().int().min(0).max(9999), isActive: z.boolean() });
export const categoryBody = categoryFields.extend({ displayOrder: categoryFields.shape.displayOrder.default(0), isActive: z.boolean().default(true) });
export const categoryPatch = categoryFields.partial();
const productFields = z.object({
  name: text(100, 'Name'), categoryId: objectId, imageKey: text(300, 'Image'), description: optionalText(1000),
  searchKeywords: z.array(z.string().trim().min(1).max(40)).max(20), priceInPaise: z.number().int().min(1, 'Price must be above zero').max(10_000_000),
  unit: z.enum(PRODUCT_UNITS), unitValue: z.number().positive().max(10_000), isActive: z.boolean(), isFeatured: z.boolean(), isPopular: z.boolean(),
  displayOrder: z.number().int().min(0).max(9999),
});
export const productBody = productFields.extend({
  searchKeywords: productFields.shape.searchKeywords.default([]), isActive: z.boolean().default(true), isFeatured: z.boolean().default(false),
  isPopular: z.boolean().default(false), displayOrder: productFields.shape.displayOrder.default(0),
});
export const productPatch = productFields.partial();
export const statusBody = z.object({ isActive: z.boolean() });
export const bulkStatusBody = z.object({ ids: z.array(objectId).min(1).max(200), isActive: z.boolean() });
export const archiveCategoryQuery = z.object({ moveTo: objectId.optional() });
export const productListQuery = pageQuery.extend({
  q: z.string().trim().max(80).optional(), categoryId: objectId.optional(), featured: queryBool.optional(), popular: queryBool.optional(),
  sort: z.enum(['default', 'price_asc', 'price_desc', 'name']).default('default'),
});
export const adminProductListQuery = pageQuery.extend({
  q: z.string().trim().max(80).optional(), categoryId: objectId.optional(), isActive: queryBool.optional(), archived: queryBool.optional(),
  sort: z.enum(['displayOrder', 'name', '-name', 'priceInPaise', '-priceInPaise', 'createdAt', '-createdAt']).default('displayOrder'),
});
const bannerFields = z.object({
  title: text(80, 'Title'), subtitle: optionalText(140), imageKey: text(300, 'Image'), buttonText: optionalText(24),
  linkType: z.enum(BANNER_LINK_TYPES), linkId: objectId.nullish(), displayOrder: z.number().int().min(0).max(9999), isActive: z.boolean(),
  startDate: z.iso.datetime().nullish(), endDate: z.iso.datetime().nullish(),
});
export const bannerBody = bannerFields.extend({ linkType: z.enum(BANNER_LINK_TYPES).default('NONE'), displayOrder: bannerFields.shape.displayOrder.default(0), isActive: z.boolean().default(true) });
export const bannerPatch = bannerFields.partial();

// Coupons
export const couponCode = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, 'Use 3 to 20 letters and numbers, without spaces');
export const couponCheckBody = z.object({ code: couponCode });
export const couponListQuery = z.object({ id: objectId.optional() });
export const couponBody = z.object({
  code: couponCode, title: text(60, 'Title'), description: optionalText(200), type: z.enum(COUPON_TYPES), value: z.number().int().min(0).max(10_000_000), maxDiscountInPaise: paise.default(0),
  minimumOrderInPaise: paise.default(0), firstOrderOnly: z.boolean().default(false), perCustomerLimit: z.number().int().min(0).max(1000).default(1), totalLimit: z.number().int().min(0).max(1_000_000).default(0),
  isPublic: z.boolean().default(true), isActive: z.boolean().default(true), startDate: z.iso.datetime().nullish(), endDate: z.iso.datetime().nullish(),
}).superRefine((v, ctx) => {
  const bad = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (v.type === 'FLAT' && v.value < 100) bad('value', 'Give at least ₹1 off');
  if (v.type === 'PERCENT' && (v.value < 1 || v.value > 90)) bad('value', 'Use 1 to 90 percent');
  // Without this a small order could cost nothing.
  if (v.type === 'FLAT' && v.minimumOrderInPaise <= v.value) bad('minimumOrderInPaise', 'Must be more than the discount');
  if (v.startDate && v.endDate && v.startDate >= v.endDate) bad('endDate', 'Must be after the start');
});

// Cart, checkout and orders
const quantity = z.number().int().min(1, 'Quantity must be at least 1').max(MAX_QUANTITY, `Maximum ${MAX_QUANTITY} per item`);
export const cartItemBody = z.object({ productId: objectId, quantity: quantity.default(1) });
export const cartQuantityBody = z.object({ quantity });
export const cartReplaceBody = z.object({ items: z.array(z.object({ productId: objectId, quantity })).max(MAX_CART_LINES), merge: z.boolean().default(false) });
export const checkoutPreviewBody = z.object({ addressId: objectId.optional(), couponCode: couponCode.optional() });
export const placeOrderBody = z.object({
  addressId: objectId, customerInstructions: optionalText(500), paymentMethod: z.literal('COD').default('COD'), couponCode: couponCode.optional(),
  /** The total the customer reviewed. Only compared with the server's own total, never charged. */
  expectedTotalInPaise: paise,
});
export const reasonBody = z.object({ reason: z.string().trim().min(3, 'Give a short reason').max(300) });
export const customerOrdersQuery = pageQuery.extend({ filter: z.enum(['all', 'active', 'delivered', 'cancelled']).default('all') });
export const adminOrdersQuery = pageQuery.extend({
  status: z.enum(ORDER_STATUSES).optional(), q: z.string().trim().max(80).optional(), from: dateKey.optional(), to: dateKey.optional(),
  customerId: objectId.optional(), cancellationRequested: queryBool.optional(),
});
export const adminStatusBody = z.object({ status: z.enum(['PREPARING', 'READY_FOR_DELIVERY']) });
export const resolveCancellationBody = z.object({ approve: z.boolean(), note: optionalText(300) });
export const deliveryNoteBody = z.object({ deliveryNote: z.string().trim().max(300) });

// Delivery
export const deliveredBody = z.object({ codCollected: z.literal(true, 'Confirm the cash was collected'), collectedAmountInPaise: paise });
export const deliveryOrdersQuery = pageQuery.extend({ scope: z.enum(['open', 'pickup', 'active']).default('open') });
export const deliveryHistoryQuery = pageQuery.extend({ status: z.enum(['DELIVERED', 'DELIVERY_FAILED']).optional(), from: dateKey.optional(), to: dateKey.optional() });
export const createRiderBody = z.object({ name: text(80, 'Name'), phone, password });
export const updateRiderBody = z.object({ name: text(80, 'Name'), phone, password, isActive: z.boolean() }).partial();

// Admin
export const customersQuery = pageQuery.extend({ hasActiveOrder: queryBool.optional(), q: z.string().trim().max(80).optional(), isActive: queryBool.optional() });
export const sendNotificationBody = z.object({
  audience: z.enum(['ALL_OPTED_IN', 'CUSTOMER']), customerId: objectId.optional(), title: text(60, 'Title'), body: text(180, 'Message'),
  imageKey: z.string().max(300).optional(), linkType: z.enum(BANNER_LINK_TYPES).default('NONE'), linkId: objectId.optional(),
  confirmBulk: z.boolean().default(false),
}).superRefine((v, ctx) => {
  if (v.audience === 'CUSTOMER' && !v.customerId) ctx.addIssue({ code: 'custom', path: ['customerId'], message: 'Choose a customer' });
  if (v.audience === 'ALL_OPTED_IN' && !v.confirmBulk) ctx.addIssue({ code: 'custom', path: ['confirmBulk'], message: 'Bulk sending must be confirmed' });
  if (v.linkType !== 'NONE' && !v.linkId) ctx.addIssue({ code: 'custom', path: ['linkId'], message: 'Choose what to link to' });
});
export const settingsPatch = z.object({
  storeName: text(80, 'Store name'), companyName: text(80, 'Company name'), logoKey: z.string().max(300).nullable(), storeAddress: z.string().trim().max(300),
  contactNumber: z.union([z.literal(''), phone]), whatsappNumber: z.union([z.literal(''), phone]), supportEmail: z.union([z.literal(''), z.email()]),
  openingTime: timeOfDay, closingTime: timeOfDay, enforceStoreHours: z.boolean(), acceptingOrders: z.boolean(), minimumOrderInPaise: paise,
  deliveryChargeInPaise: paise, freeDeliveryThresholdInPaise: paise, estimatedDeliveryMinutes: z.number().int().min(0).max(10_080),
  cancellationPolicy: z.string().max(20_000), privacyPolicy: z.string().max(20_000), termsAndConditions: z.string().max(20_000),
}).partial();

// Devices and uploads
export const deviceBody = z.object({ token: z.string().regex(/^Expo(nent)?PushToken\[[^\]]+\]$/, 'Invalid Expo push token'), platform: z.enum(['android', 'ios']), app: z.enum(['customer', 'delivery']) });
export const presignBody = z.object({ kind: z.enum(UPLOAD_KINDS), entityId: objectId.optional(), contentType: z.enum(IMAGE_MIME_TYPES), sizeInBytes: z.number().int().min(1).max(MAX_IMAGE_BYTES, 'Image must be 5 MB or smaller') });
export const confirmUploadBody = z.object({ uploadId: objectId });
