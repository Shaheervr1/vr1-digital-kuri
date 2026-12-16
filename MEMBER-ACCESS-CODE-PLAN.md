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


## Kuri Completion, Export, and Storage Cleanup

Goal: after a Kuri is completed, create a portable, verifiable archive and reduce live website data while retaining a minimal permanent member directory.


### Monthly export cadence and Kuri duration (clarification)
- The Kuri's configured duration is the source of truth. Support plans such as 10 months or 15 months (and other valid configured durations); never hard-code a 10-month limit.
- Provide an Admin-only **Export This Month** action for each month. It creates an Excel snapshot for that month, including the relevant member list (Member ID and name), that month's payment statuses and amounts, outstanding amounts where calculable, and that month's draw/winner information when present.
- Also provide **Export Full Kuri** at any time, producing one cumulative workbook covering all months completed so far, with a clear month-by-month ledger and summary.
- Monthly exports are backups/copies only. They must NOT delete, archive out, or clear any Firestore data. Keep all live Kuri records available throughout the full configured duration.
- Only after the Kuri reaches its configured end and the Admin explicitly chooses **Complete Kuri / Final Archive** should the final full-duration workbook be created and verified. Cleanup is a separate later action requiring the admin to confirm the exact Kuri and that the final backup has been downloaded and checked.
- For a 10-month Kuri, the workbook must cover its 10 months; for a 15-month Kuri, it must cover all 15 months. The export must show missing/unrecorded months as such rather than silently treating them as zero or paid.

### Admin workflow
1. Add an Admin-only **Complete Kuri / Prepare Archive** action. It must not run automatically at the end of a draw.
2. Generate a complete Excel workbook for the selected Kuri. Include Kuri settings and dates, member ID and name, monthly payment ledger and totals, outstanding amounts, draw/winner details, and other relevant Kuri transactions that actually exist in the current schema. Do not invent missing values.
3. Offer a separate PDF summary if practical. Allow download and native device sharing so the file can be sent through WhatsApp; do not claim the website can send WhatsApp messages directly unless an approved integration exists.
4. Validate the exported workbook before cleanup: confirm expected member/payment/draw counts, required sheets, non-empty content, and a successful file download. Show the admin a clear backup confirmation and require a separate explicit confirmation before any deletion.
5. Keep the archive file under the user's control (download/share). Do not assume that exporting a file means it is safely backed up.

### Retention after archive approval
- Keep a minimal permanent member directory containing only the existing Member ID and member name, as requested.
- Remove completed-Kuri operational data only after a verified archive and explicit admin confirmation: payment ledger/documents, receipts, draw and winner records, Kuri-specific operational reports/settings, and related media only where the admin has confirmed they are included in the archive or no longer needed.
- Preserve active/current Kuri data and all data for other Kuris.
- Do not delete a member's identity/profile fields, photos, access credentials, or records belonging to another Kuri without a separately approved retention decision. The requested permanent directory is Member ID + name; any additional retained fields must be explicitly decided.
- Maintain referential integrity and member counts. Do not leave orphaned subcollections or stale public projections.
- Provide an archive history/audit record (Kuri ID, export time, exported counts, admin UID, confirmation) without retaining the full deleted transaction data.

### Storage and performance safeguards
- Avoid loading the entire historical dataset into the browser at once. Export in bounded pages/batches and show progress.
- Avoid storing Excel/PDF exports or large base64 images/videos inside Firestore documents. Use downloadable files and controlled Firebase Storage paths only when needed.
- Apply retention cleanup in bounded, resumable batches with progress and a dry-run preview. Never perform a large recursive delete from a single browser action.
- A completed archive must be restorable from the exported workbook/files; define and test the restore process before enabling cleanup.
- Storage cleanup can reduce database/storage use, but UI hangs also depend on query size, image/video payloads, and rendering. Add pagination and lazy loading independently.

### Non-negotiable protections
- No archive, export, cleanup, or migration work may modify payment records before the admin approves the specific completed Kuri.
- Never create duplicate/test payment documents for testing.
- Never delete any production data during development or testing.
- Keep existing Member IDs and approved front-only ID card design unchanged.
- Keep the current Firebase Spark plan; do not enable Blaze billing or deploy Cloud Functions that require Blaze as part of this work.
- If secure export/cleanup cannot be implemented safely within Spark constraints, pause and explain the limitation rather than weakening security.
- No production deletion until the admin has downloaded and checked the archive and explicitly confirms the exact Kuri to clean up.


