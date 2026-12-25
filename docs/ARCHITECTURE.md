# Architecture

One Node.js process serves the API; a second (or the same one, in development) sends notifications. MongoDB is the only infrastructure.

- **Modules.** Each folder in `apps/backend/src/modules` owns its models, services and routes. Small modules keep their logic in the routes file.
- **Routes.** `ApiModule` registers a route with its validation, access rule and OpenAPI entry together, so nothing can be undocumented or unprotected by accident. A test calls every admin and delivery endpoint as a guest and as a customer.
- **Prices.** `buildCheckout` is the only place totals are calculated; both the preview and the order use it. The client sends the total it showed only so the server can detect a change.
- **Orders.** `transition` is the only way to change a status. It checks the rule, updates with a guard on the current status, writes history and queues notifications in one transaction.
- **Notifications.** Queued in the database inside the order's transaction and sent later with up to 6 retries. Delivery is at-least-once: if a worker dies after Expo accepts a push but before that is saved, that push can repeat.
- **Images.** The admin uploads with a signed link; the server decodes the file, resizes it and stores WebP. Unused uploads are removed after a day.
- **Sessions.** Mobile apps hold tokens in SecureStore. The admin panel uses HTTP-only cookies, plus a custom header and Origin check against CSRF. Refresh tokens rotate, and reuse of an old one ends that login. A deactivated account is refused on its next request.
- **Limits.** Rate limits are kept in memory, which suits a single server process.
