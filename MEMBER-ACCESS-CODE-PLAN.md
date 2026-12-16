# VR1 Digital Kuri — Member Access Code Module

Status: implementation specification for the isolated `feature/member-access-code` branch.
Do not deploy this module or change production Firestore data until backend functions and Firestore rules are reviewed.

## Existing behavior confirmed in index.html
- Member IDs are already generated automatically as `VR1` plus six random digits.
- Member documents live under the selected Kuri's `members` subcollection.
- Member registration currently stores profile fields and increments the Kuri member count in a transaction.
- Public member directory currently projects only opted-in Member ID and name. Private member fields and payment history must remain private.
- Member ID card generation already reads the existing member document.

## Required additions
1. Preserve the current Member ID format and never regenerate an existing ID.
2. Generate a separate, cryptographically random one-time Access Code during member creation.
3. Store only a secure hash of the Access Code in private member data; never publish the raw code in the public directory or logs.
4. Show the raw code to the admin only once after successful creation, with an explicit copy/print action. If it is lost, admin must rotate it rather than retrieve it.
5. Add per-member `accessEnabled` state (default true), `accessCodeHash`, `accessCodeCreatedAt`, `accessCodeUpdatedAt`, and `accessCodeVersion`.
6. Add Admin Lock / Unlock / Regenerate controls. Lock must immediately prevent future profile access; unlock must not change the code.
7. Public access-code verification and profile retrieval must go through a trusted backend callable/HTTPS function. Never query private member documents directly from unauthenticated browser code.
8. Backend must rate-limit failed attempts, use constant-time hash comparison where applicable, validate Kuri/member status, and return only approved profile fields.
9. Keep payment records, receipts, draw/winner history, existing IDs, and member photos unchanged.
10. Do not add access codes to the existing ID card QR until the QR's intended behavior and safe public endpoint are implemented. QR should contain a URL or opaque token, not the raw access code.

## Data and compatibility rules
- Keep the existing `kuris/{kuriId}/members/{memberId}` and legacy `kuri_settings/main/members/{memberId}` paths compatible.
- Do not rename collections or migrate existing member/payment documents.
- Existing members receive no access code automatically during a bulk migration. Add a deliberate admin-only issue/rotate action.
- Never write to payment collections as part of registration or access-code issuance.

## Implementation sequence
1. Review deployed Firestore rules and Firebase Functions setup.
2. Add backend issue/verify/lock/unlock functions and tests.
3. Add admin registration UI and credential reveal/rotation UI.
4. Add public access-code form and minimal profile response.
5. Test with emulator or isolated test Kuri; do not create test payments or modify production member/payment records.
6. Review rules and deploy only after explicit approval.
