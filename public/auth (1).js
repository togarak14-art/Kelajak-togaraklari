// Umumiy Firebase ulanishi va autentifikatsiya yordamchilari.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { firebaseConfig } from "./firebase-config.js";

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
const functions = getFunctions(app); // Cloud Functions: us-central1 (default)

const MESSAGES = {
  "auth/email-already-in-use": "Bu email allaqachon ro‘yxatdan o‘tgan.",
  "auth/invalid-email": "Email manzili noto‘g‘ri.",
  "auth/weak-password": "Parol kamida 6 belgidan iborat bo‘lsin.",
  "auth/invalid-credential": "Email yoki parol noto‘g‘ri.",
  "auth/too-many-requests": "Juda ko‘p urinish. Keyinroq qayta urinib ko‘ring.",
  "auth/network-request-failed": "Internet aloqasi yo‘q."
};

// Foydalanuvchiga ko‘rsatiladigan xato matni
export function errorText(e) {
  if (MESSAGES[e?.code]) return MESSAGES[e.code];
  const msg = e?.message?.replace(/^Firebase: /, "").replace(/\s*\(auth\/[^)]*\)\.?$/, "");
  return msg || "Noma’lum xatolik yuz berdi.";
}

export async function register({ name, email, password }) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: name });
  await setDoc(doc(db, "users", cred.user.uid), {
    name, email, role: "none", orgId: null, createdAt: serverTimestamp()
  });
  return cred.user;
}

export function login(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export function logout() {
  return signOut(auth);
}

// Profilni oladi. Profil bo‘lmasa, rolsiz (none) profil yaratadi.
export async function loadProfile(user) {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, { name: user.displayName || "", email: user.email || "", role: "none", orgId: null, createdAt: serverTimestamp() });
    return { name: user.displayName || "", role: "none", orgId: null, studentIds: [] };
  }
  const d = snap.data();
  return { name: d.name || "", role: d.role || "none", orgId: d.orgId ?? null, studentIds: d.studentIds || [] };
}

// Serverdagi Cloud Function chaqiruvi (rol va taklif faqat serverda tekshiriladi)
export async function callFn(name, data) {
  const res = await httpsCallable(functions, name)(data);
  return res.data;
}

export function joinInvite(code) {
  return callFn("joinWithInvite", { code });
}

// Auth holati o‘zgarganda chaqiriladi: cb({user, profile}) yoki cb(null)
export function watchSession(cb) {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) return cb(null);
    const profile = await loadProfile(user);
    cb({ user, profile });
  });
}
