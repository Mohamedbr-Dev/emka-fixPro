"use client";

import { useState } from "react";
import styles from "../styles/charts.module.css";

// Every chart here has a single series named by its title: no legend needed.
interface Point {
  label: string;
  value: number | null;
}

interface ChartProps {
  points: Point[];
  format: (value: number) => string;
  label: string;
}

// A round upper bound, so that gridlines fall on readable numbers.
function niceMax(max: number) {
  if (max <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 10].map((k) => k * step).find((v) => v >= max) ?? 10 * step;
}

function DataTable({ points, format, label }: ChartProps) {
  return (
    <div className="sr-only"><table>
      <caption>{label}</caption>
      <tbody>
        {points.map((p) => <tr key={p.label}><th scope="row">{p.label}</th><td>{p.value === null ? "—" : format(p.value)}</td></tr>)}
      </tbody>
    </table></div>
  );
}

export function ColumnChart(props: ChartProps) {
  const { points, format } = props;
  const max = niceMax(Math.max(0, ...points.map((p) => p.value ?? 0)));
  return (
    <figure className={styles.figure} dir="ltr">
      <DataTable {...props} />
      <div className={styles.plot} aria-hidden>
        {[max, max / 2, 0].map((v) => (
          <span key={v} className={styles.gridline} style={{ bottom: `${(v / max) * 100}%` }}><i>{format(v)}</i></span>
        ))}
        <div className={styles.columns}>
          {points.map((p) => (
            <div key={p.label} className={styles.slot} tabIndex={-1}>
              <span className={styles.tooltip}><b>{p.value === null ? "—" : format(p.value)}</b> {p.label}</span>
              <span className={styles.column} style={{ height: `${((p.value ?? 0) / max) * 100}%` }} />
            </div>
          ))}
        </div>
      </div>
      <div className={styles.labels} aria-hidden>{points.map((p) => <span key={p.label}>{p.label}</span>)}</div>
    </figure>
  );
}

export function LineChart({ min, max, ...props }: ChartProps & { min: number; max: number }) {
  const { points, format } = props;
  const [hovered, setHovered] = useState<number | null>(null);
  const x = (i: number) => ((i + 0.5) / points.length) * 100;
  const y = (v: number) => 100 - ((v - min) / (max - min)) * 100;
  const known = points.map((p, i) => ({ ...p, i })).filter((p): p is { label: string; value: number; i: number } => p.value !== null);
  const last = known[known.length - 1];

  return (
    <figure className={styles.figure} dir="ltr">
      <DataTable {...props} />
      <div className={styles.plot} aria-hidden>
        {[max, (max + min) / 2, min].map((v) => (
          <span key={v} className={styles.gridline} style={{ bottom: `${100 - y(v)}%` }}><i>{format(v)}</i></span>
        ))}
        <div className={styles.lineArea}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline points={known.map((p) => `${x(p.i)},${y(p.value)}`).join(" ")} vectorEffect="non-scaling-stroke" />
          </svg>
          {known.map((p) => (
            <span
              key={p.label}
              className={styles.hit}
              style={{ left: `${x(p.i)}%`, width: `${100 / points.length}%` }}
              onMouseEnter={() => setHovered(p.i)}
              onMouseLeave={() => setHovered(null)}
            >
              <span className={styles.dot} style={{ top: `${y(p.value)}%` }} />
              {(hovered === p.i || (hovered === null && p === last)) && (
                <span className={styles.pointLabel} style={{ top: `${y(p.value)}%` }}><b>{format(p.value)}</b></span>
              )}
            </span>
          ))}
        </div>
      </div>
      <div className={styles.labels} aria-hidden>{points.map((p) => <span key={p.label}>{p.label}</span>)}</div>
    </figure>
  );
}

export function BarList({ points, format, label }: ChartProps) {
  const max = Math.max(1, ...points.map((p) => p.value ?? 0));
  return (
    <ul className={styles.bars} aria-label={label}>
      {points.map((p) => (
        <li key={p.label}>
          <span>{p.label}</span>
          <span className={styles.track}><span className={styles.bar} style={{ width: `${((p.value ?? 0) / max) * 100}%` }} /></span>
          <b>{format(p.value ?? 0)}</b>
        </li>
      ))}
    </ul>
  );
}
