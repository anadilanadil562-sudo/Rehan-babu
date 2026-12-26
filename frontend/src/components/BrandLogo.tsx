interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 36, className = '' }: BrandLogoProps) {
  return (
    <div
      className={`accent-gradient flex items-center justify-center rounded-2xl shadow-lg shrink-0 relative overflow-hidden ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.72)}
        height={Math.round(size * 0.72)}
        viewBox="0 0 64 64"
        fill="none"
      >
        <path
          d="M16 50V14h15c9 0 15 5 15 12.5 0 6.5-4.3 11.2-11.2 12.4L47 50H36.6L26 37.6h-1.8V50H16zm8.2-20h6.4c4.3 0 6.8-2.1 6.8-5.6s-2.5-5.6-6.8-5.6h-6.4V30z"
          fill="#ffffff"
        />
        <path
          d="M50 8l2 6.5 6.5 2-6.5 2L50 25l-2-6.5-6.5-2 6.5-2L50 8z"
          fill="#bae6fd"
        />
      </svg>
    </div>
  );
}
