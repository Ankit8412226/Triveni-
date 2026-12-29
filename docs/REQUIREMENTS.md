# Requirements

Apna Mart is the ordering platform for one grocery store run by Triveni Enterprises: a customer app, a delivery app for one delivery person, an admin web panel and one backend.

## In scope
- Browse without login; an account is required to place an order.
- Catalog, banners, cart, manual addresses, checkout with Cash on Delivery, order tracking, reorder.
- Coupons (added at the owner's request): rupees off, percent off or free delivery, with a smallest order, limits and dates.
- Admin: catalog, banners, coupons, orders, customers, delivery person, notifications, settings, dashboard.
- Delivery: assigned orders, pickup, delivery with cash confirmation, failure reasons, history.

## Never in scope
Stock or inventory, brands, SKUs, product variants, MRP, suppliers, warehouses, multiple vendors, multiple riders, Google Maps, GPS, location permissions, online payment gateways.
**Order quantity is what a customer wants to buy. It is never compared with a stock figure, because none exists.**

## Changes from the original brief
| Change | Reason |
|---|---|
| **No OTP login.** Customers use mobile number + password. | Owner's decision. No SMS provider, OTP endpoints or OTP collection exist. |
| Forgotten passwords are reset by the admin with a temporary password that must be changed at next login. | Replaces OTP recovery at no SMS cost. |
| `village` and `instructions` are kept on the address snapshot in orders. | The brief's form asks for them but its schema omitted them. |
| `PUT /cart` replaces or merges the whole cart. | Lets a guest cart survive login and makes syncing idempotent. |
| Optional "enforce store hours". | Otherwise opening times are only informational. |
| An image used by a past order is kept after a product's image is replaced. | Deleting it would break order history. |
| **No seed data.** The database starts empty; a setup command creates only the admin login and indexes. | Owner's decision. Ready-to-upload images are in `assets/`. |
| A local storage driver for development. | Everything runs without AWS. The server refuses to start with it in production. |

### Consequence of removing OTP
Mobile numbers are **not verified**. Someone can register with a number that is not theirs. The store sees the number on every new order and should call to confirm when unsure before accepting.

## External accounts needed for production
| Service | Needed for |
|---|---|
| MongoDB Atlas (or a secured replica set) | Database; transactions need a replica set |
| AWS S3, CloudFront, IAM | Images |
| Expo account (EAS) | App builds and push notifications |
| Firebase project (FCM) | Android push |
| Apple Developer account | iOS builds and push (optional at first) |
| Domain with HTTPS | API and admin panel |
