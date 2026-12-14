// Ötüken - Firebase project of the optional cloud accounts (public web config; safe to ship).
// (2026-12-14) the owner's own project otuken-8a54a (Google sign-in; Firestore in europe-west3, rules: users/{uid}/** owner
// only, names get / create / delete own, profiles public read). It was the original Aevum's aevum-a081f before.
// Only the free Spark features are used: Email/Password auth (Identity Toolkit + Secure Token) and
// Firestore (REST). No Cloud Storage, no Cloud Functions.
export const FIREBASE = Object.freeze({
  apiKey: 'AIzaSyBbR8EXXg_04nswKETAbqXnmQwDw4WVa78',
  authDomain: 'otuken-8a54a.firebaseapp.com',
  projectId: 'otuken-8a54a',
  storageBucket: 'otuken-8a54a.firebasestorage.app',
  messagingSenderId: '46392929964',
  appId: '1:46392929964:web:837795e5a6254b4277b909',
});

export default FIREBASE;
