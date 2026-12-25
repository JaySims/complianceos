import React from "react";

export default function SignatureMark() {
  return (
    <svg
      className="signature-mark"
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M24 2 43 13 43 35 24 46 5 35 5 13Z" fill="#b9e5e6" />
      <path d="M24 2 43 13 31 14 21 12Z" fill="#b9f1de" />
      <path d="M43 13 43 35 36 25 31 14Z" fill="#71c9be" />
      <path d="M43 35 24 46 28 36 36 25Z" fill="#326b7d" />
      <path d="M24 46 5 35 16 34 28 36Z" fill="#91becb" />
      <path d="M5 35 5 13 12 23 16 34Z" fill="#d7f4f1" />
      <path d="M5 13 24 2 21 12 12 23Z" fill="#48859c" />
      <path d="M21 12 31 14 36 25 28 36 16 34 12 23Z" fill="#102232" />
      <path
        d="M24 2 43 13 43 35 24 46 5 35 5 13Z"
        fill="none"
        stroke="#d9f8f0"
        strokeWidth=".75"
      />
    </svg>
  );
}
