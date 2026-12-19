# Koonage ServiceDesk — Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: All unmatched paths deny read and write access (`allow read, write: if false`).
2. **Trusted RBAC Source of Truth**: Admin privileges derive exclusively from verified bootstrapped admin email (`request.auth.token.email_verified == true && request.auth.token.email == 'anthonyagughasi@gmail.com'`) or membership in `/admins/{uid}`. Never trust `profiles/{uid}.role` or client claims.
3. **Self-Registration Role Lock**: Any customer creating `/profiles/{uid}` must have `uid == request.auth.uid`, `role == 'CUSTOMER'`, and `is_active == true`.
4. **PII Isolation**: `/profiles/{uid}` documents contain `email` and `phone` and are readable only by the owner or an administrator.
5. **Customer Request Isolation**: Customers can only `get`/`list` `/serviceRequests` where `resource.data.customer_id == request.auth.uid`.
6. **Internal Comment Secrecy**: Customers can only `get`/`list` `/requestComments` where `resource.data.customer_id == request.auth.uid && resource.data.visibility == 'PUBLIC'`. Internal notes (`INTERNAL`) are inaccessible to customers.
7. **Immutable Audit Trail**: `/requestStatusHistory` and `/requestComments` reject all client `update` and `delete` requests.
8. **Terminal State Lock**: Customers cannot modify `CLOSED` tickets except through an explicit reopen transition (`status: 'OPEN'`, `resolved_at: null`).
9. **Temporal Integrity**: `created_at` on `create` and `updated_at` on `update` must equal `request.time`.
10. **Strict Keys & Bounds**: Every `create` verifies `keys().hasAll(...) && keys().hasOnly(...)`; every `update` uses `diff().affectedKeys().hasOnly(...)` and wraps with `isValid[Entity]()`; every string enforces `.size()` bounds matching `firebase-blueprint.json`.

## 2. "Dirty Dozen" Attack Payloads (Must All Be Denied)
1. **Privilege Escalation on Signup**: Customer creates `/profiles/{ownUid}` with `{ role: 'ADMINISTRATOR', ... }` → DENIED.
2. **Shadow Field Injection on Profile**: Customer updates `/profiles/{ownUid}` with `{ company: 'Acme', is_active: true, extraAdminFlag: true }` → DENIED.
3. **Role Self-Promotion on Update**: Customer updates `/profiles/{ownUid}` with `{ role: 'ADMINISTRATOR' }` → DENIED.
4. **Admin Marker Forgery**: Customer creates `/admins/{ownUid}` → DENIED.
5. **Unverified Admin Email Spoof**: User with `email: 'anthonyagughasi@gmail.com'` and `email_verified: false` tries to list `/profiles` → DENIED.
6. **Cross-Customer PII Read**: Customer A reads `/profiles/{customerBUid}` → DENIED.
7. **Cross-Customer Request Scraping**: Customer A executes unbounded `list` on `/serviceRequests` without `where('customer_id', '==', customerA)` → DENIED.
8. **Internal Comment Creation by Customer**: Customer A creates `/requestComments/{id}` with `{ visibility: 'INTERNAL' }` → DENIED.
9. **Internal Comment Read by Customer**: Customer A reads `/requestComments/{internalId}` belonging to their own ticket → DENIED.
10. **Fake Author / Owner Spoofing**: Customer A creates `/serviceRequests/{id}` with `customer_id: customerB` → DENIED.
11. **Direct Status Skip / Closed Ticket Tamper**: Customer A updates a `CLOSED` ticket's `title` or sets `status: 'RESOLVED'` → DENIED.
12. **Poisoned ID / 1MB String Attack**: Customer A creates `/serviceRequests/{'x'.repeat(200)}` or sets `title` to 5,000 characters → DENIED.
