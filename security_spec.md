# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Every document in `/users/{userId}/fieldNotes/{fieldId}` and `/users/{userId}/missionPrefs/{prefId}` belongs strictly to the authenticated, email-verified user whose UID equals `{userId}` and `data.ownerId`.
2. `ownerId`, `fieldId`, and `createdAt` are immutable after document creation.
3. All string IDs match `^[a-zA-Z0-9_\-]+$` with strict size caps; `text` is strictly `1..240` characters; `fieldOrder` is strictly `1..12` items with string type checks.
4. No unallowlisted shadow fields may be written on create or update (`hasOnly` + `affectedKeys().hasOnly`).
5. `createdAt` and `updatedAt` must equal `request.time` (server timestamps only).
6. All unmatched paths are denied by default (`match /{document=**} { allow read, write: if false; }`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /users/uidA/fieldNotes/chili_main` with `auth = null`.
2. **Unverified Email Write**: `CREATE /users/uidA/fieldNotes/chili_main` with `auth.token.email_verified = false`.
3. **Cross-Tenant Read**: `GET /users/uidB/fieldNotes/chili_main` authenticated as `uidA`.
4. **Cross-Tenant List Scraping**: `LIST /users/uidB/fieldNotes` authenticated as `uidA`.
5. **Identity Spoofing on Create**: `CREATE /users/uidA/fieldNotes/chili_main` with `{ ownerId: "uidB", fieldId: "chili_main", text: "hi", createdAt: serverTimestamp(), updatedAt: serverTimestamp() }`.
6. **Path/Field Mismatch**: `CREATE /users/uidA/fieldNotes/chili_main` with `{ ownerId: "uidA", fieldId: "rice_north", text: "hi", ... }`.
7. **Shadow Field Injection**: `CREATE /users/uidA/fieldNotes/chili_main` including extra key `isAdmin: true`.
8. **Resource Exhaustion / Oversized Text**: `CREATE /users/uidA/fieldNotes/chili_main` with `text` of length 241+ characters.
9. **ID Poisoning**: `CREATE /users/uidA/fieldNotes/bad$id!!` with invalid characters or > 64 chars.
10. **Immutable Field Tampering**: `UPDATE /users/uidA/fieldNotes/chili_main` attempting to modify `createdAt` or `ownerId`.
11. **Client Timestamp Forgery**: `UPDATE /users/uidA/fieldNotes/chili_main` with a client-supplied past timestamp instead of `request.time`.
12. **Array Overflow / Type Poisoning**: `CREATE /users/uidA/missionPrefs/queue_order` with `fieldOrder` having 13 items or non-string first element (`[123]`).
13. **Payment Amount & Status Tampering**: `CREATE /users/uidA/roverOrders/ord_1` with negative `totalUsd`, `itemCount <= 0`, or unallowlisted `paymentMethod` / `paymentStatus` / extra shadow key (`panRaw`).
14. **Receipt Mutation / Deletion**: `UPDATE` or `DELETE` on `/users/uidA/roverOrders/ord_1` (immutable financial audit receipt).
