export function GateMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M4 28V4h5v24H4Zm19 0V4h5v24h-5Z" fill="currentColor" />
      <path d="M4 4h24v4H4V4Zm0 20h24v4H4v-4Z" fill="currentColor" opacity=".55" />
      <path d="M13 10h6v12h-6V10Z" fill="var(--active)" opacity=".9" />
      <path d="M11 28h10v2H11v-2Z" fill="var(--alarm)" />
    </svg>
  );
}
