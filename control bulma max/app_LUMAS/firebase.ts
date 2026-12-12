import AsyncStorage from '@react-native-async-storage/async-storage';
import {FirebaseApp, getApp, getApps, initializeApp} from 'firebase/app';
import {
  Auth,
  getAuth,
  getReactNativePersistence,
  initializeAuth,
} from 'firebase/auth';
import {getDatabase} from 'firebase/database';

const firebaseConfig = {
  apiKey: 'AIzaSyAW5ZVmPR77XHd6lDcRFk3aYpSsU_Pob_I',
  authDomain: 'lumias-app.firebaseapp.com',
  databaseURL: 'https://lumias-app-default-rtdb.firebaseio.com',
  projectId: 'lumias-app',
  storageBucket: 'lumias-app.firebasestorage.app',
  messagingSenderId: '460294279998',
  appId: '1:460294279998:android:763e367ec4bb0f9f00926f',
};

export const firebaseApp: FirebaseApp = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

let firebaseAuth: Auth;
try {
  firebaseAuth = initializeAuth(firebaseApp, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch {
  firebaseAuth = getAuth(firebaseApp);
}

export const auth = firebaseAuth;
export const database = getDatabase(firebaseApp);
