// Ötüken - Firebase project of the optional cloud accounts (public web config; safe to ship).
// (2026-12-25) Berat's own project otuken-oyunu, free Spark plan, no payment card (Google sign-in; Firestore in europe-west3, rules: firestore.rules: users/{uid}/** owner
// only, names get / create / delete own, profiles public read).
// Only the free Spark features are used: Email/Password auth (Identity Toolkit + Secure Token) and
// Firestore (REST). No Cloud Storage, no Cloud Functions.
export const FIREBASE = Object.freeze({
  apiKey: 'AIzaSyCV8Q0sGEppVLKTvThz2TSvUwVzQaUSVxQ',
  authDomain: 'otuken-oyunu.firebaseapp.com',
  projectId: 'otuken-oyunu',
  storageBucket: 'otuken-oyunu.firebasestorage.app',
  messagingSenderId: '549698007495',
  appId: '1:549698007495:web:4c078320869b336758a9e2',
});

export default FIREBASE;
