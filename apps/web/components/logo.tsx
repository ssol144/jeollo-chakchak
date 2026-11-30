export function Logo({ size = 28, withText = true }: { size?: number; withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
        <rect width="64" height="64" rx="16" fill="#0B6E53" />
        <path
          d="M18 34l9 9 19-21"
          fill="none"
          stroke="#FBBF24"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {withText && (
        <span className="text-[17px] font-extrabold tracking-tight text-brand-800">절로착착</span>
      )}
    </span>
  );
}
