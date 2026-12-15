import { useEffect, useRef, useState } from "react";

export function HoldButton({
  children,
  onConfirm,
  disabled,
  className = "",
  holdMs = 1500,
  label,
}: {
  children: React.ReactNode;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
  holdMs?: number;
  label?: string;
}) {
  const [progress, setProgress] = useState(0);
  const frame = useRef<number | null>(null);
  const started = useRef<number | null>(null);
  const done = useRef(false);

  const stop = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    started.current = null;
    if (!done.current) setProgress(0);
  };

  const tick = (now: number) => {
    if (started.current === null) started.current = now;
    const ratio = Math.min(1, (now - started.current) / holdMs);
    setProgress(ratio);
    if (ratio >= 1) {
      done.current = true;
      setProgress(1);
      onConfirm();
      window.setTimeout(() => {
        done.current = false;
        setProgress(0);
      }, 500);
      return;
    }
    frame.current = requestAnimationFrame(tick);
  };

  const start = () => {
    if (disabled || started.current !== null) return;
    done.current = false;
    started.current = performance.now();
    frame.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
  }, []);

  return (
    <button
      type="button"
      className={`hold-btn ${className}`}
      disabled={disabled}
      aria-label={label}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onKeyDown={(event) => {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          start();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") stop();
      }}
    >
      <span className="hold-fill" style={{ transform: `scaleX(${progress})` }} />
      <span className="hold-label">{children}</span>
      {progress > 0 && <span className="hold-hint">hold</span>}
    </button>
  );
}
