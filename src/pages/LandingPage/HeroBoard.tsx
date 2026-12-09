import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Link } from "react-router-dom";
import { Hand, RotateCcw } from "lucide-react";

import { BookCover } from "./BookCover";
import { cancelBookSlamParticles, destroyBookSlam, slamCard } from "@/utils/bookSlam";
import {
  HERO_POOL,
  HERO_START,
  HERO_TEMPLATE_ID,
  LANDING_BOOKS,
  TIER_KEYS,
  TIER_LABELS,
  type TierKey,
  type TierLayout,
} from "./landingContent";

const FALL_STEP_MS = 75;
const FALL_MS = 950;
const DRAG_THRESHOLD_PX = 5;

interface DragState {
  id: string;
  sx: number;
  sy: number;
  ox: number;
  oy: number;
  moved: boolean;
}

/** Переместить книгу в слой `tier` на позицию `index` (индекс среди остальных книг слоя) */
function moveInLayout(prev: TierLayout, id: string, tier: TierKey, index: number): TierLayout {
  const fromTier = TIER_KEYS.find((k) => prev[k].includes(id));
  const target = prev[tier].filter((x) => x !== id);
  const clamped = Math.max(0, Math.min(index, target.length));

  if (fromTier === tier && prev[tier].indexOf(id) === clamped) return prev; // ничего не поменялось

  target.splice(clamped, 0, id);
  const next: TierLayout = { ...prev, [tier]: target };
  if (fromTier && fromTier !== tier) next[fromTier] = prev[fromTier].filter((x) => x !== id);
  return next;
}

function shuffledLayout(): TierLayout {
  const ids = [...HERO_POOL];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const layout: TierLayout = { S: [], A: [], B: [], C: [], D: [] };
  ids.forEach((id, n) => {
    const key = n < TIER_KEYS.length ? TIER_KEYS[n] : TIER_KEYS[Math.floor(Math.random() * TIER_KEYS.length)];
    layout[key].push(id);
  });
  return layout;
}

function chipLabel(id: string, tier: TierKey): string {
  return `${LANDING_BOOKS[id].title}, ряд ${tier}. Стрелки вверх и вниз — сменить ряд`;
}

/**
 * Живой мини-тир-лист на первом экране: книги «оседают» в слои,
 * их можно перетаскивать мышью/пальцем (pointer events) и стрелками с клавиатуры.
 */
