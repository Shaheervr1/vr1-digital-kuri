const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require("firebase-admin");

admin.initializeApp();
setGlobalOptions({ region: "asia-south1", maxInstances: 5 });

const db = admin.firestore();
const ADMIN_UID = "hjbfVAxK1jd4G8krjJEaaFmgmFA2";
const auth = admin.auth();

function requireAdmin(request) {
  if (!request.auth || request.auth.uid !== ADMIN_UID) {
    throw new HttpsError("permission-denied", "Admin access required.");
  }
}
function cleanText(value, max = 120) {
  return String(value || "").trim().slice(0, max);
}
function normalizeCode(value) {
  return cleanText(value, 32).toUpperCase().replace(/[^A-Z0-9-]/g, "");
}
function validPassword(value) {
  return typeof value === "string" && /^\d{6,8}$/.test(value);
}
function memberRef(kuriId, memberId) {
  return kuriId === "main"
    ? db.collection("kuri_settings").doc("main").collection("members").doc(memberId)
    : db.collection("kuris").doc(kuriId).collection("members").doc(memberId);
}

/**
 * Creates a single VR1 login identity and attaches it to a Kuri membership.
 * Existing account may be reused by supplying its Access Code.
 */
exports.createOrAttachMemberLogin = onCall(async (request) => {
  requireAdmin(request);
  const data = request.data || {};
  const kuriId = cleanText(data.kuriId, 80);
  const memberId = cleanText(data.memberId, 80);
  const memberName = cleanText(data.memberName, 120);
  const password = data.password;
  if (!kuriId || !memberId) throw new HttpsError("invalid-argument", "Kuri and Member ID are required.");
  if (!data.accessCode && !validPassword(password)) throw new HttpsError("invalid-argument", "Password must be 6 to 8 digits for a new login.");
  const mref = memberRef(kuriId, memberId);
  const ms = await mref.get();
  if (!ms.exists) throw new HttpsError("not-found", "Member record not found.");
  const suppliedCode = normalizeCode(data.accessCode);
  let accessCode = suppliedCode;
  let uid = null;
  let createdAuthUser = false;

  if (accessCode) {
    if (!/^VR1-[A-Z0-9]{5,12}$/.test(accessCode)) {
      throw new HttpsError("invalid-argument", "Access Code format must be VR1-XXXXX.");
    }
    const codeSnap = await db.collection("member_access_codes").doc(accessCode).get();
    if (codeSnap.exists) uid = codeSnap.data().uid;
  } else {
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = "VR1-" + String(Math.floor(10000 + Math.random() * 90000));
      const ref = db.collection("member_access_codes").doc(candidate);
      const snap = await ref.get();
      if (!snap.exists) { accessCode = candidate; break; }
    }
    if (!accessCode) throw new HttpsError("resource-exhausted", "Could not generate a unique Access Code. Retry.");
  }

  if (!uid) {
    if (suppliedCode) throw new HttpsError("not-found", "Access Code does not exist. Leave it blank to create a new login.");
    const email = accessCode.toLowerCase() + "@members.vr1digital.com";
    try {
      const user = await auth.createUser({ email, password, displayName: memberName || memberId, disabled: false });
      uid = user.uid;
      createdAuthUser = true;
    } catch (error) {
      if (error.code === "auth/email-already-exists") {
        throw new HttpsError("already-exists", "This Access Code is already registered. Use the existing member login.");
      }
      throw new HttpsError("internal", "Firebase Auth account creation failed.");
    }
  } else {
    // Reusing an existing Access Code only attaches another Kuri membership.
    // It must not silently reset the member password or unblock a blocked account.
    await auth.updateUser(uid, { displayName: memberName || memberId });
  }

  const accountRef = db.collection("member_accounts").doc(uid);
  try {
    await db.runTransaction(async (tx) => {
      const [accountSnap, codeSnap] = await Promise.all([
        tx.get(accountRef),
        tx.get(db.collection("member_access_codes").doc(accessCode))
      ]);
      if (codeSnap.exists && codeSnap.data().uid !== uid) {
        throw new HttpsError("already-exists", "Access Code is already assigned.");
      }
      const old = accountSnap.exists ? accountSnap.data() : {};
      const memberships = Array.isArray(old.memberships) ? old.memberships.slice() : [];
      const index = memberships.findIndex(x => x.kuriId === kuriId && x.memberId === memberId);
      const membership = { kuriId, memberId, memberName, enabled: true, updatedAt: admin.firestore.FieldValue.serverTimestamp() };
      if (index >= 0) memberships[index] = membership;
      else memberships.push(membership);
      tx.set(accountRef, {
        uid, accessCode, accessCodeLast4: accessCode.slice(-4), enabled: accountSnap.exists ? old.enabled === true : true,
        loginType: "access_code", memberships,
        membershipKeys: Array.from(new Set([...(Array.isArray(old.membershipKeys) ? old.membershipKeys : []), `${kuriId}__${memberId}`])),
        kuriIds: Array.from(new Set([...(Array.isArray(old.kuriIds) ? old.kuriIds : []), kuriId])),
        // Legacy fields retained during the staged dashboard migration.
        kuriId: memberships[0].kuriId, memberId: memberships[0].memberId,
        memberName: memberships[0].memberName || memberName,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        createdAt: old.createdAt || admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      tx.set(db.collection("member_access_codes").doc(accessCode), {
        uid, accessCode, updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      tx.set(mref, {
        accountUid: uid, accessCodeLast4: accessCode.slice(-4), loginEnabled: true,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    });
  } catch (error) {
    if (createdAuthUser) await auth.deleteUser(uid).catch(() => {});
    if (error instanceof HttpsError) throw error;
    throw new HttpsError("internal", "Member login mapping failed. No member data was changed.");
  }
  return { success: true, uid, accessCode, attached: !createdAuthUser };
});

exports.attachExistingMemberLoginByUid = onCall(async (request) => {
  requireAdmin(request);
  const uid = cleanText(request.data && request.data.uid, 128);
  const kuriId = cleanText(request.data && request.data.kuriId, 80);
  const memberId = cleanText(request.data && request.data.memberId, 80);
  if (!uid || !kuriId || !memberId) {
    throw new HttpsError("invalid-argument", "UID, Kuri ID and Member ID are required.");
  }
  const mref = memberRef(kuriId, memberId);
  const accountRef = db.collection("member_accounts").doc(uid);
  try {
    await auth.getUser(uid);
    await db.runTransaction(async (tx) => {
      const [memberSnap, accountSnap] = await Promise.all([tx.get(mref), tx.get(accountRef)]);
      if (!memberSnap.exists) throw new HttpsError("not-found", "Member record not found.");
      if (!accountSnap.exists) throw new HttpsError("not-found", "Member login account not found.");
      const old = accountSnap.data() || {};
      const memberships = Array.isArray(old.memberships) ? old.memberships.slice() : [];
      const index = memberships.findIndex(x => x.kuriId === kuriId && x.memberId === memberId);
      const memberName = cleanText(memberSnap.data().name || memberId, 120);
      const membership = { kuriId, memberId, memberName, enabled: true, updatedAt: admin.firestore.FieldValue.serverTimestamp() };
      if (index >= 0) memberships[index] = membership;
      else memberships.push(membership);
      tx.set(accountRef, {
        memberships,
        membershipKeys: Array.from(new Set([...(Array.isArray(old.membershipKeys) ? old.membershipKeys : []), `${kuriId}__${memberId}`])),
        kuriIds: Array.from(new Set([...(Array.isArray(old.kuriIds) ? old.kuriIds : []), kuriId])),
        kuriId: memberships[0].kuriId, memberId: memberships[0].memberId,
        memberName: memberships[0].memberName || memberName,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      tx.set(mref, {
        accountUid: uid,
        accessCodeLast4: cleanText(old.accessCodeLast4, 4),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    });
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    if (error.code === "auth/user-not-found") throw new HttpsError("not-found", "Firebase Auth user not found.");
    throw new HttpsError("internal", "Existing member login could not be linked.");
  }
  return { success: true, uid, kuriId, memberId };
});

exports.setMemberLoginStatus = onCall(async (request) => {
  requireAdmin(request);
  const uid = cleanText(request.data && request.data.uid, 128);
  const enabled = request.data && request.data.enabled;
  if (!uid || typeof enabled !== "boolean") throw new HttpsError("invalid-argument", "UID and enabled status are required.");
  const accountRef = db.collection("member_accounts").doc(uid);
  const accountSnap = await accountRef.get();
  if (!accountSnap.exists) throw new HttpsError("not-found", "Member account not found.");
  const previousDisabled = (await auth.getUser(uid)).disabled === true;
  await auth.updateUser(uid, { disabled: !enabled });
  try {
    await accountRef.set({
      enabled,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  } catch (error) {
    await auth.updateUser(uid, { disabled: previousDisabled }).catch(() => {});
    throw new HttpsError("internal", "Login status update failed; the previous Auth status was restored.");
  }
  return { success: true, enabled };
});

exports.resetMemberLoginPassword = onCall(async (request) => {
  requireAdmin(request);
  const uid = cleanText(request.data && request.data.uid, 128);
  const password = request.data && request.data.password;
  if (!uid || !validPassword(password)) throw new HttpsError("invalid-argument", "UID and a 6 to 8 digit password are required.");
  const accountRef = db.collection("member_accounts").doc(uid);
  const accountSnap = await accountRef.get();
  if (!accountSnap.exists) throw new HttpsError("not-found", "Member account not found.");
  await auth.updateUser(uid, { password });
  // Revoke existing refresh tokens so old sessions must authenticate again.
  await auth.revokeRefreshTokens(uid);
  await accountRef.set({
    passwordResetAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  }, { merge: true });
  return { success: true };
});


exports.resetMemberAccessCode = onCall(async (request) => {
  requireAdmin(request);
  const uid = cleanText(request.data && request.data.uid, 128);
  const newCode = normalizeCode(request.data && request.data.newAccessCode);
  if (!uid || !/^VR1-[A-Z0-9]{5,12}$/.test(newCode)) {
    throw new HttpsError("invalid-argument", "UID and a valid new VR1 Access Code are required.");
  }
  const accountRef = db.collection("member_accounts").doc(uid);
  const accountSnap = await accountRef.get();
  if (!accountSnap.exists) throw new HttpsError("not-found", "Member account not found.");
  const account = accountSnap.data() || {};
  const oldCode = normalizeCode(account.accessCode);
  const newCodeRef = db.collection("member_access_codes").doc(newCode);
  const newCodeSnap = await newCodeRef.get();
  if (newCodeSnap.exists && newCodeSnap.data().uid !== uid) {
    throw new HttpsError("already-exists", "This Access Code is already in use.");
  }
  const newEmail = newCode.toLowerCase() + "@members.vr1digital.com";
  const oldEmail = oldCode ? oldCode.toLowerCase() + "@members.vr1digital.com" : null;
  const currentAuthUser = await auth.getUser(uid);
  await auth.updateUser(uid, { email: newEmail });
  try {
    await db.runTransaction(async (tx) => {
      const [latest, reserved] = await Promise.all([
        tx.get(accountRef),
        tx.get(newCodeRef)
      ]);
      if (!latest.exists) throw new HttpsError("not-found", "Member account not found.");
      if (reserved.exists && reserved.data().uid !== uid) {
        throw new HttpsError("already-exists", "This Access Code is already in use.");
      }
      const memberships = Array.isArray(latest.data().memberships) ? latest.data().memberships : [];
      tx.set(newCodeRef, { uid, accessCode: newCode, updatedAt: admin.firestore.FieldValue.serverTimestamp() });
      if (oldCode && oldCode !== newCode) tx.delete(db.collection("member_access_codes").doc(oldCode));
      tx.set(accountRef, {
        accessCode: newCode, accessCodeLast4: newCode.slice(-4),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      memberships.forEach(m => {
        tx.set(memberRef(m.kuriId, m.memberId), {
          accountUid: uid, accessCodeLast4: newCode.slice(-4),
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
      });
    });
  } catch (error) {
    // Restore the Auth email if the Firestore mapping transaction fails.
    await auth.updateUser(uid, { email: currentAuthUser.email }).catch(() => {});
    if (error instanceof HttpsError) throw error;
    throw new HttpsError("internal", "Access Code mapping failed; the previous login email was restored.");
  }
  return { success: true, accessCode: newCode };
});
