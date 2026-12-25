# Order lifecycle

The rules live in `packages/shared-utils/src/order-state.ts`. The backend enforces them; the apps read the same table to decide which buttons to show.

| From | To | Who |
|---|---|---|
| PLACED | ACCEPTED, REJECTED (reason) | Admin |
| PLACED | CANCELLED | Customer or admin |
| ACCEPTED | PREPARING | Admin |
| PREPARING | READY_FOR_DELIVERY | Admin |
| READY_FOR_DELIVERY | ASSIGNED | Admin |
| ACCEPTED, PREPARING, READY_FOR_DELIVERY, ASSIGNED | CANCELLED (reason) | Admin |
| ASSIGNED | OUT_FOR_DELIVERY (confirm pickup) | Delivery person |
| OUT_FOR_DELIVERY | DELIVERED (cash confirmed) | Delivery person |
| OUT_FOR_DELIVERY | DELIVERY_FAILED (reason) | Delivery person |
| DELIVERY_FAILED | ASSIGNED (retry), CANCELLED | Admin |

DELIVERED, CANCELLED and REJECTED are final.

- **Confirming pickup is what marks an order out for delivery**, so the delivery person taps once.
- After acceptance a customer sends a cancellation *request*, which the admin approves or declines. Once the order is out for delivery it can no longer be requested.
- An order that is out for delivery cannot be cancelled by the admin: the goods are on the road, so the delivery person marks it failed first.
- Delivery requires the collected amount to equal the order total. Payment and delivery are saved in the same transaction.
- Each update matches on the expected current status, so two simultaneous actions cannot both succeed.
