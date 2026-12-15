import { useEffect, useMemo, useRef, useState } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import type { LogRecord, Recording, Status } from "../lib/recording";

const COLORS = {
  text: "#E6E8EA",
  muted: "#9AA3AB",
  border: "#2A3036",
  active: "#7FB38A",
  advisory: "#E0A43A",
  alarm: "#E5484D",
  info: "#6EA8D9",
  surface: "#161A1D",
};

function marker(log: LogRecord): { shape: "reject" | "clamp" | "stop"; color: string } | null {
  if (log.event === "CMD_REJECT") return { shape: "reject", color: COLORS.alarm };
  if (log.event === "CMD_CLAMP") return { shape: "clamp", color: COLORS.advisory };
  if (log.event === "SAFE_STOP") return { shape: "stop", color: COLORS.alarm };
  return null;
}

export function SpeedChart({
  recording,
  t,
  logs,
  onSeek,
}: {
  recording: Recording;
  t: number;
  logs: LogRecord[];
  onSeek: (t: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<uPlot | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const tRef = useRef(t);
  const logsRef = useRef(logs);
  const idRef = useRef(`chart-${Math.random().toString(36).slice(2)}`);

  const data = useMemo(() => {
    const times: number[] = [];
    const cmd: number[] = [];
    const set: number[] = [];
    const tractor: number[] = [];
    const low: number[] = [];
    const high: number[] = [];
    const ramp = 2;
    for (const message of recording.messages) {
      if (message.type !== "status") continue;
      const status = message.data as Status;
      times.push(message.t / 1000);
      cmd.push(status.cmd_kmh);
      set.push(status.setpoint_kmh ?? 0);
      tractor.push(status.tractor_kmh);
      low.push(Math.max(0, (status.setpoint_kmh ?? 0) - ramp));
      high.push((status.setpoint_kmh ?? 0) + ramp);
    }
    if (!times.length) {
      times.push(0, 1);
      cmd.push(0, 0);
      set.push(0, 0);
      tractor.push(0, 0);
      low.push(0, 0);
      high.push(0, 0);
    }
    return [times, cmd, set, tractor, low, high] as uPlot.AlignedData;
  }, [recording]);

  useEffect(() => {
    tRef.current = t;
    chart.current?.redraw();
  }, [t]);

  useEffect(() => {
    logsRef.current = logs;
  }, [logs]);

  useEffect(() => {
    if (!host.current) return;
    const width = host.current.clientWidth;
    const height = host.current.clientHeight;

    const drawBand = (u: uPlot) => {
      const { ctx } = u;
      const times = u.data[0] as number[];
      const low = u.data[4] as number[];
      const high = u.data[5] as number[];
      if (!times.length) return;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < times.length; i++) {
        const x = u.valToPos(times[i], "x", true);
        const y = u.valToPos(high[i], "y", true);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let i = times.length - 1; i >= 0; i--) {
        const x = u.valToPos(times[i], "x", true);
        const y = u.valToPos(low[i], "y", true);
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(110,168,217,0.055)";
      ctx.fill();
      ctx.restore();
    };

    const drawMax = (u: uPlot) => {
      const { ctx, bbox } = u;
      const y = u.valToPos(12, "y", true);
      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = "rgba(229,72,77,0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bbox.left, y);
      ctx.lineTo(bbox.left + bbox.width, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(229,72,77,0.75)";
      ctx.font = "10px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText("MAX 12.0", bbox.left + bbox.width - 6, y - 6);
      ctx.restore();
    };

    const drawMarkers = (u: uPlot) => {
      const { ctx, bbox } = u;
      const playhead = tRef.current / 1000;
      for (const log of logsRef.current) {
        if (log.t_ms / 1000 > playhead) continue;
        const spec = marker(log);
        if (!spec) continue;
        const x = u.valToPos(log.t_ms / 1000, "x", true);
        const y = bbox.top + bbox.height - 9;
        ctx.save();
        ctx.fillStyle = spec.color;
        ctx.strokeStyle = spec.color;
        ctx.lineWidth = 1.2;
        if (spec.shape === "reject") {
          ctx.beginPath();
          ctx.moveTo(x, y - 5);
          ctx.lineTo(x + 5, y + 3);
          ctx.lineTo(x - 5, y + 3);
          ctx.closePath();
          ctx.fill();
        } else if (spec.shape === "clamp") {
          ctx.beginPath();
          ctx.moveTo(x, y - 5);
          ctx.lineTo(x + 5, y);
          ctx.lineTo(x, y + 5);
          ctx.lineTo(x - 5, y);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(x - 4, y - 4, 8, 8);
        }
        ctx.restore();
      }
    };

    const drawFuture = (u: uPlot) => {
      const { ctx, bbox } = u;
      const x = u.valToPos(tRef.current / 1000, "x", true);
      ctx.save();
      ctx.fillStyle = "rgba(14,17,19,0.86)";
      ctx.fillRect(x, bbox.top, bbox.left + bbox.width - x, bbox.height);
      ctx.strokeStyle = "rgba(230,232,234,0.7)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, bbox.top);
      ctx.lineTo(x, bbox.top + bbox.height);
      ctx.stroke();
      ctx.restore();
    };

    const opts: uPlot.Options = {
      width,
      height,
      padding: [12, 10, 0, 0],
      legend: { show: false },
      cursor: {
        drag: { x: true, y: false, setScale: false },
        points: { show: false },
        focus: { prox: 24 },
      },
      scales: {
        x: { time: false, range: [0, Math.max(10, recording.duration / 1000)] },
        y: { range: [0, 14] },
      },
      axes: [
        {
          stroke: COLORS.muted,
          grid: { stroke: COLORS.border, width: 1 },
          ticks: { stroke: COLORS.border, width: 1 },
          font: "10px 'JetBrains Mono', monospace",
          size: 28,
          values: (_u, vals) => vals.map((value) => `${Math.round(value)}s`),
        },
        {
          stroke: COLORS.muted,
          grid: { stroke: COLORS.border, width: 1 },
          ticks: { stroke: COLORS.border, width: 1 },
          font: "10px 'JetBrains Mono', monospace",
          size: 38,
          splits: () => [0, 4, 8, 12, 14],
          values: (_u, vals) => vals.map((value) => (value === 14 ? "" : value.toFixed(0))),
        },
      ],
      series: [
        {},
        { label: "Commanded", stroke: COLORS.advisory, width: 1.4, dash: [5, 4], points: { show: false } },
        { label: "Applied", stroke: COLORS.info, width: 1.5, points: { show: false } },
        { label: "Tractor", stroke: COLORS.active, width: 2, points: { show: false } },
        { label: "low", show: false },
        { label: "high", show: false },
      ],
      hooks: {
        draw: [drawBand, drawMax, drawMarkers, drawFuture],
        setCursor: [
          (u) => {
            const index = u.cursor.idx;
            setHover(index === null || index === undefined ? null : index);
          },
        ],
        setSelect: [
          (u) => {
            if (u.select.width > 0) return;
            const index = u.cursor.idx;
            if (index !== null && index !== undefined) {
              const time = (u.data[0] as number[])[index] ?? 0;
              onSeek(time * 1000);
            }
          },
        ],
      },
    };

    const instance = new uPlot(opts, data, host.current);
    chart.current = instance;
    const resize = new ResizeObserver(() => {
      if (!host.current) return;
      instance.setSize({ width: host.current.clientWidth, height: host.current.clientHeight });
    });
    resize.observe(host.current);
    return () => {
      resize.disconnect();
      instance.destroy();
      chart.current = null;
    };
  }, [data, onSeek, recording.duration]);

  const hoverStatus =
    hover !== null && recording.messages.filter((message) => message.type === "status")[hover]
      ? (recording.messages.filter((message) => message.type === "status")[hover].data as Status)
      : null;
  const hoverTime = hover !== null ? (data[0] as number[])[hover] : null;

  return (
    <div className="chart-host" ref={host}>
      {hoverStatus && hoverTime !== null && (
        <div className="chart-tooltip" role="status">
          <span className="mono">{hoverTime.toFixed(2)}s</span>
          <span><i style={{ background: COLORS.advisory }} />cmd {hoverStatus.cmd_kmh.toFixed(1)}</span>
          <span><i style={{ background: COLORS.info }} />set {(hoverStatus.setpoint_kmh ?? 0).toFixed(1)}</span>
          <span><i style={{ background: COLORS.active }} />tractor {hoverStatus.tractor_kmh.toFixed(1)}</span>
        </div>
      )}
      <span id={idRef.current} className="sr-only">
        Speed chart: commanded, applied setpoint and tractor speed over time.
      </span>
    </div>
  );
}
