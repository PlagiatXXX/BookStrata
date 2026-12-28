import { Highlighter } from "@/components/ui/highlighter";
import type { ReadingPreference } from "@/lib/bookApi";

const marker = {
  likes: "rgba(16, 185, 100, 0.38)",
  friction: "rgba(239, 68, 68, 0.42)",
};

interface AudienceTextProps {
  value: string | ReadingPreference[];
  kind: keyof typeof marker;
  className: string;
}

export function AudienceText({ value, kind, className }: AudienceTextProps) {
  if (typeof value === "string") return <p className={className}>{value}</p>;

  return (
    <ul className={`${className} divide-y divide-(--bp-on-surface)/15 wrap-anywhere`}>
      {value.map(({ preference, reason }, index) => (
        <li key={index} className="space-y-1 py-3 first:pt-0 last:pb-0">
          {/* Для отдельного мазка на каждой строке rough-notation нужен inline, а не прямоугольник inline-block. */}
          <div className="relative [&>span]:inline motion-reduce:[&_path]:animate-none! motion-reduce:[&_path]:[stroke-dashoffset:0]!">
            <Highlighter key={preference} action="highlight" color={marker[kind]} iterations={1} multiline isView>
              <strong className="font-semibold text-(--bp-on-surface)">{preference}</strong>
            </Highlighter>
          </div>
          <p className="text-(--bp-on-surface-variant)">{reason}</p>
        </li>
      ))}
    </ul>
  );
}
