import type { ReactNode } from "react";

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="section">
      <header className="section-h">
        <h3>{title}</h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

export type Prov = "mapped" | "derived" | "illustrative" | "photoreal" | "user";
const PROV_LABEL: Record<Prov, string> = {
  mapped: "OSM mapped",
  derived: "Derived",
  illustrative: "Illustrative",
  photoreal: "Photoreal",
  user: "Your data",
};
export function Badge({ p }: { p: Prov }) {
  return <span className={`badge badge-${p}`}>{PROV_LABEL[p]}</span>;
}

export function Toggle({
  label, checked, onChange, disabled, badge, hint,
}: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; badge?: Prov; hint?: string }) {
  return (
    <label className={`toggle ${disabled ? "is-disabled" : ""}`} title={hint}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden />
      <span className="toggle-label">{label}</span>
      {badge && <Badge p={badge} />}
    </label>
  );
}

export function Segmented<T extends string>({
  value, options, onChange,
}: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={value === o.id} className={value === o.id ? "on" : ""} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <span className="swatch">
      <i style={{ background: color }} />
      {label}
    </span>
  );
}

export function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="kv">
      <span>{k}</span>
      <b>{v}</b>
    </div>
  );
}
