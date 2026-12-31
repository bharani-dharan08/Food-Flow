# FoodFlow Intelligence — Security Specification (Phase 0)

## 1. Data Invariants
1. **User Role Integrity**: A newly created `/users/{userId}` document may only assign `role: 'customer'` and `status: 'active'`. Users cannot self-promote to `restaurant`, `delivery`, or `admin`.
2. **PII Isolation**: `/users/{userId}` documents (containing email, neighbourhood, dietary/allergen notes) are readable only by `request.auth.uid == userId` or a verified Admin.
3. **Restaurant Ownership**: A menu item in `/menus/{menuId}` or surplus listing in `/surplusListings/{listingId}` cannot be modified unless `restaurantOwnerUid == request.auth.uid` (verified against `/restaurants/{restaurantId}`) or the caller is Admin.
4. **Order Access & Lifecycle**: `/orders/{orderId}` can only be read by its `customerUid`, `restaurantOwnerUid`, assigned `deliveryPartnerUid`, or Admin. Initial creation must start at `status == 'PENDING_CONFIRMATION'`. Terminal states (`DELIVERED`, `REJECTED`, `CANCELLED`, `REFUNDED`) cannot be modified by non-admins.
5. **Delivery Assignment Isolation**: Delivery partners can only read open eligible assignments or assignments where `deliveryPartnerUid == request.auth.uid`. They cannot access another rider's earnings or unassigned customer orders.
6. **Atomic Surplus Inventory**: `/surplusListings/{listingId}` reservation updates only allow `quantityAvailable` to decrease by an integer delta without going below `0`, and cannot modify `restaurantOwnerUid` or `originalPricePaise`.
7. **Refund & Audit Protection**: Customers cannot approve their own `/refundRequests/{refundId}` or mark `paymentStatus` as `REFUNDED`. `/auditEvents/{eventId}` is append-only and cannot be updated or deleted.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Promotion on Sign-Up**: `POST /users/u1` with `{ uid: 'u1', role: 'admin', status: 'active' }` by non-admin -> DENIED.
2. **Shadow Ghost Field on User Update**: `PATCH /users/u1` with `{ displayName: 'Alice', isVerifiedAdmin: true }` -> DENIED (`hasOnly` rejects ghost field).
3. **Cross-User PII Read**: Authenticated `u2` calls `GET /users/u1` -> DENIED.
4. **Unverified Email Admin Spoof**: Token with `email: 'ashwinsivasamy08@gmail.com'` and `email_verified: false` attempts `GET /auditEvents` -> DENIED.
5. **Cross-Restaurant Menu Tamper**: Restaurant owner `r1Owner` attempts `PATCH /menus/r2_item1` -> DENIED.
6. **Order Identity Spoofing**: Customer `c1` attempts `POST /orders/o1` with `{ customerUid: 'c2', status: 'PENDING_CONFIRMATION' }` -> DENIED.
7. **Order State Shortcutting**: Customer `c1` attempts `PATCH /orders/o1` jumping `PENDING_CONFIRMATION` -> `DELIVERED` -> DENIED.
8. **Post-Terminal Mutation**: Restaurant owner attempts `PATCH /orders/o_delivered` changing `totalPaise` -> DENIED.
9. **Resource Exhaustion ID Poisoning**: Creating `/orders/<1500-char-id>` or `displayName` > 100 chars -> DENIED (`isValidId` & `.size()` checks).
10. **Negative Surplus Stock**: Customer attempts `PATCH /surplusListings/s1` setting `quantityAvailable: -3` -> DENIED.
11. **Self-Approved Refund**: Customer `c1` attempts `PATCH /refundRequests/rf1` setting `status: 'APPROVED_AWAITING_PROVIDER'` -> DENIED.
12. **Audit Log Tampering**: Any user (even admin) attempts `DELETE /auditEvents/ev1` or `PATCH /auditEvents/ev1` -> DENIED.
