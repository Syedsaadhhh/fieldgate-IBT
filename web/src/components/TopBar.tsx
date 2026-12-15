import { AlertTriangle, ChevronRight, Radio, ShieldCheck } from "lucide-react";
import { useConsole } from "../store";
import { Link } from "./Link";
import { GateMark } from "./GateMark";

export function TopBar({
  route,
  onScenarios,
}: {
  route: string;
  onScenarios: () => void;
}) {
  const source = useConsole((state) => state.source);
  const sourceLabel = useConsole((state) => state.sourceLabel);
  const connection = useConsole((state) => state.connection);
  const status = useConsole((state) => state.status);
  const chain = useConsole((state) => state.chain);
  const chainDetail = useConsole((state) => state.chainDetail);
  const latency = useConsole((state) => state.latencyMs);

  const health =
    connection === "replay"
      ? "REPLAY"
      : connection === "stale"
        ? "STALE"
        : connection === "live"
          ? `${latency ?? "—"} ms`
          : "OFFLINE";

  const chainClass = chain === "verified" ? "ok" : chain === "broken" ? "bad" : "warn";
  const chainText =
    chain === "verified"
      ? `Chain verified · seq ${status?.log_seq ?? 0}`
      : chain === "broken"
        ? chainDetail
        : "Not verified";

  return (
    <header className="topbar">
      <Link href="/" className="brand" aria-label="FieldGate console">
        <GateMark />
        <span className="brand-word">FieldGate</span>
        <span className="brand-tag">Tractor command integrity</span>
      </Link>

      <div className="topmeta">
        <span className={`source-badge source-${source}`} title="Data source is reported by the recording or bridge, never hard-coded">
          <Radio size={13} aria-hidden="true" />
          {sourceLabel}
        </span>
        <span className={`health health-${connection}`} aria-label={`Connection: ${health}`}>
          <i />
          {health}
        </span>
        <span className={`chain-chip chain-${chainClass}`} title={chainDetail}>
          {chain === "broken" ? <AlertTriangle size={13} aria-hidden="true" /> : <ShieldCheck size={13} aria-hidden="true" />}
          {chainText}
        </span>
      </div>

      <nav className="topnav" aria-label="Primary">
        <Link href="/" className={route === "/" ? "is-active" : ""}>Console</Link>
        <Link href="/evidence" className={route === "/evidence" ? "is-active" : ""}>Evidence</Link>
        <Link href="/about" className={route === "/about" ? "is-active" : ""}>About</Link>
        <button type="button" className="scenario-button" onClick={onScenarios}>
          Scenarios <kbd>S</kbd> <ChevronRight size={14} aria-hidden="true" />
        </button>
      </nav>
    </header>
  );
}
