# VR1 Digital Kuri — Rebuild Plan

## Working branch
`vr1-rebuild` (based on `main`). The existing public site and Firebase-connected prototype remain unchanged while the rebuild is developed.

## Non-negotiable data safeguards
- Preserve all existing Firestore documents and collections.
- Never delete or overwrite the existing `PAY001` payment document.
- Do not create test documents unless the owner explicitly requests and confirms it.
- Do not change Firestore or Storage security rules without explicit approval.
- Read existing data before designing migrations; use additive, backwards-compatible changes.

## Business rules
- A Kuri has one manually recorded winner per month.
- The real draw is performed using paper slips and recorded on video; the website must not randomly select winners.
- Admin uploads the draw video and manually records/publishes the winner.
- A member can win only once per Kuri. After winning, they are excluded from future draws for that Kuri; retain their membership, payment, receipt and winner history.
- Keep payment status separate from winner status. A winning month must be visibly marked in the member dashboard and payment history.
- Admin enters the prize amount manually. No commission or deduction is applied.
- Payout records need date, method, transaction reference and status (Pending / Processing / Paid).
- A member may participate in more than one Kuri.
- Member ID is manually generated/edited by Admin in the format `VR1` + six digits.
- Member ID alone is not secure authentication for private member/payment data. Do not expose private records through an ID-only public lookup.

## Functional scope
1. Public home and Kuri dashboard
2. Multiple Kuri listing and status
3. Public payment details and QR
4. Draw schedule and announcements
5. Winner announcement, poster, certificate and video
6. Member access and profile
7. Member Kuri dashboard
8. Payment history and downloadable receipts
9. Member ID card with privacy-safe QR
10. Firebase-authenticated admin access
11. Admin dashboard and Kuri management
12. Member management and Kuri assignments
13. Payment collection and receipts
14. Manual payout/prize distribution
15. Manual draw and winner management
16. Reports, reminders and media management
17. Malayalam/English and six gold-accent themes
18. Backup, audit and system health

## Security requirements before production
- Enforce authorization in Firestore Rules and Storage Rules; hiding admin UI is not security.
- Admin writes must be limited to authorized admins.
- Member reads must be scoped to the authenticated member's own records.
- Do not ship hardcoded credentials or demo passwords.
- Do not mark a payment as paid merely because a receipt preview was generated.
- Validate all payment, winner and payout operations and preserve an audit trail.
- Review the current Firestore schema and rules before any production write.

## Existing Firebase compatibility
Known existing paths include `kuri_settings/main`, `kuri_settings/main/members`, and `kuri_settings/main/members/{memberId}/payments`. Existing member `VR1000002` and payment `PAY001` must be preserved. Confirm the live schema and rules before extending it.

## Delivery sequence
1. Inspect current code, Firebase schema and security rules.
2. Build the new public/member/admin UI on this branch without touching production data.
3. Integrate reads against the confirmed existing schema.
4. Add secured writes only after rules and authorization are reviewed and approved.
5. Test desktop/mobile, Malayalam/English, member isolation, admin permissions, receipts, manual draw and payout history.
6. Deploy only after the owner reviews and approves the final changes.