## Member Photo Privacy Policy (approved)
- Member photos are optional, never required for registration or Member ID creation.
- Do not show member photos in member lists, public dashboards, public profiles, reports, Excel exports, or general member details.
- A photo may be added to the member's ID card only, and only with the member's informed consent.
- Keep the existing approved front-only ID card design. If no photo is provided or consent is not given, render the card cleanly without a photo; do not use a placeholder portrait.
- Do not upload or retain a member photo in Firebase Storage as part of the Spark-only design. Prefer local, in-browser processing for card generation and let the admin download/share the finished card. Explain that locally held photos may not be available on another device unless the user selects the photo again.
- Do not retain photos in Firestore as base64 or large data URLs. Do not expose photo URLs in public projections.
- This privacy policy applies equally to women and men; no member should be pressured to provide a photo.


## Spark-only media feature redesign (approved direction; implementation pending)
The existing page currently uploads member photos, payment QR images, winner posters, and winner videos to Firebase Storage. Those upload paths must not be used in the Spark-only version.

### Member ID card photo
- Remove the Firebase Storage upload dependency from the ID-card photo workflow.
- Let the admin select/capture a photo in the browser, preview/crop/resize it locally, and use it only while generating the member's ID card.
- Do not save a photo URL or base64 photo in Firestore, do not add photos to public member records, and do not show photos in member lists/reports.
- Allow the admin to download/share the finished card. If the browser session is closed or another device is used, the admin may need to select the photo again.

### Payment QR
- Prefer generating a UPI QR locally in the browser from the entered UPI ID, payee name, and amount (where appropriate), instead of uploading an image.
- Keep the text payment details in Firestore under existing security rules; publish only the fields the admin explicitly enables.
- If an externally supplied QR image is selected, use it only as a temporary local preview/download; do not upload it to Firebase Storage or claim it is available to other devices.

### Winner poster and video
- Provide local poster preview and PNG/PDF download from browser-generated content; no Firebase Storage upload.
- Provide local video selection and preview only, with an explicit note that it is not published to other devices/public dashboard on Spark.
- Do not write local object URLs or base64 media into Firestore/public projections. Object URLs are session-local and must be revoked when no longer needed.
- Do not display a success message implying that media has been uploaded or published online.

### General
- Keep Firebase Spark plan; do not link billing or use Firebase Storage, Cloud Functions, or other billing-required backend services.
- Keep all existing member, payment, draw, winner, and Kuri records unchanged while implementing these changes.
- Do not delete existing Storage objects or Firestore media metadata automatically. Existing media needs a separately reviewed backup/retention decision.
- Before changing index.html, make a focused diff on the feature branch and test browser behavior; no production data writes or deletion during development.


## 2026-12-16 implementation review — Access Code and Public Dashboard

### Current code findings (feature/member-access-code)
- No Access Code UI, code issuance, verification, lock/unlock, or member profile-by-code flow is implemented in index.html.
- Public Dashboard already reads only public_kuris summary documents, opted-in public_members projections (Member ID + name), and explicitly shown public_settings/payment text. It does not query private member documents for unauthenticated visitors.
- Admin-side public member projection writes only memberId and name when the Kuri and member visibility flags allow it; otherwise it deletes the public projection document.
- Public Dashboard currently displays aggregate Kuri figures, draw information, winner name/month, optional Member ID/name directory, and explicitly enabled payment text.
- Repository audit confirms there is no committed firestore.rules, firebase.json, .firebaserc, or Firebase Functions source/package manifest on this branch. Actual deployed Firestore Rules have not been independently inspected in this implementation pass.

### Safe implementation boundary
- Do not implement Access Code verification or private profile retrieval in browser JavaScript. With no trusted backend and no reviewed deployed rules, this would expose a bypassable access check and could expose private member data.
- Do not store plaintext access codes or client-generated hashes in member documents as an access-control substitute.
- Do not add access-code fields to public_kuris/public_members or expose phone, email, DOB, address, payment, or receipt data in the Public Dashboard.
- Existing Public Dashboard summary/projection model is the safe baseline; future UI work may improve presentation using only these public projection documents and explicit public settings.
- A genuinely secure Access Code feature requires a trusted server-side verifier with rate limiting and secure code hashing. The current approved Firebase Spark-only constraint means this backend cannot be deployed through Firebase Cloud Functions; keep the Access Code feature paused unless an approved Spark-compatible trusted backend is selected.
- No production Firestore data, member records, payment records, draw/winner records, or security rules were changed during this review.
