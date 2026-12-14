import React from 'react';
import {Path, Svg} from 'react-native-svg';

export function EmailIcon() {
  return (
    <Svg width="28" height="28" viewBox="0 0 28 28">
      <Path
        d="M4 6.5h20v15H4z M4 8l10 7 10-7"
        fill="none"
        stroke="#626a72"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function LockIcon() {
  return (
    <Svg width="28" height="28" viewBox="0 0 28 28">
      <Path
        d="M8 12V9a6 6 0 0112 0v3 M6 12h16v12H6z M14 17v3"
        fill="none"
        stroke="#626a72"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function EyeIcon({hidden}: {hidden: boolean}) {
  return (
    <Svg width="28" height="28" viewBox="0 0 28 28">
      <Path
        d="M3.5 14s3.8-6 10.5-6 10.5 6 10.5 6-3.8 6-10.5 6S3.5 14 3.5 14z"
        fill="none"
        stroke="#626a72"
        strokeWidth="1.8"
      />
      <Path
        d="M14 11a3 3 0 100 6 3 3 0 000-6z"
        fill="none"
        stroke="#626a72"
        strokeWidth="1.8"
      />
      {hidden && (
        <Path d="M5 5l18 18" stroke="#626a72" strokeWidth="1.8" />
      )}
    </Svg>
  );
}

export function KeyIcon() {
  return (
    <Svg width="26" height="26" viewBox="0 0 28 28">
      <Path
        d="M17.5 5a5.5 5.5 0 11-3.8 9.5L5 23.2V19h3v-3h3l2.7-2.7A5.5 5.5 0 0117.5 5z M17.5 8.5h.01"
        fill="none"
        stroke="#f26b18"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function BackIcon() {
  return (
    <Svg width="24" height="24" viewBox="0 0 24 24">
      <Path
        d="M15 5l-7 7 7 7"
        fill="none"
        stroke="#24282c"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function UserIcon() {
  return (
    <Svg width="22" height="22" viewBox="0 0 24 24">
      <Path
        d="M12 12a4 4 0 100-8 4 4 0 000 8z M4 21c.8-4 3.4-6 8-6s7.2 2 8 6"
        fill="none"
        stroke="#626a72"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function PhoneIcon() {
  return (
    <Svg width="22" height="22" viewBox="0 0 24 24">
      <Path
        d="M7 4l3 1-1 3c1 2 2 3 4 4l3-1 1 3c-1 2-2 3-4 3-4-1-7-4-8-8 0-2 1-4 2-5z"
        fill="none"
        stroke="#626a72"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function PersonAddIcon() {
  return (
    <Svg width="36" height="36" viewBox="0 0 46 46">
      <Path
        d="M17 22a7 7 0 100-14 7 7 0 000 14z M4 38c1-7 6-10 13-10s12 3 13 10 M35 21v12 M29 27h12"
        fill="none"
        stroke="#f26b18"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}


export function GoogleIcon() {
  return (
    <Svg width="30" height="30" viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M21.35 12.27c0-.68-.06-1.36-.17-2H12v3.79h5.24a4.48 4.48 0 01-1.94 2.94v2.45h3.14c1.84-1.69 2.91-4.18 2.91-7.18z" />
      <Path fill="#34A853" d="M12 21.5c2.43 0 4.47-.8 5.96-2.16l-3.14-2.45c-.87.58-1.97.92-2.82.92-2.16 0-3.99-1.46-4.65-3.42H4.1v2.53A9 9 0 0012 21.5z" />
      <Path fill="#FBBC05" d="M7.35 14.39a5.4 5.4 0 010-3.39V8.47H4.1a9 9 0 000 8.45l3.25-2.53z" />
      <Path fill="#EA4335" d="M12 7.58c1.32 0 2.5.45 3.43 1.34L18 6.35C16.46 4.91 14.42 4 12 4a9 9 0 00-7.9 4.47l3.25 2.53C8.01 9.04 9.84 7.58 12 7.58z" />
    </Svg>
  );
}

export function AppleIcon() {
  return (
    <Svg width="30" height="30" viewBox="0 0 24 24">
      <Path
        fill="#111315"
        d="M16.7 13.2c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.2 1-4.1 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.3 2.5 1.3-.1 1.8-.8 3.3-.8 1.5 0 1.9.8 3.3.8 1.4 0 2.3-1.2 3.2-2.4 1-1.4 1.4-2.8 1.4-2.9-.1 0-3.2-1.2-3.2-4.3zm-2.3-7.1c.7-.9 1.1-2.1 1-3.3-1 .1-2.3.7-3 1.6-.7.8-1.2 2-1 3.2 1.1.1 2.3-.6 3-1.5z"
      />
    </Svg>
  );
}
