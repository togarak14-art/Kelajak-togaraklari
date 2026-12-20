// Cloud Functions: taklif kodlari va xavfsiz tashkilotga qo‘shilish.
// Maxfiy kalitlar shu yerda, serverda saqlanadi (frontendga chiqmaydi).
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");
const { randomBytes } = require("crypto");

initializeApp();
const db = getFirestore();
const ROLES = ["org_admin", "teacher", "student", "parent"];

async function callerProfile(auth) {
  if (!auth) throw new HttpsError("unauthenticated", "Avval tizimga kiring.");
  const snap = await db.doc(`users/${auth.uid}`).get();
  return snap.data() || {};
}

// Admin taklif kodi yaratadi (super_admin yoki o‘z tashkilotining org_admin'i)
exports.createInvite = onCall(async (req) => {
  const me = await callerProfile(req.auth);
  const { orgId, role, studentId = null } = req.data || {};

  const allowed = me.role === "super_admin" || (me.role === "org_admin" && me.orgId === orgId);
  if (!allowed) throw new HttpsError("permission-denied", "Ruxsat yo‘q.");
  if (!ROLES.includes(role)) throw new HttpsError("invalid-argument", "Noto‘g‘ri rol.");

  if (role === "student" || role === "parent") {
    if (!studentId) throw new HttpsError("invalid-argument", "O‘quvchi tanlanmagan.");
    const st = await db.doc(`organizations/${orgId}/students/${studentId}`).get();
    if (!st.exists) throw new HttpsError("not-found", "O‘quvchi topilmadi.");
  }

  const code = randomBytes(5).toString("hex").toUpperCase(); // 10 belgi
  await db.doc(`invites/${code}`).set({
    orgId,
    role,
    studentId,
    used: false,
    createdBy: req.auth.uid,
    expiresAt: Timestamp.fromMillis(Date.now() + 7 * 24 * 3600 * 1000),
    createdAt: FieldValue.serverTimestamp(),
  });
  return { code };
});

// Foydalanuvchi taklif kodi bilan tashkilotga qo‘shiladi
exports.joinWithInvite = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Avval tizimga kiring.");
  const code = String((req.data || {}).code || "").trim().toUpperCase();
  if (!code) throw new HttpsError("invalid-argument", "Taklif kodini kiriting.");

  const uid = req.auth.uid;
  const invRef = db.doc(`invites/${code}`);
  const userRef = db.doc(`users/${uid}`);

  return db.runTransaction(async (tx) => {
    const [inv, userSnap] = await Promise.all([tx.get(invRef), tx.get(userRef)]);
    if (!inv.exists) throw new HttpsError("not-found", "Taklif kodi topilmadi.");

    const d = inv.data();
    if (d.used) throw new HttpsError("failed-precondition", "Bu kod allaqachon ishlatilgan.");
    if (d.expiresAt.toMillis() < Date.now()) throw new HttpsError("deadline-exceeded", "Taklif kodi muddati tugagan.");

    const user = userSnap.data() || {};
    if (user.orgId && user.orgId !== d.orgId) {
      throw new HttpsError("already-exists", "Siz boshqa tashkilotga bog‘langansiz.");
    }
    if (user.role && user.role !== "none" && user.role !== d.role) {
      throw new HttpsError("failed-precondition", "Sizning rolingiz bu kod bilan mos emas.");
    }

    tx.update(invRef, { used: true, usedBy: uid, usedAt: FieldValue.serverTimestamp() });
    tx.set(db.doc(`organizations/${d.orgId}/members/${uid}`), {
      role: d.role,
      studentId: d.studentId,
      joinedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    if (d.role === "teacher") {
      tx.set(db.doc(`organizations/${d.orgId}/teachers/${uid}`), {
        uid, name: user.name || "", phone: "", createdAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    }

    const userUpdate = { orgId: d.orgId, role: d.role, updatedAt: FieldValue.serverTimestamp() };
    if (d.studentId) userUpdate.studentIds = FieldValue.arrayUnion(d.studentId);
    tx.set(userRef, userUpdate, { merge: true });

    return { orgId: d.orgId, role: d.role };
  });
});
