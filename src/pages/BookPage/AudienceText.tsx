import type { ReadingPreference } from "@/lib/bookApi";

interface AudienceTextProps {
  value: string | ReadingPreference[];
  className: string;
}

export function AudienceText({ value, className }: AudienceTextProps) {
  if (typeof value === "string") return <p className={className}>{value}</p>;

  return (
    <ul className={`${className} divide-y divide-(--bp-on-surface)/15 wrap-anywhere`}>
      {value.map(({ preference, reason }, index) => (
        <li key={index} className="space-y-1 py-3 first:pt-0 last:pb-0">
          <strong className="block font-semibold text-(--bp-on-surface)">{preference}</strong>
          <p className="text-(--bp-on-surface-variant)">{reason}</p>
        </li>
      ))}
    </ul>
  );
}
