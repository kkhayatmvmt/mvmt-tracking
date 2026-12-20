// mvmt tracking — cloud sync settings.
//
// Leave firebaseConfig as null  → the app runs in LOCAL MODE (data stays on this one device).
// Paste your Firebase web config → the app runs in CLOUD MODE (iPhone + tablet stay in sync).
//
// See README.md, Part B, for where to copy this from. These values are not secret:
// your data is protected by the Firestore rules in firestore.rules, not by hiding this file.

export const firebaseConfig = {
  apiKey: "AIzaSyCfTKSV8uQawz3092zayDXIeazkzealIzU",
  authDomain: "mvmt-tracking.firebaseapp.com",
  projectId: "mvmt-tracking",
  storageBucket: "mvmt-tracking.firebasestorage.app",
  messagingSenderId: "495669286156",
  appId: "1:495669286156:web:802f9e38cfc24a24db6529"
};

/* Example of what it looks like once filled in:
export const firebaseConfig = {
  apiKey: "AIza...",
  authDomain: "mvmt-tracking-12345.firebaseapp.com",
  projectId: "mvmt-tracking-12345",
  storageBucket: "mvmt-tracking-12345.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef123456"
};
*/

// Optional extra lock: only these sign-in emails may open the app. Example: ["me@gmail.com"]
export const ALLOWED_EMAILS = [];
