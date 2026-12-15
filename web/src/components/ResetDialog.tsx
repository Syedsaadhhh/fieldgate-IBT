import { useEffect, useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { HoldButton } from "./HoldButton";

export function ResetDialog({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const valid = reason.trim().length >= 3 && reason.trim().length <= 80;

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => input.current?.focus(), 60);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="reset-title">
        <div className="modal-head">
          <span className="section-label"><RotateCcw size={15} /> Release latch</span>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close reset dialog">
            <X size={18} />
          </button>
        </div>
        <h2 id="reset-title">Reset to standby</h2>
        <p className="modal-copy">
          Reset is only accepted after the setpoint has reached zero. Record why the hazard is cleared.
          The authorized NAME is cleared; the operator must authorize again.
        </p>
        <label className="field">
          <span>Reason <em>required</em></span>
          <input
            ref={input}
            value={reason}
            maxLength={80}
            onChange={(event) => setReason(event.target.value)}
            placeholder="e.g. Bale cleared, windrow inspected"
            aria-describedby="reason-help"
          />
        </label>
        <div className="field-help" id="reason-help">
          {reason.trim().length}/80 · 3 characters minimum · stored in the hash chain
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
          <HoldButton
            className="btn btn-danger"
            disabled={!valid}
            onConfirm={() => {
              onConfirm(reason.trim());
              onClose();
            }}
            label="Press and hold for 1.5 seconds to reset with the recorded reason"
          >
            <RotateCcw size={15} /> Hold 1.5 s to reset
          </HoldButton>
        </div>
      </div>
    </div>
  );
}
