import { useEffect, useState } from "react";
import { ArrowUpRight, BadgeCheck, BookOpen, Cpu, FlaskConical, ShieldAlert, ShieldCheck } from "lucide-react";
import type { Campaign, QnxEvidence } from "../lib/campaign";
import { fetchJson } from "../lib/campaign";

function ms(value: number | null): string {
  return value === null ? "—" : `${value} ms`;
}

export function EvidencePage() {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [qnx, setQnx] = useState<QnxEvidence | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([fetchJson<Campaign>("/data/campaign.json"), fetchJson<QnxEvidence>("/data/qnx.json")]).then(
      ([nextCampaign, nextQnx]) => {
        setCampaign(nextCampaign);
        setQnx(nextQnx);
        setLoaded(true);
      },
    );
  }, []);

  return (
    <main className="page evidence-page">
      <header className="page-hero">
        <span className="section-label"><FlaskConical size={15} /> Evidence file · 15 December 2026</span>
        <h1>Evidence, not adjectives.</h1>
        <p>
          Every intervention in this console is written to a sequenced SHA-256 chain. The campaign
          below re-ran the real binaries on the QNX 8.0 guest ten times per case and counted the
          outcomes from those records. QNX data is labelled QNX; one host-recorded scenario stays
          labelled host.
        </p>
        <div className="hero-chips">
          <span><BadgeCheck size={14} /> {campaign ? `${campaign.totals.passed}/${campaign.totals.trials} trials passed` : "Campaign pending"}</span>
          <span><ShieldCheck size={14} /> FieldGate behaviour (own software)</span>
          <span><Cpu size={14} /> {campaign?.environment.target ?? "QNX 8.0 guest"}</span>
        </div>
      </header>

      <section className="evidence-grid">
        <article className="proof-card campaign-card">
          <div className="proof-head">
            <div>
              <span className="micro">Ten-trial campaign</span>
              <h2>What was run</h2>
              <p>Trigger-to-latch is measured from the fault frame to the arbiter's own SAFE_STOP record.</p>
            </div>
            <span className="metric-label">FieldGate behaviour (own software)</span>
          </div>

          {!loaded ? (
            <div className="table-skeleton" aria-busy="true" />
          ) : !campaign ? (
            <div className="empty-state">
              <ShieldAlert size={26} />
              <strong>No campaign artifact in this build</strong>
              <span>Run <code>python3 scripts/qnx_evidence.py campaign</code> on the station.</span>
            </div>
          ) : (
            <div className="campaign-table" role="table" aria-label="Campaign results">
              <div className="campaign-row campaign-header" role="row">
                <span>Case</span><span>Expected</span><span>Runs</span><span>Pass</span><span>p50</span><span>Max</span>
              </div>
              {campaign.cases.map((item) => (
                <div className="campaign-row" role="row" key={item.id}>
                  <span className="case-cell"><b>{item.id}</b> {item.name}</span>
                  <span className="expected-cell">{item.expected}</span>
                  <span className="mono">{item.trials}</span>
                  <span className={`pass-cell ${item.passed === item.trials ? "ok" : "bad"}`}>{item.passed}/{item.trials}</span>
                  <span className="mono">{ms(item.p50_ms)}</span>
                  <span className="mono">{ms(item.max_ms)}</span>
                </div>
              ))}
              <div className="campaign-row campaign-total" role="row">
                <span>Total</span><span>{campaign.generated_at}</span><span className="mono">{campaign.totals.trials}</span>
                <span className="pass-cell ok">{campaign.totals.passed}/{campaign.totals.trials}</span><span /><span />
              </div>
            </div>
          )}

          {campaign && (
            <p className="source-line">
              Source: {campaign.environment.os} · {campaign.environment.transport} · commit {campaign.commit}
              {campaign.dirty ? " (dirty tree)" : ""}. OS and transport are context, not a performance comparison.
            </p>
          )}
        </article>

        <aside className="evidence-side">
          <article className="proof-card">
            <span className="micro">Upstream library</span>
            <h2>{campaign?.upstream.name ?? "AgIsoStack++"}</h2>
            {campaign ? (
              <>
                <strong className="big-metric">{campaign.upstream.passed}<em>/{campaign.upstream.total}</em></strong>
                <p>tests pass on {campaign.upstream.target.toLowerCase()}.</p>
                <span className="source-line">{campaign.upstream.note}</span>
              </>
            ) : (
              <p>No upstream summary in this build.</p>
            )}
          </article>

          <article className={`proof-card ${qnx?.available ? "qnx-ok" : "qnx-blocked"}`}>
            <span className="micro">QNX 8.0</span>
            <h2>{qnx?.available ? `QNX ${qnx.version} · on target` : "Not claimed"}</h2>
            {qnx?.available ? (
              <>
                <p>{qnx.note}</p>
                {qnx.upstream_total ? (
                  <span className="source-line">
                    {qnx.upstream_passed}/{qnx.upstream_total} upstream AgIsoStack++ tests on the guest.
                  </span>
                ) : null}
                <span className="source-line">Binaries cross-compiled with SDP 8.0, run under QEMU/KVM as guest processes.</span>
              </>
            ) : (
              <>
                <p>{qnx?.note ?? "This build contains host-harness recordings only. No QNX compile, guest boot or on-target result is represented here."}</p>
                <span className="source-line">Human action: accept the QNX licence and sign in on the build station, then re-record.</span>
              </>
            )}
          </article>
        </aside>
      </section>

      <section className="proof-card qnx-table-card">
        <div className="proof-head">
          <div>
            <span className="micro">QNX feature evidence</span>
            <h2>What is actually demonstrated</h2>
            <p>Rows stay unverified until the on-target check has run. Host results never fill a QNX row.</p>
          </div>
        </div>
        {qnx?.features?.length ? (
          <div className="qnx-table">
            {qnx.features.map((feature) => (
              <div key={feature.name}>
                <span>{feature.name}</span>
                <code>{feature.evidence}</code>
                <b className={feature.status === "verified" ? "ok" : "warn"}>{feature.status}</b>
              </div>
            ))}
          </div>
        ) : (
          <div className="qnx-empty">
            <ShieldAlert size={20} />
            <div>
              <strong>No QNX row is verified in this build.</strong>
              <span>VirtualCAN is an in-process simulation. It does not exercise QNX io-sock, a real CAN controller or a physical ISOBUS segment.</span>
            </div>
          </div>
        )}
      </section>

      <section className="why-grid">
        <article>
          <span className="section-label"><BookOpen size={15} /> Why this matters</span>
          <h2>The bus has no authentication.</h2>
          <p>
            ISO 11783 gives every ECU a NAME and an address claim, but no signature. A device that
            can claim an address can send speed commands. TIM balers already command ground speed
            for wrapping and ejection; retrofit autonomy kits add more writers.
          </p>
          <a href="https://www.can-cia.org/" target="_blank" rel="noreferrer">
            CAN in Automation on J1939 address claim <ArrowUpRight size={14} />
          </a>
        </article>
        <article>
          <span className="section-label"><BookOpen size={15} /> Regulation</span>
          <h2>Evidence of intervention.</h2>
          <p>
            EU Machinery Regulation 2023/1230 applies from 20 January 2027. Annex III 1.1.9 covers
            failures of control systems and the evidence needed to show protective measures worked.
            A hash-chained record is that evidence in a form an auditor can check.
          </p>
          <a href="https://eur-lex.europa.eu/eli/reg/2023/1230/oj" target="_blank" rel="noreferrer">
            Regulation (EU) 2023/1230 <ArrowUpRight size={14} />
          </a>
        </article>
        <article>
          <span className="section-label"><ShieldCheck size={15} /> Limits</span>
          <h2>Simulation, stated plainly.</h2>
          <p>
            This is not a safety-certified product and not AEF TIM certified. The numbers are
            FieldGate's own behaviour on the QNX guest, using VirtualCAN. They are not a physical
            CAN measurement and not an operating-system comparison. No real tractor was actuated.
          </p>
        </article>
      </section>
    </main>
  );
}
