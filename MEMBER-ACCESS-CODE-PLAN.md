# VR1 Digital Kuri — Member Access Code Module

Status: implementation specification for the isolated `feature/member-access-code` branch.
Do not deploy this module or change production Firestore data until backend functions and Firestore rules are reviewed.

## Existing behavior confirmed in index.html and Firebase Console
- Member IDs are already generated automatically as `VR1` plus six random digits.
- Member documents live under `kuris/{kuriId}/members/{memberId}`; legacy support uses `kuri_settings/main/members/{memberId}`.
- Registration currently stores `memberId`, `name`, `phone`, `address`, `dob`, `email`, `place`, `issueDate`, `normalizedPhone`, `status`, `publicVisible`, and `createdAt`, then increments the Kuri member count in a transaction.
- The inspected existing member record contains `memberId`, `name`, `phone`, `normalizedPhone`, `address`, `createdAt`, `publicVisible`, and `status`; it also has a `payments` subcollection. Other optional profile fields may be absent on older records.
- Public member directory documents are stored at `public_kuris/{kuriId}/public_members/{memberId}` and contain only `memberId` and `name`.
- The existing Member ID card editor/generator already supports DOB, phone, email, address, place, issue date, photo, and QR. Keep its approved visual design unchanged.
- Existing member photo upload uses Firebase Storage and stores `photoUrl` on the private member document.

## Deployed Firestore rules observed in Firebase Console
- Admin access is determined by a fixed Firebase Auth UID in `isAdmin()`.
- Public Kuri documents are readable by admin or when `visible == true`.
- Public member documents are readable by admin or when the parent Kuri is visible and `publicMembersVisible == true`.
- Public settings are readable by admin or under the configured visibility conditions.
- All other Firestore documents are admin-only through the recursive catch-all rule.
- Important limitation: the rules authorize reads at document level; they do not enforce that a public member document contains only the two intended fields. Keep the public projection limited to Member ID and name in trusted write code, and review any future changes before publishing.
- Do not replace or publish Firestore rules as part of this branch without explicit approval.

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
- Older members may lack optional profile fields; member profile and ID card rendering must gracefully show only available information.

## Implementation sequence
1. Review deployed Firestore rules and Firebase Functions setup.
2. Add backend issue/verify/lock/unlock functions and tests.
3. Add admin registration UI and credential reveal/rotation UI.
4. Add public access-code form and minimal profile response.
5. Test with emulator or isolated test Kuri; do not create test payments or modify production member/payment records.
6. Review rules and deploy only after explicit approval.
