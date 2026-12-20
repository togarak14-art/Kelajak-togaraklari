// Firebase web konfiguratsiyasi.
// Bu qiymatlar ochiq identifikatorlar: maxfiy emas. Xavfsizlik Firestore Security Rules
// va Cloud Functions orqali ta'minlanadi.
// MAXFIY kalitlarni (AI API kalit, service account JSON) bu faylga QO'YMANG.
// Ularni Cloud Functions ichida yoki Secret Manager orqali ishlating.
//
// Qiymatlarni Firebase Console > Project settings > Your apps > Web app dan oling.
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:0000000000000000"
};
