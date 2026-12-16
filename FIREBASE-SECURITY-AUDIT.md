# VR1 Digital Kuri — Firebase Security Audit (Phase 2)

Audit branch: feature/member-access-code
Audit date: 2026-12-16

## Findings from the repository
- The current index.html contains client-side Firebase Firestore access.
- Member documents are stored under the selected Kuri's members subcollection; the legacy Main Kuri uses kuri_settings/main.
- Existing registration creates a random VR1 + six digit Member ID and writes the member in a Firestore transaction.
- Public member listing uses a separate public_kuris/{kuriId}/public_members projection containing opted-in memberId and name only.
- No firestore.rules, firebase.json, .firebaserc, or Firebase Functions source/package manifest was found at the repository root or common Functions paths on the audited branch.
- SETUP-MALAYALAM.txt describes the portal as a starter and explicitly states that Firebase login, member data, security policy, and backend implementation still require configuration.

## Security conclusion
The Access Code feature must not be implemented as a direct browser query to private member documents. A client-side code or hash is not a secure access-control boundary.

## Required backend design before activation
1. Deploy Firebase Functions (or an equivalent trusted backend) for:
   - issue/rotate access code (admin-authenticated and admin-authorized)
   - lock/unlock access (admin-authenticated and admin-authorized)
   - verify access code and return a minimal allow-listed profile
2. Generate codes using a cryptographically secure random generator in the backend. Store a salted password hash (Argon2id/scrypt or an appropriately configured password-hashing service); never store or log raw codes.
3. Add server-side attempt throttling, generic failure messages, expiry/rotation support, and audit timestamps.
4. Check member status and accessEnabled on every verification. Locking must take effect immediately.
5. Public response must exclude email, full address, phone, DOB, payment records, receipts, and internal notes unless the member has explicitly consented and the product requirement is approved.
6. Review the actual deployed Firestore Rules in Firebase Console before changing them. Rules must deny unauthenticated reads of private member and payment collections; Admin access must be based on trusted Firebase Auth claims or an equivalent server-verified role, never a client-side flag.
7. Test with Firebase Emulator and a separate test Kuri. Do not create test payment documents or alter production payment/member data during the audit.

## Not done
- No Firestore rules were created or deployed.
- No Firebase Functions were created or deployed.
- No production Firebase data was read, written, migrated, or deleted.
- No payment records were created or modified.
