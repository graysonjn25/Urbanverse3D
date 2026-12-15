import { Toggle } from "./ui";

export interface SunState {
  shadows: boolean;
  date: string; // yyyy-mm-dd
  hour: number; // EAT
}

export function SunControl({ value, onChange }: { value: SunState; onChange: (s: SunState) => void }) {
  const hh = Math.floor(value.hour);
  const mm = Math.round((value.hour - hh) * 60);
  return (
    <div className="sun">
      <Toggle label="Cast shadows" checked={value.shadows} onChange={(shadows) => onChange({ ...value, shadows })} />
      <div className="sun-row">
        <input type="date" value={value.date} onChange={(e) => onChange({ ...value, date: e.target.value })} aria-label="Date" />
        <span className="time">{String(hh).padStart(2, "0")}:{String(mm).padStart(2, "0")} EAT</span>
      </div>
      <input
        type="range" min={6} max={19} step={0.25} value={value.hour}
        onChange={(e) => onChange({ ...value, hour: +e.target.value })}
        aria-label="Time of day"
      />
      <div className="sun-ticks"><span>06:00</span><span>12:30 · near zenith</span><span>19:00</span></div>
    </div>
  );
}
