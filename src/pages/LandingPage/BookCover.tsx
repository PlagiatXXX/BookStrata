import { useState, type CSSProperties } from "react";
import { landingCoverSrc } from "./landingContent";

interface BookCoverProps {
  title: string;
  author?: string;
  src?: string | null;
  /** Оттенок типографской обложки (0–360) */
  hue?: number;
  /** Ширина в px, высота = 1.5 × ширина */
  width?: number;
  eager?: boolean;
  className?: string;
}

/**
 * Обложка с типографским фолбэком: под картинкой всегда лежит «обложка» с названием.
 * Если файл не загрузился — картинка убирается, и пользователь видит не placeholder.svg,
 * а аккуратную обложку в тон.
 */
export function BookCover({ title, author, src, hue = 20, width = 52, eager = false, className = "" }: BookCoverProps) {
  const [failed, setFailed] = useState(false);
  const style = { "--lp-w": `${width}px`, "--lp-h": hue } as CSSProperties;

  return (
    <span className={`lp-cover ${className}`} style={style}>
      {src && !failed && (
        <img
          src={landingCoverSrc(src)}
          alt={title}
          width={width}
          height={Math.round(width * 1.5)}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
        />
      )}
      <span className="lp-cover__fb" aria-hidden="true">
        {title}
        {author ? <small>{author}</small> : null}
      </span>
    </span>
  );
}
