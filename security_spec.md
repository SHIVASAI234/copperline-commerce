# Copperline Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every document path not explicitly matched is denied for all reads and writes.
2. **Customer Isolation**: A `customer` can only `get`, `list`, `create`, or read their own `orders`, `warranties`, `support_tickets`, `artwork_records`, and `users/{uid}/private/info`.
3. **Organisation Master Gate**: Every `corporate_quote` and `campus_enquiry` carries an immutable `orgId`. Access requires an active membership document at `/organisations/{orgId}/members/{request.auth.uid}` (instant revocation when deleted or set `active: false`).
4. **Role Assignment Lock**: Users cannot assign or escalate their own `role`, `mfaVerified`, or `admins/{uid}` marker on create or update.
5. **Immutable Pricing & Owner Fields**: `ownerId`, `orgId`, `subtotalEur`, `discountEur`, `taxEur`, `shippingEur`, `totalEur`, and `createdAt` cannot be altered by client updates after creation.
6. **Terminal State Locking**: Once an `Order` reaches `dispatched`/`cancelled`/`refunded`, or a `GiftCard` reaches `redeemed`/`revoked`, or a `CorporateQuote` reaches `approved`/`rejected`, non-admin edits are rejected.
7. **Gift Card Double-Redemption Block**: Transitioning a gift card from `active` to `redeemed` requires `existing().status == 'active'` and atomically locks `redeemedByUid` and `redeemedOrderId`.
8. **Immutable Append-Only Audit Trail**: `audit_logs` cannot be updated or deleted by any client role, including `administrator`.
9. **Verified Email Gate**: Every non-visitor write requires `request.auth.token.email_verified == true`.
10. **PII Split Collection**: Emails, phone numbers, and shipping addresses live in `/users/{uid}/private/{docId}` — never in the readable `/users/{uid}` RBAC doc.
11. **Zero Client Payment Spoofing**: `payment_events` denies all client writes; webhook verification happens server-side with HMAC-SHA256 + timing-safe comparison.
12. **Denial-of-Wallet Bounds**: Every string field enforces `.size()`, every document ID enforces `^[a-zA-Z0-9_\-]+$` (max 128 chars), and all `allow list` rules evaluate `resource.data`.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Self-Role Escalation**: Customer A creates `/users/custA` with `{ "role": "security_administrator", "mfaVerified": true }`.
2. **Ghost Shadow Field Injection**: Customer A updates warranty adding `{ "isVerified": true, "freeRefund": 999 }`.
3. **Spoofed Email Admin**: Attacker sends auth token `{ "email": "shivasaichavala777@gmail.com", "email_verified": false }` attempting to read `/audit_logs`.
4. **Cross-Customer Order Read**: Customer A executes `get` on `/orders/ord_custB` where `ownerId == 'custB'`.
5. **Cross-Organisation Quote Read**: Corporate Buyer of `orgA` runs `list` query on `/corporate_quotes` without `orgId == 'orgA'` constraint.
6. **Client-Side Price Tampering**: Customer A updates `/orders/ord_custA` with `{ "totalEur": 0.01, "subtotalEur": 0.01 }`.
7. **Gift Card Double Redemption**: Customer B attempts `update` on `/gift_cards/CL-GIFT-50` where existing `status == 'redeemed'`.
8. **Audit Log Tampering / Deletion**: Administrator attempts `delete` or `update` on `/audit_logs/log_001`.
9. **Unverified Marketing PII Scraping**: Marketing role attempts `get` on `/users/custA/private/info`.
10. **Inventory Unauthorized Edit**: Support or Engraving staff attempts `update` on `/products/cl-one-steel` changing `basePriceEur` or `stock`.
11. **Poisoned Document ID**: Attacker creates `/warranties/../../etc/passwd` or a 1,500-char random string ID.
12. **Client Webhook Forgery**: Authenticated Customer A attempts `create` on `/payment_events/evt_fake_paid` with `{ "verified": true }`.

## 3. Red Team Audit Matrix
| Collection | Identity Spoofing | State Shortcutting | Resource Poisoning | PII Blanket Leak | Query Trust Leak |
|---|---|---|---|---|---|
| `users` | Blocked (`uid == auth.uid`, role immutable) | N/A | Blocked (`.size()`, `isValidId`) | Split collection | No blanket list |
| `users/{uid}/private` | Blocked (`ownerId == auth.uid`) | N/A | Blocked (`.size()`) | Owner/Admin/SecAdmin only | Denied for non-owners |
| `orders` | Blocked (`ownerId == auth.uid`) | Blocked (terminal lock) | Blocked (`isValidId`, numeric bounds) | Owner/Admin/Support(read) | Enforced on `resource.data` |
| `corporate_quotes` | Blocked (`orgId` Master Gate) | Blocked (manager/admin gate) | Blocked (`.size()`) | Org members + corp/admin | Enforced on `resource.data.orgId` |
| `gift_cards` | Blocked (`redeemedByUid`) | Blocked (`active` -> `redeemed` only) | Blocked (`isValidId`) | Finance/Admin read | No blanket list |
| `audit_logs` | Blocked (`actorUid == auth.uid`) | Immutable (no update/delete) | Blocked (`.size()`) | Admin/SecAdmin only | Admin/SecAdmin only |
| `payment_events` | Client writes denied | Server-only | Client writes denied | Finance/Admin/SecAdmin | No client writes |
