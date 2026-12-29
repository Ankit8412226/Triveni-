# Database schema

MongoDB with Mongoose. Money is always integer paise. Models live in `apps/backend/src/modules/*/*.model.ts`.

| Collection | Purpose | Key indexes |
|---|---|---|
| users | Customers, admin, delivery person | unique `phone`; unique partial `email`; `role+createdAt` |
| addresses | Saved addresses | `userId`; unique partial `userId` where `isDefault` |
| categories | Product groups | unique `slug`; `isActive+displayOrder` |
| products | Items on sale | unique `slug`; `categoryId+isActive+displayOrder`; featured; popular |
| banners | Home carousel | `isActive+displayOrder` |
| coupons | Discount codes, their rules and `usedCount` | unique `code` |
| carts | One per customer | unique `userId` |
| orders | Orders with immutable snapshots | unique `orderNumber`; unique `customerId+idempotencyKey`; `customerId+createdAt`; `status+createdAt`; `createdAt`; `deliveryPersonId+status`; `deliveredAt`; `couponId` |
| orderstatushistories | Every status change | `orderId+createdAt` |
| cancellationrequests | Cancellation after acceptance | unique partial `orderId` where `PENDING` |
| notifications | In-app inbox | unique `eventId`; `userId+createdAt`; `userId+readAt` |
| notificationjobs | Push outbox | unique `eventId`; `status+nextRetryAt` |
| campaigns | Admin messages and their progress | `createdAt` |
| devicetokens | Expo push tokens | unique `token`; `userId` |
| storesettings | One settings document | `_id: "store"` |
| refreshtokens | Hashed, rotating | unique `tokenHash`; `familyId`; TTL `expiresAt` |
| uploads | Media lifecycle | unique `key`; `status+updatedAt` |
| auditlogs | Admin actions | `createdAt`; `entity+entityId` |
| counters | Daily order number sequence | `_id` |

## Rules
- An order copies name, price, unit, quantity, image key and address when placed. Editing or archiving a product never changes it.
- Categories and products are archived (`archivedAt`), never deleted.
- Placing an order, changing status, collecting cash and queuing the notification happen in one transaction.
- The server works out every discount. An order copies `couponCode` and `discountInPaise`; its total is items + delivery - discount. The use is counted inside the order's transaction, and given back when the order is cancelled or rejected.
- There are no inventory, brand or SKU fields anywhere.
