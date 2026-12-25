# API

The complete, always-current reference is generated from the code: run the backend and open `/docs`, or fetch `/openapi.json`. Both are off in production.

- Base path `/api/v1`. Amounts are integer paise.
- Mobile apps send `Authorization: Bearer <accessToken>`. The admin panel uses cookies and sends `X-Apna-Client: admin-web`.
- `POST /orders` needs an `Idempotency-Key` header; repeating a key returns the same order.
- Success: `{ success, message, data }`, lists add `pagination`. Error: `{ success: false, message, code, errors, details?, requestId }`.

## Differences from the original list
| Endpoint | Note |
|---|---|
| `POST /auth/register`, `POST /auth/login` | Replace `send-otp` and `verify-otp` |
| `POST /admin/customers/:id/reset-password` | Temporary password, shown once |
| `DELETE /admin/customers/:id` | Erases personal data after the customer asks |
| `PATCH /users/me`, `/users/me/deletion-request` | Profile and account deletion |
| `PUT /cart` | Replace, or merge a guest cart |
| `GET /products/suggestions` | Search suggestions |
| `GET /admin/orders/counts` | Tab counts and new-order alerts |
| `PATCH /admin/orders/:id/delivery-note` | Instructions for the delivery person |
| `GET /admin/delivery-person/history` | Past deliveries |

## Codes the apps handle specially
`PRICE_CHANGED` (409, `details` holds the new totals), `PRODUCT_UNAVAILABLE`, `MINIMUM_NOT_MET`, `STORE_CLOSED`, `ADDRESS_REQUIRED`, `CART_CHANGED`, `INVALID_TRANSITION`, `PASSWORD_CHANGE_REQUIRED`, `TOKEN_EXPIRED`, `RATE_LIMITED`.
