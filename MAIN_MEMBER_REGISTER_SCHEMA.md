# VR1 Digital Kuri — Main Member Register Schema (Chapter 2.2)

Status: design specification only. This file does not create or modify Firestore documents.

## 1. New collection

`main_members/{registrationId}`

Use the permanent Registration ID as the document ID, for example `VR1000001`. Generate IDs in a trusted, collision-safe way before production; do not rely on browser-local counters.

## 2. Member document fields

| Field | Type | Purpose |
|---|---|---|
| registrationId | string | Permanent ID, e.g. VR1000001 |
| fullName | string | Member's registered name |
| phone | string | Contact number |
| photoPath | string or null | Firebase Storage object path; do not store large image data in Firestore |
| portalAccess | string | locked or unlocked; Admin-controlled |
| memberStatus | string | active or inactive |
| createdAt | timestamp | Creation time |
| updatedAt | timestamp | Last update time |
| createdBy | string | Admin UID that created the record |
| updatedBy | string | Admin UID that last changed it |

## 3. Kuri membership relationship

Keep Kuri-specific enrollment separate from the permanent Main Register:

`kuris/{kuriId}/members/{registrationId}`

Suggested fields: registrationId, joinedAt, membershipStatus, removedAt, removedBy. Removing a person from a Kuri must not delete `main_members/{registrationId}`, payment history, receipts, or certificates.

## 4. Existing data protection

- Do not rename, move, overwrite, or delete `kuri_settings/main/members`.
- Do not modify the existing payment subcollections or the known test payment `PAY001`.
- Do not change the published Firestore Rules in this step.
- Existing admin-only catch-all rules continue to govern new Main Register documents.
- No Firestore documents are created by adding this specification.

## 5. Portal access and security

The Admin may set `portalAccess` to `locked` or `unlocked`. This is an access-control flag, not authentication by itself. A production Member Portal must verify the member's identity securely; a Registration ID alone is not a secret and must not be treated as secure login.

## 6. Next implementation sequence

1. Implement collision-safe Registration ID allocation.
2. Add Admin-only create, view, and update operations for Main Register records.
3. Upload member photos to Firebase Storage and save only `photoPath` in Firestore.
4. Connect Digital ID PDF generation to the saved member record.
5. Implement and test secure Member Portal access checks.

