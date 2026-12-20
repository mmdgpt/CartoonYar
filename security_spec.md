# Firestore Security Specification

## 1. Data Invariants
1. No unauthenticated or unverified (`email_verified != true`) Google user may read or write any collection.
2. Only the bootstrapped workspace admin (`mmdgptt@gmail.com`, verified), explicitly registered `/admins/{uid}` accounts, or active `/workspaceMembers/{emailDocId}` entries whitelisted by an admin may read or mutate shared operational collections.
3. All document IDs match `^[a-zA-Z0-9_\-]+$` and are at most 128 characters.
4. `createdByUid` on every document creation strictly equals `request.auth.uid`, and `createdByUid` + `createdAtTs` are immutable on updates.
5. All timestamps (`createdAt`, `updatedAt`, `createdAtTs`, `updatedAtTs`) use server time (`request.time`).
6. `completedOrders` are terminal records: only admins can update or delete an archived completed order.
7. `activityLogs` are strictly append-only: updates are denied for everyone; deletes are denied for non-admins.
8. `workspaceMembers` and `admins` can only be modified by verified admins (zero self-assignment or privilege escalation).
9. Every write enforces strict allowed/required key sets (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update) and explicit size/type bounds.

## 2. Adversarial "Dirty Dozen" Test Payloads
1. Unauthenticated read on `/orders/ord-1` -> PERMISSION_DENIED.
2. Verified Google user NOT in `/workspaceMembers` listing `/orders` -> PERMISSION_DENIED.
3. Spoofed admin email `mmdgptt@gmail.com` with `email_verified: false` reading `/workspaceMembers` -> PERMISSION_DENIED.
4. Non-admin member creating `/admins/{uid}` for self-promotion -> PERMISSION_DENIED.
5. Non-admin member writing `/workspaceMembers/attacker_gmail_com` -> PERMISSION_DENIED.
6. Workspace member creating `/orders/ord-1` with shadow field `isVerified: true` -> PERMISSION_DENIED.
7. Workspace member creating `/orders/ord-1` with spoofed `createdByUid: "other-uid"` -> PERMISSION_DENIED.
8. Workspace member creating `/orders/` with 200-char or invalid ID `bad!id$` -> PERMISSION_DENIED.
9. Workspace member updating `/orders/ord-1` changing immutable `createdAtTs` or `createdByUid` -> PERMISSION_DENIED.
10. Non-admin updating or deleting terminal `/completedOrders/done-1` -> PERMISSION_DENIED.
11. Workspace member updating an existing `/activityLogs/log-1` audit entry -> PERMISSION_DENIED.
12. Workspace member setting `teamLeadBonusPercent: 500` or `orderAmountToman: -100` -> PERMISSION_DENIED.
