import type { ReactNode } from "react";
import { STATUS_LABEL, STATUS_TONE } from "../lib/format";
import type { GameStatus } from "../lib/api";

export function Badge({ tone = "muted", children }: { tone?: "ok" | "warn" | "danger" | "info" | "muted"; children: ReactNode }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export const StatusBadge = ({ status }: { status: GameStatus }) => (
  <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
);

export function Notice({ tone = "info", children }: { tone?: "ok" | "warn" | "danger" | "info"; children: ReactNode }) {
  return <div className={`notice notice--${tone}`} role={tone === "danger" ? "alert" : "status"}>{children}</div>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      {children}
      {hint && <span className="field__hint">{hint}</span>}
    </label>
  );
}

/** รูปปกเกม — ถ้าไม่มีรูปจะแสดงชื่อเกมแทน */
export function Cover({ url, title, className = "" }: { url: string | null; title: string; className?: string }) {
  return url ? (
    <img className={`cover ${className}`} src={url} alt={`ปกเกม ${title}`} loading="lazy" />
  ) : (
    <div className={`cover cover--empty ${className}`}>{title}</div>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <div className="empty">{children}</div>;
