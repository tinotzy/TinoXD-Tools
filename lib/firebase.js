import { initializeApp, getApps } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
const config={
 apiKey:process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
 authDomain:process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
 projectId:process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
 appId:process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
const ready=Object.values(config).every(Boolean);
const app=ready?(getApps().length?getApps()[0]:initializeApp(config)):null;
export const auth=app?getAuth(app):null;
export const googleProvider=new GoogleAuthProvider();
export const firebaseConfigured=Boolean(auth);
