import { useContext, type ReactNode } from "react";
import { LockContext } from "../editorial/fields";
import { LockKeyhole, LockKeyholeOpen } from "lucide-react";

export const primary = "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[var(--collection-primary)] px-4 text-sm font-semibold text-[var(--collection-on-primary)] hover:brightness-105 active:brightness-95 disabled:cursor-default disabled:opacity-60";
export const secondary = "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[var(--ink-1)]/35 px-4 text-sm font-medium text-[var(--ink-0)] hover:bg-[var(--ink-1)]/10 active:bg-[var(--ink-1)]/15 disabled:cursor-default disabled:opacity-60";
export const control = "block min-h-11 w-full min-w-0 rounded-lg border border-[var(--ink-1)]/40 bg-[var(--bg-1)] px-3 py-2 text-base leading-relaxed text-[var(--ink-0)] placeholder:text-[var(--ink-1)]/70 hover:border-[var(--ink-1)]/70 focus:border-[var(--collection-primary)]";
export const pair = "grid min-w-0 gap-x-5 gap-y-4 sm:grid-cols-2";
export const group = "space-y-4 border-t border-[var(--ink-1)]/20 pt-5";

interface FieldProps {
  label: string;
  path?: string;
  value?: string | number | null;
  onChange: (value: string) => void;
  rows?: number;
  hint?: string;
  type?: "number" | "url";
  min?: number;
  max?: number;
}

export function Field({ label, value, onChange, path, rows, hint, type, min, max }: FieldProps) {
  const protection = useContext(LockContext);
  const locked = !!path && protection?.locks.includes(path);
  const props = {
    "aria-label": label, className: control, value: value ?? "", maxLength: type === "url" ? 4096 : 32768,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
  };
  return (
    <div className="relative min-w-0">
      <label className="block">
        <span className="mb-1.5 block pr-8 text-sm font-medium">{label}</span>
        {rows ? <textarea {...props} rows={rows} /> : <input {...props} type={type ?? "text"} min={min} max={max} />}
      </label>
      {hint && <p className="mt-1 text-sm text-[var(--ink-1)]">{hint}</p>}
      {path && protection && (
        <button type="button" aria-label={`${locked ? "Снять защиту" : "Закрепить значение"}: ${label}`}
          title={locked ? "Снять защиту" : "Закрепить значение при импорте"} aria-pressed={locked}
          className="absolute -top-2 -right-1 grid size-8 cursor-pointer place-items-center rounded-lg text-[var(--ink-1)] hover:bg-[var(--ink-1)]/10 aria-pressed:text-[var(--collection-primary)]"
          onClick={() => protection.toggle(path)}>
          {locked ? <LockKeyhole size={15} /> : <LockKeyholeOpen size={15} />}
        </button>
      )}
    </div>
  );
}

export function More({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="border-t border-[var(--ink-1)]/20">
      <summary className="cursor-pointer py-4 font-medium hover:text-[var(--collection-primary)]">{title}</summary>
      <div className="space-y-4 pb-3">{children}</div>
    </details>
  );
}

