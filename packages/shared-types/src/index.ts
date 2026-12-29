export const ROLES = ['CUSTOMER', 'ADMIN', 'DELIVERY_PERSON'] as const;
export type Role = (typeof ROLES)[number];

export const ORDER_STATUSES = [
  'PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_DELIVERY', 'ASSIGNED',
  'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'REJECTED', 'DELIVERY_FAILED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PRODUCT_UNITS = ['kg', 'g', 'litre', 'ml', 'packet', 'piece', 'dozen'] as const;
export type ProductUnit = (typeof PRODUCT_UNITS)[number];

export const ADDRESS_LABELS = ['HOME', 'WORK', 'OTHER'] as const;
export type AddressLabel = (typeof ADDRESS_LABELS)[number];

export const BANNER_LINK_TYPES = ['PRODUCT', 'CATEGORY', 'COUPON', 'NONE'] as const;
export type BannerLinkType = (typeof BANNER_LINK_TYPES)[number];

export const COUPON_TYPES = ['FLAT', 'PERCENT', 'FREE_DELIVERY'] as const;
export type CouponType = (typeof COUPON_TYPES)[number];

export const UPLOAD_KINDS = ['products', 'categories', 'banners', 'branding', 'notifications'] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];

export const JOB_STATUSES = ['PENDING', 'PROCESSING', 'SENT', 'FAILED'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export type PaymentStatus = 'PENDING' | 'COLLECTED';
export type PaymentMethod = 'COD';
export type AppName = 'customer' | 'delivery';

export interface ApiSuccess<T> { success: true; message?: string; data: T }
export interface Pagination { page: number; limit: number; total: number; totalPages: number }
export interface ApiPage<T> { success: true; data: T[]; pagination: Pagination }
export interface ApiFailure {
  success: false; message: string; code: string;
  errors: { path?: string; message: string }[]; details?: unknown; requestId?: string;
}

export interface UserDto {
  id: string; name: string; phone: string; email?: string; role: Role; isActive: boolean;
  mustChangePassword: boolean; promoOptIn: boolean; deletionRequestedAt?: string; createdAt: string;
}
export interface SessionDto { user: UserDto; accessToken: string; refreshToken: string }

export interface AddressFields {
  fullName: string; phone: string; houseNumber: string; street: string; locality: string;
  landmark?: string; village?: string; city: string; state: string; pincode: string; instructions?: string;
}
export interface AddressDto extends AddressFields { id: string; label: AddressLabel; isDefault: boolean }

export interface CategoryDto {
  id: string; name: string; slug: string; imageKey: string; imageUrl: string; description?: string;
  displayOrder: number; isActive: boolean; archivedAt?: string; productCount?: number;
}
export interface ProductDto {
  id: string; name: string; slug: string; categoryId: string; categoryName?: string; imageKey: string; imageUrl: string;
  description?: string; searchKeywords: string[]; priceInPaise: number; unit: ProductUnit; unitValue: number;
  isActive: boolean; isFeatured: boolean; isPopular: boolean; displayOrder: number; archivedAt?: string; createdAt: string;
}
export interface BannerDto {
  id: string; title: string; subtitle?: string; imageKey: string; imageUrl: string; buttonText?: string;
  linkType: BannerLinkType; linkId?: string; displayOrder: number; isActive: boolean; startDate?: string; endDate?: string;
}

/** What a customer may know about a coupon. `value` is paise for FLAT, percent for PERCENT and 0 for FREE_DELIVERY; a limit of 0 means none. */
export interface CouponDto {
  id: string; code: string; title: string; description?: string; type: CouponType; value: number; maxDiscountInPaise: number;
  minimumOrderInPaise: number; firstOrderOnly: boolean; perCustomerLimit: number; endDate?: string;
}
export interface AdminCouponDto extends CouponDto {
  totalLimit: number; usedCount: number; discountGivenInPaise: number; isPublic: boolean; isActive: boolean; startDate?: string; createdAt: string;
}

export interface CartLineDto {
  productId: string; name: string; imageUrl: string; unit: ProductUnit; unitValue: number;
  priceInPaise: number; quantity: number; lineTotalInPaise: number; available: boolean;
}
export interface CartDto { items: CartLineDto[]; itemCount: number; subtotalInPaise: number }
export interface CheckoutIssue { code: string; message: string; productId?: string }
export interface CheckoutPreviewDto extends CartDto {
  deliveryChargeInPaise: number; discountInPaise: number; totalAmountInPaise: number; minimumOrderInPaise: number;
  /** The coupon taken into account, or why the one asked for does not apply. */
  coupon?: CouponDto; couponError?: string;
  freeDeliveryThresholdInPaise: number; canPlaceOrder: boolean; issues: CheckoutIssue[];
  paymentMethod: PaymentMethod; estimatedDeliveryMinutes?: number;
}

export interface OrderItemDto {
  productId: string; productName: string; productImageKey: string; imageUrl: string; unit: ProductUnit;
  unitValue: number; quantity: number; unitPriceInPaise: number; totalPriceInPaise: number;
}
export interface CancellationRequestDto {
  id: string; reason: string; status: 'PENDING' | 'APPROVED' | 'DECLINED'; note?: string; createdAt: string; resolvedAt?: string;
}
export interface OrderDto {
  id: string; orderNumber: string; customerId: string; items: OrderItemDto[]; itemCount: number;
  deliveryAddress: AddressFields; subtotalInPaise: number; deliveryChargeInPaise: number; discountInPaise: number; couponCode?: string; totalAmountInPaise: number;
  paymentMethod: PaymentMethod; paymentStatus: PaymentStatus; status: OrderStatus; deliveryPersonId?: string;
  customerInstructions?: string; deliveryNote?: string; cancellationReason?: string; rejectionReason?: string;
  failureReason?: string; assignedAt?: string; pickedUpAt?: string; failedAt?: string; deliveredAt?: string; collectedAt?: string; collectedAmountInPaise?: number;
  estimatedDeliveryMinutes?: number; cancellationRequest?: CancellationRequestDto; createdAt: string; updatedAt: string;
}
export interface TimelineEntryDto {
  id: string; previousStatus?: OrderStatus; newStatus: OrderStatus; updatedBy?: string; updatedByRole: Role;
  reason?: string; createdAt: string;
}
export interface ReorderResultDto { cart: CartDto; unavailable: string[]; priceChanged: string[] }

export interface NotificationDto {
  id: string; type: string; title: string; body: string; imageUrl?: string; data: Record<string, string>;
  readAt?: string; createdAt: string;
}
export interface CampaignDto {
  id: string; title: string; body: string; audience: 'ALL_OPTED_IN' | 'CUSTOMER'; status: JobStatus;
  recipients: number; pushSent: number; pushFailed: number; pushPending: number; createdAt: string;
}

export interface PublicSettingsDto {
  storeName: string; companyName: string; logoUrl?: string; storeAddress: string; contactNumber: string;
  whatsappNumber: string; supportEmail: string; openingTime: string; closingTime: string; enforceStoreHours: boolean;
  acceptingOrders: boolean; minimumOrderInPaise: number; deliveryChargeInPaise: number; freeDeliveryThresholdInPaise: number;
  estimatedDeliveryMinutes: number; currency: 'INR'; cancellationPolicy: string; privacyPolicy: string; termsAndConditions: string;
}
export interface SettingsDto extends PublicSettingsDto { logoKey?: string }

export interface DashboardSummaryDto {
  todayOrders: number; statusCounts: Record<OrderStatus, number>; todaySalesInPaise: number; monthSalesInPaise: number;
  todayCodInPaise: number; totalCustomers: number; activeProducts: number; activeCategories: number;
  rangeOrders: number; rangeSalesInPaise: number; pendingCancellationRequests: number;
}
export interface TrendPoint { date: string; orders: number; salesInPaise: number }
export interface PopularProductDto { productId: string; name: string; quantity: number; revenueInPaise: number }

export interface CustomerSummaryDto extends UserDto {
  deliveredOrders: number; deliveredValueInPaise: number; activeOrders: number;
  latestOrder?: { id: string; orderNumber: string; status: OrderStatus; createdAt: string };
}
export interface DeliveryDashboardDto {
  assignedToday: number; pendingPickups: number; activeDeliveries: number; completedToday: number;
  failedToday: number; codTodayInPaise: number;
}
export interface CollectionDayDto { date: string; orders: number; amountInPaise: number }
export interface CollectionsDto { days: CollectionDayDto[]; totalInPaise: number; totalOrders: number }
export interface PresignDto { uploadId: string; uploadUrl: string; method: 'PUT'; headers: Record<string, string>; expiresInSeconds: number }
export interface UploadResultDto { uploadId: string; key: string; url: string }
