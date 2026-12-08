import React from "react";

interface IverifyLogoProps {
  size?: number;
  className?: string;
}

export function IverifyLogo({ size = 36, className = "" }: IverifyLogoProps) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center aspect-square shrink-0 ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="IVerify Shield Emblem"
      >
        <path
          d="M20 3L6 9.2V19.5C6 28.4 12 35.6 20 38C28 35.6 34 28.4 34 19.5V9.2L20 3Z"
          fill="#00AAAD"
          fillOpacity="0.16"
          stroke="#00AAAD"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M14.5 20.2L18.2 23.9L26 16.1"
          stroke="#FF9900"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="11" r="1.6" fill="#00AAAD" />
      </svg>
    </div>
  );
}
