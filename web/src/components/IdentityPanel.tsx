import { Copy, Fingerprint, RadioTower, ShieldAlert } from "lucide-react";
import type { LogRecord, Status } from "../lib/recording";
import {
  NAME_FIELDS,
  decodeName,
  diffFields,
  functionLabel,
  industryLabel,
  manufacturerLabel,
  nameHex,
} from "../lib/isoname";

export function IdentityPanel({ status, logs }: { status: Status | null; logs: LogRecord[] }) {
  if (!status || status.authorized_name === "0x0000000000000000") {
    return (
      <section className="panel identity-panel" aria-label="Who is driving">
        <div className="panel-head">
          <span className="panel-title"><Fingerprint size={16} /> Who is driving?</span>
        </div>
        <div className="empty-state">
          <Fingerprint size={28} />
          <strong>No authorized NAME</strong>
          <span>Nothing can command the tractor until the operator authorizes an implement.</span>
        </div>
      </section>
    );
  }

  const authorized = decodeName(BigInt(status.authorized_name));
  const change = [...logs].reverse().find((log) => log.event === "IDENTITY_CHANGE" || log.event === "UNAUTH_NAME");
  const observed = change?.detail.match(/name=(0x[0-9a-fA-F]+)/)?.[1];
  const observedName = observed ? decodeName(BigInt(observed)) : null;
  const changed = observedName ? diffFields(authorized, observedName) : new Set<keyof typeof authorized>();
  const age = status.last_cmd_age_ms;
  const ageTone = age > 300 ? "alarm" : age > 150 ? "advisory" : "normal";
  const agePct = Math.min(100, (age / 300) * 100);

  return (
    <section className={`panel identity-panel ${observedName ? "has-split" : ""}`} aria-label="Who is driving">
      <div className="panel-head">
        <span className="panel-title"><Fingerprint size={16} /> Who is driving?</span>
        <span className="micro">ISO NAME</span>
      </div>

      <div className="identity-hero">
        <span className="identity-label">Authorized implement</span>
        <div className="identity-name">
          <code>{status.authorized_name}</code>
          <button
            type="button"
            className="icon-btn"
            aria-label="Copy authorized NAME"
            onClick={() => void navigator.clipboard?.writeText(status.authorized_name)}
          >
            <Copy size={14} />
          </button>
        </div>
        <div className="identity-tags">
          <span><RadioTower size={13} /> SA 0x{status.implement_sa.toString(16).padStart(2, "0")}</span>
          <span>{manufacturerLabel(authorized.manufacturerCode)}</span>
          <span>{functionLabel(authorized.functionCode)}</span>
        </div>
      </div>

      <div className="freshness">
        <div className="freshness-head">
          <span className="micro">Last command age</span>
          <strong className={`tone-${ageTone}`}>{age} ms</strong>
        </div>
        <div className="freshness-track" role="meter" aria-valuemin={0} aria-valuemax={300} aria-valuenow={Math.min(age, 300)} aria-label="Command freshness">
          <span className={`tone-${ageTone}`} style={{ width: `${agePct}%` }} />
          <i style={{ left: "50%" }} />
          <i style={{ left: "100%" }} />
        </div>
        <div className="freshness-scale"><span>0</span><span>150</span><span>300 ms</span></div>
      </div>

      {observedName && (
        <div className="identity-split" role="alert">
          <div className="split-head">
            <ShieldAlert size={16} />
            <div>
              <strong>{change?.event === "IDENTITY_CHANGE" ? "Address identity changed" : "Unauthorized name seen"}</strong>
              <span>{change ? `${(change.t_ms / 1000).toFixed(2)}s` : ""} · observed {observed}</span>
            </div>
          </div>
          <div className="split-compare">
            <div>
              <span className="micro">Authorized</span>
              <code>{status.authorized_name}</code>
            </div>
            <div>
              <span className="micro">Now at address</span>
              <code>{nameHex(BigInt(observed!))}</code>
            </div>
          </div>
        </div>
      )}

      <div className="name-grid">
        {NAME_FIELDS.map((field) => (
          <div key={field.key} className={changed.has(field.key) ? "is-changed" : ""}>
            <span className="micro">{field.label}</span>
            <strong>{field.key === "manufacturerCode" ? `0x${authorized[field.key].toString(16)}` : authorized[field.key]}</strong>
            {changed.has(field.key) && observedName && (
              <em>→ {field.key === "manufacturerCode" ? `0x${observedName[field.key].toString(16)}` : observedName[field.key]}</em>
            )}
          </div>
        ))}
      </div>

      <div className="identity-foot">
        <span>{industryLabel(authorized.industryGroup)}</span>
        <span>{authorized.selfConfigurable ? "Self-configurable" : "Fixed address"}</span>
      </div>
    </section>
  );
}