export function HeroBoard() {
  const [layout, setLayout] = useState<TierLayout>(HERO_START);
  const [round, setRound] = useState(0);
  const [falling, setFalling] = useState(true);
  const [touched, setTouched] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [ghostStart, setGhostStart] = useState({ x: 0, y: 0 });
  const [overTier, setOverTier] = useState<TierKey | null>(null);
  const [landedId, setLandedId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  const dragRef = useRef<DragState | null>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  // Анимация падения отыгрывает один раз за «раунд», потом класс снимаем,
  // чтобы перенесённая книга не падала заново
  useEffect(() => {
    if (!falling) return;
    const t = window.setTimeout(() => setFalling(false), HERO_POOL.length * FALL_STEP_MS + FALL_MS + 50);
    return () => window.clearTimeout(t);
  }, [falling, round]);

  // landedId живёт дольше slam-эффекта (пыль + трещины на полке ~1.6 с),
  // cleanup эффекта ниже отменит анимацию только после её завершения
  useEffect(() => {
    if (!landedId) return;
    const t = window.setTimeout(() => setLandedId(null), 1700);
    return () => window.clearTimeout(t);
  }, [landedId]);

  // «Тяжёлое приземление» брошенной книги: падение, пыль, трещины, соседи.
  // Canvas пыли — синглтон на body, убираем при уходе с лендинга.
  useEffect(() => {
    if (!landedId) return;
    const board = boardRef.current;
    if (!board) return;
    const el = Array.from(
      board.querySelectorAll<HTMLElement>("[data-book]"),
    ).find((c) => c.dataset.book === landedId);
    if (!el) return;

    const surface = el.closest<HTMLElement>(".lp-tier");
    const booksBox = el.closest<HTMLElement>(".lp-tier__books");
    const neighbours = booksBox
      ? Array.from(booksBox.querySelectorAll<HTMLElement>("[data-book]")).filter(
          (c) => c !== el,
        )
      : [];

    return slamCard(el, { surface, shake: surface, neighbours });
  }, [landedId]);

  useEffect(() => () => destroyBookSlam(), []);

  // Возвращаем фокус книге после перемещения с клавиатуры
  useEffect(() => {
    if (!focusId) return;
    boardRef.current?.querySelector<HTMLElement>(`[data-book="${focusId}"]`)?.focus();
    setFocusId(null);
  }, [focusId, layout]);

  // Drag & drop: слушаем окно, чтобы не терять курсор за пределами доски
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;

      if (!d.moved) {
        if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < DRAG_THRESHOLD_PX) return;
        d.moved = true;
        // Пыль предыдущего броска не должна конкурировать с новым драгом за кадр
        cancelBookSlamParticles();
        setFalling(false);
        setGhostStart({ x: e.clientX - d.ox, y: e.clientY - d.oy });
        setDragId(d.id);
        document.body.style.cursor = "grabbing";
      }

      if (ghostRef.current) {
        ghostRef.current.style.transform = `translate(${e.clientX - d.ox}px, ${e.clientY - d.oy}px) rotate(-5deg) scale(1.06)`;
      }

      const el = document.elementFromPoint(e.clientX, e.clientY);
      const row = el instanceof Element ? el.closest<HTMLElement>("[data-tier]") : null;
      if (!row || !boardRef.current?.contains(row)) {
        setOverTier(null);
        return;
      }
      const tier = row.dataset.tier as TierKey;
      setOverTier(tier);

      const chips = Array.from(row.querySelectorAll<HTMLElement>("[data-book]")).filter((c) => c.dataset.book !== d.id);
      let index = chips.length;
      for (let i = 0; i < chips.length; i++) {
        const r = chips[i].getBoundingClientRect();
        if (e.clientY < r.top || (e.clientY <= r.bottom && e.clientX < r.left + r.width / 2)) {
          index = i;
          break;
        }
      }
      setLayout((prev) => moveInLayout(prev, d.id, tier, index));
    };

    const onUp = () => {
      const d = dragRef.current;
      dragRef.current = null;
      if (!d?.moved) return;
      document.body.style.cursor = "";
      setDragId(null);
      setOverTier(null);
      setLandedId(d.id);
      setTouched(true);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.body.style.cursor = "";
    };
  }, []);

  const onChipPointerDown = (e: ReactPointerEvent<HTMLElement>, id: string) => {
    if (e.button > 0) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    dragRef.current = { id, sx: e.clientX, sy: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, moved: false };
  };

  const onChipKeyDown = (e: ReactKeyboardEvent<HTMLElement>, id: string, tier: TierKey) => {
    const ti = TIER_KEYS.indexOf(tier);
    const idx = layout[tier].indexOf(id);
    let next: TierLayout | null = null;

    if (e.key === "ArrowUp" && ti > 0) {
      const to = TIER_KEYS[ti - 1];
      next = moveInLayout(layout, id, to, layout[to].length);
    } else if (e.key === "ArrowDown" && ti < TIER_KEYS.length - 1) {
      const to = TIER_KEYS[ti + 1];
      next = moveInLayout(layout, id, to, layout[to].length);
    } else if (e.key === "ArrowLeft" && idx > 0) {
      next = moveInLayout(layout, id, tier, idx - 1);
    } else if (e.key === "ArrowRight" && idx < layout[tier].length - 1) {
      next = moveInLayout(layout, id, tier, idx + 1);
    }

    if (!next) return;
    e.preventDefault();
    setLayout(next);
    setFocusId(id);
    setTouched(true);
    // Смена ряда с клавиатуры — тоже «приземление»; ←/→ (порядок внутри ряда) без эффекта
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      setLandedId(id);
    }
  };

  const shuffle = () => {
    setLayout(shuffledLayout());
    setRound((r) => r + 1);
    setFalling(true);
    setTouched(true);
  };

  const sTitles = layout.S.map((id) => LANDING_BOOKS[id].title);
  const verdict = sTitles.length
    ? `${sTitles.slice(0, 2).join(", ")}${sTitles.length > 2 ? ` и ещё ${sTitles.length - 2}` : ""}`
    : null;

  let order = 0;

  return (
    <>
      <div className={`lp-board${touched ? " is-touched" : ""}`} ref={boardRef}>
        <div className="lp-board__head">
          <div>
            <div className="lp-board__title">Классика и не только</div>
            <div className="lp-board__sub lp-mono">черновик · ряды S — D</div>
          </div>
          <button type="button" className="lp-board__shuffle" onClick={shuffle} data-analytics="ui.landing.hero_board_shuffle">
            <RotateCcw size={14} aria-hidden="true" />
            Перемешать
          </button>
        </div>

        <div className="lp-tiers" key={round}>
          {TIER_KEYS.map((tier) => (
            <div key={tier} className={`lp-tier${overTier === tier ? " is-over" : ""}`} data-tier={tier}>
              <div className="lp-tier__label">
                <b>{tier}</b>
                <small>{TIER_LABELS[tier]}</small>
              </div>
              <div className="lp-tier__books" data-empty="сюда — то, что не зашло">
                {layout[tier].map((id) => {
                  const i = order++;
                  const book = LANDING_BOOKS[id];
                  const style = {
                    "--lp-d": `${i * FALL_STEP_MS}ms`,
                    "--lp-r": `${((i * 37) % 24) - 12}deg`,
                  } as CSSProperties;
                  const cls = [
                    "lp-chip",
                    falling ? "lp-chip--fall" : "",
                    dragId === id ? "lp-chip--placeholder" : "",
                  ]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <span
                      key={id}
                      className={cls}
                      style={style}
                      data-book={id}
                      role="button"
                      tabIndex={0}
                      aria-label={chipLabel(id, tier)}
                      onPointerDown={(e) => onChipPointerDown(e, id)}
                      onKeyDown={(e) => onChipKeyDown(e, id, tier)}
                    >
                      <BookCover title={book.title} author={book.author} src={book.cover} hue={book.hue} width={68} eager />
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="lp-board__foot">
          <span className="lp-board__hint">
            <Hand size={18} aria-hidden="true" />
            Не согласны? Перетащите книгу в&nbsp;другой ряд
          </span>
          <span className="lp-board__verdict" aria-live="polite">
            {touched && (verdict ? <>Ваш S-класс: <b>{verdict}</b></> : "S-класс пуст. Строго!")}
          </span>
          <Link
            to={`/tier-lists/new?template=${HERO_TEMPLATE_ID}`}
            className="lp-board__cta lp-btn lp-btn--primary lp-btn--sm"
            data-analytics="cta.landing.hero_board_save"
            tabIndex={touched ? 0 : -1}
            aria-hidden={!touched}
          >
            Сохранить и добавить свои книги →
          </Link>
        </div>
      </div>

      {/* «Призрак» под курсором. Вне .lp-board: у доски transform, и position: fixed внутри неё бы съехал */}
      {dragId && (
        <div
          ref={ghostRef}
          className="lp-ghost"
          aria-hidden="true"
          style={{ transform: `translate(${ghostStart.x}px, ${ghostStart.y}px) rotate(-5deg) scale(1.06)` }}
        >
          <BookCover
            title={LANDING_BOOKS[dragId].title}
            author={LANDING_BOOKS[dragId].author}
            src={LANDING_BOOKS[dragId].cover}
            hue={LANDING_BOOKS[dragId].hue}
            width={72}
            eager
          />
        </div>
      )}
    </>
  );
}
