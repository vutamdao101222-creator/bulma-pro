/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('../firebase', () => ({
  auth: {},
  upsertUserProfile: jest.fn(async () => ({exists: () => true})),
}));

jest.mock('@react-native-firebase/auth', () => ({
  GoogleAuthProvider: {credential: jest.fn()},
  createUserWithEmailAndPassword: jest.fn(),
  getAuth: jest.fn(() => ({})),
  onAuthStateChanged: jest.fn((_auth, callback) => {
    callback(null);
    return jest.fn();
  }),
  signInWithCredential: jest.fn(),
  signInWithEmailAndPassword: jest.fn(),
  signInWithPhoneNumber: jest.fn(),
  signOut: jest.fn(),
  updateProfile: jest.fn(),
}));

jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(async () => true),
    signIn: jest.fn(),
  },
}));

jest.mock('@react-native-firebase/database', () => ({
  onValue: jest.fn(),
  ref: jest.fn(),
}));

import App from '../App';

test('renders correctly', async () => {
  jest.useFakeTimers();
  let renderer: ReactTestRenderer.ReactTestRenderer;

  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<App />);
  });

  await ReactTestRenderer.act(() => {
    jest.advanceTimersByTime(2800);
  });

  await ReactTestRenderer.act(() => {
    renderer!.unmount();
  });
  jest.useRealTimers();
});
