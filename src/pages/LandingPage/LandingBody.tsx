import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { X } from "lucide-react";

import type { TierListShort } from "@/lib/tierListApi";
import type { PublicReadingTicketData } from "@/lib/readingDnaApi";
import type { CollectionItem } from "@/types/collection";
import { TEMPLATES, type TemplateItem } from "@/data/templates";
import { proxyImageUrl } from "@/utils/imageProxy";
import { pluralize } from "@/lib/plural";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";

import { BookCover } from "./BookCover";
import { JellySlider } from "@/components/JellySlider/JellySlider";
import type { LandingTheme } from "./useLandingTheme";
import { Reveal } from "./Reveal";
import { StrataBands } from "./StrataBands";
import {
  DNA_FACTS,
  DNA_IMAGE,
  FAQ_ITEMS,
  ROAST_LEVELS,
  STEPS,
  hueFromString,
  isPresentableTitle,
  type TierKey,
} from "./landingContent";
// Скриншоты и видео — те же данные, что в старом лендинге
import { screenshots, type ScreenshotItem } from "./landingData";

const LANDING_TEMPLATE_IDS = [101, 102, 103];
const LANDING_TEMPLATES = TEMPLATES.filter((t) => LANDING_TEMPLATE_IDS.includes(t.id));

const tierVar = (k: TierKey) => `var(--lp-tier-${k.toLowerCase()})`;

/** Внешние URL — через прокси (как в старом MiniTierCard), локальные /images — как есть */
function resolveImage(url: string | null | undefined, width: number): string | null {
  if (!url) return null;
  return /^https?:\/\//.test(url) ? proxyImageUrl(url, width) : url;
}

/* =========================================================
   Раздел 02 · Три входа
   ========================================================= */
function DoorsSection({ theme }: { theme: LandingTheme }) {
  const [snob, setSnob] = useState(2);
  const roast = ROAST_LEVELS[snob - 1];

  return (
    <section className="lp-section" id="features" data-layer="Три входа">
      {/* id="features" и id="pricing" (в блоке «Автор») — якоря ссылок «Возможности» и «Всё бесплатно» из Footer variant="landing" */}
      <div className="lp-container">
        <Reveal className="lp-section__head">
          <div>
            <p className="lp-eyebrow">С чего начать</p>
            <h2>Три способа понять свой книжный вкус</h2>
          </div>
          <div className="lp-layer-tag" aria-hidden="true"><b>02</b>ряд</div>
        </Reveal>

        <div className="lp-doors">
          <Reveal className="lp-door">
            <div className="lp-door__art" aria-hidden="true">
              <div className="lp-art-tiers">
                {(["S", "A", "B", "C", "D"] as TierKey[]).map((k, i) => (
                  <div key={k}>
                    <i style={{ background: tierVar(k) }}>{k}</i>
                    <span style={{ maxWidth: `${100 - i * 20}%` }} />
                  </div>
                ))}
              </div>
            </div>
            <span className="lp-door__num">01 · тир-лист</span>
            <h3>Разложите прочитанное по&nbsp;рядам</h3>
            <p>Перетаскивайте книги от&nbsp;«шедевр» до&nbsp;«не моё», меняйте названия рядов и&nbsp;темы, скачивайте картинку для&nbsp;сторис.</p>
            <Link to="/tier-lists/new" className="lp-link-arrow" data-analytics="cta.landing.door_editor">Открыть редактор →</Link>
          </Reveal>

          <Reveal className="lp-door">
            <div className="lp-door__art" aria-hidden="true">
              <img
                className="lp-door__shot"
                src={DNA_IMAGE}
                srcSet={shotSrcSet(DNA_IMAGE)}
                sizes="auto, (max-width: 640px) calc(100vw - 88px), (max-width: 1024px) calc(50vw - 90px), 310px"
                alt=""
                loading="lazy"
                decoding="async"
              />
            </div>
            <span className="lp-door__num">02 · книжный ДНК</span>
            <h3>Узнайте, какой вы читатель</h3>
            <p>6 дилемм вкуса — и&nbsp;у&nbsp;вас архетип из&nbsp;16, место в&nbsp;одном из&nbsp;4 Орденов и&nbsp;винтажный билет с&nbsp;личным номером.</p>
            <Link to="/reading-dna" className="lp-link-arrow" data-analytics="cta.landing.door_dna">Пройти тест →</Link>
          </Reveal>

          <Reveal className="lp-door">
            <div className="lp-door__art">
              <div className="lp-roast-bubble" aria-live="polite">{roast.text}</div>
            </div>
            <div className="lp-snob">
              <div className="lp-snob__row">
                <span>Градус снобизма</span>
                <span className="lp-mono">{roast.label}</span>
              </div>
              {/* Шкала как в Книжном ДНК: перетягивается, 0–100 маппится в 3 градуса с доводкой к сегментам */}
              <JellySlider
                value={(snob - 1) * 50}
                onChange={(v) => setSnob(v <= 25 ? 1 : v >= 75 ? 3 : 2)}
                theme={theme === "paper" ? "craft" : "dark"}
                ariaLabel="Градус снобизма"
              />
            </div>
            <span className="lp-door__num">03 · ИИ-прожарка</span>
            <h3>Пусть ИИ прожарит ваш тир-лист</h3>
            <p>Ироничный разбор вашего вкуса с&nbsp;настраиваемой беспощадностью. Готовая карточка — сразу в&nbsp;Telegram.</p>
            <Link to="/templates?section=public" className="lp-link-arrow" data-analytics="cta.landing.door_roast">Выбрать тир-лист →</Link>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* =========================================================
   Раздел 03 · Живая стена — только реальные данные:
   публичные тир-листы пользователей (getPublicTierLists) + реальные стартовые шаблоны
   ========================================================= */
type WallItem =
  | { kind: "tier"; key: string; item: TierListShort }
  | { kind: "ticket"; key: string; ticket: PublicReadingTicketData }
  | { kind: "template"; key: string; template: TemplateItem };

function buildWallRows(
  tierLists: TierListShort[] | undefined,
  tickets: PublicReadingTicketData[] | undefined
): [WallItem[], WallItem[]] {
  const lists: WallItem[] = (tierLists ?? [])
    .filter((t) => isPresentableTitle(t.title))
    .map((item) => ({ kind: "tier", key: `t-${item.id}`, item }));
  const ticketItems: WallItem[] = (tickets ?? []).map((ticket) => ({
    kind: "ticket",
    key: `dna-${ticket.ticketNumber}`,
    ticket,
  }));
  const templates: WallItem[] = LANDING_TEMPLATES.map((template) => ({ kind: "template", key: `tpl-${template.id}`, template }));

  // Билеты и шаблоны чередуем между собой, затем вставляем в ленту после каждых двух тир-листов
  const extras: WallItem[] = [];
  let ti = 0;
  let pi = 0;
  while (ti < ticketItems.length || pi < templates.length) {
    if (ti < ticketItems.length) extras.push(ticketItems[ti++]);
    if (pi < templates.length) extras.push(templates[pi++]);
  }

  const mixed: WallItem[] = [];
  let e = 0;
  lists.forEach((entry, i) => {
    mixed.push(entry);
    if (i % 2 === 1 && e < extras.length) mixed.push(extras[e++]);
  });
  while (e < extras.length) mixed.push(extras[e++]);

  const half = Math.ceil(mixed.length / 2);
  return [mixed.slice(0, half), mixed.slice(half)];
}

function MiniTiersArt() {
  return (
    <div className="lp-wmini" aria-hidden="true">
      {(["S", "A", "B"] as TierKey[]).map((k, i) => (
        <div key={k} className="lp-wmini__row">
          <i style={{ background: tierVar(k) }}>{k}</i>
          <span style={{ maxWidth: `${92 - i * 25}%` }} />
        </div>
      ))}
    </div>
  );
}

function WallShot({ src }: { src: string | null }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <MiniTiersArt />;
  return <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}

function WallCard({ entry, hidden }: { entry: WallItem; hidden: boolean }) {
  const a11y = hidden ? { "aria-hidden": true as const, tabIndex: -1 } : {};

  if (entry.kind === "tier") {
    const { item } = entry;
    const author = item.user?.username || item.authorName || "читатель";
    return (
      <Link to={`/tier-lists/${item.slug || item.id}`} className="lp-wcard" data-analytics="cta.landing.wall_tierlist" {...a11y}>
        <div className="lp-wcard__shot">
          <WallShot src={resolveImage(item.coverImageUrl, 400)} />
        </div>
        <div className="lp-wcard__title">{item.title}</div>
        <div className="lp-wcard__meta">
          <span>@{author}</span>
          <span>
            {item.booksCount ? `${item.booksCount} ${pluralize(item.booksCount, ["книга", "книги", "книг"])}` : null}
            {item.booksCount && item.likesCount ? " · " : null}
            {item.likesCount ? <span className="lp-wcard__likes">♥ {item.likesCount}</span> : null}
          </span>
        </div>
      </Link>
    );
  }

  if (entry.kind === "ticket") {
    const { ticket } = entry;
    const axisValues = [
      ticket.axes.storyFocus,
      ticket.axes.emotionalWeight,
      ticket.axes.pace,
      ticket.axes.darkness,
      ticket.axes.scope,
      ticket.axes.complexity,
    ];
    return (
      <Link
        to={`/reading-dna?ticket=${ticket.ticketNumber}`}
        className="lp-wcard lp-wcard--ticket"
        data-analytics="cta.landing.wall_ticket"
        {...a11y}
      >
        <span className="lp-mono lp-wcard__kind">читательский билет</span>
        <div className="lp-wcard__arch">{ticket.archetypeName}</div>
        {ticket.motto && <div className="lp-wcard__quote">«{ticket.motto}»</div>}
        <div className="lp-wcard__axes" aria-hidden="true">
          {axisValues.map((v, i) => (
            <i key={i} style={{ height: `${v}%` }} />
          ))}
        </div>
        <div className="lp-wcard__meta">
          <span>{ticket.customName?.trim() ? ticket.customName : "читатель"}</span>
          <span className="lp-mono">{ticket.ticketNumber}</span>
        </div>
      </Link>
    );
  }

  const { template } = entry;
  const books = (template.templateData.defaultBooks ?? []).slice(0, 5);
  return (
    <Link
      to={`/tier-lists/new?template=${template.id}`}
      className="lp-wcard"
      data-analytics={`cta.landing.try_template_${template.id}`}
      {...a11y}
    >
      <span className="lp-mono lp-wcard__kind">шаблон · попробуйте</span>
      <div className="lp-wcard__title">{template.templateData.title}</div>
      <div className="lp-wcard__covers">
        {books.map((b, i) => (
          <BookCover key={i} title={b.title} author={b.author} src={b.coverImageUrl} hue={hueFromString(b.title)} width={44} />
        ))}
      </div>
      <div className="lp-wcard__meta">
        <span>@{template.author}</span>
        <span>Открыть в редакторе →</span>
      </div>
    </Link>
  );
}

function WallRow({ items, reverse }: { items: WallItem[]; reverse?: boolean }) {
  if (!items.length) return null;
  const duration = `${Math.max(40, items.length * 11)}s`;
  return (
    <div className={`lp-wall__row${reverse ? " lp-wall__row--rev" : ""}`}>
      <div className="lp-wall__track" style={{ animationDuration: duration }}>
        {items.map((entry) => (
          <WallCard key={entry.key} entry={entry} hidden={false} />
        ))}
        {/* Вторая копия — только для бесшовной прокрутки */}
        {items.map((entry) => (
          <WallCard key={`${entry.key}-dup`} entry={entry} hidden />
        ))}
      </div>
    </div>
  );
}

function WallSection({
  tierLists,
  dnaTickets,
}: {
  tierLists: TierListShort[] | undefined;
  dnaTickets: PublicReadingTicketData[] | undefined;
}) {
  const [rowA, rowB] = buildWallRows(tierLists, dnaTickets);
  return (
    <section className="lp-section lp-section--alt" id="lp-layer-wall" data-layer="Живая стена">
      <div className="lp-container">
        <Reveal className="lp-section__head">
          <div>
            <p className="lp-eyebrow">Сообщество</p>
            <h2>Что собирают читатели</h2>
            <p className="lp-lead">Тир-листы и читательские билеты читателей BookStrata. Наведите курсор, чтобы остановить ленту.</p>
          </div>
          <div className="lp-layer-tag" aria-hidden="true"><b>03</b>ряд</div>
        </Reveal>
      </div>
      <Reveal className="lp-wall">
        <WallRow items={rowA} />
        <WallRow items={rowB} reverse />
      </Reveal>
      <div className="lp-container lp-section__action">
        <Link to="/templates?section=public" className="lp-btn lp-btn--ghost" data-analytics="cta.landing.view_all_featured">
          Смотреть все тир-листы
        </Link>
      </div>
    </section>
  );
}

/* =========================================================
   Раздел 04 · Как это работает
   ========================================================= */
function StepsSection() {
  return (
    <section className="lp-section" id="lp-layer-steps" data-layer="Как это работает">
      <div className="lp-container">
        <Reveal className="lp-section__head">
          <div>
            <p className="lp-eyebrow">Как это работает</p>
            <h2>От стопки книг до&nbsp;картинки в&nbsp;сторис — три шага</h2>
          </div>
          <div className="lp-layer-tag" aria-hidden="true"><b>04</b>ряд</div>
        </Reveal>
        <Reveal className="lp-steps">
          {STEPS.map((s) => (
            <div key={s.n} className="lp-step">
              <span className="lp-step__bar" style={{ background: tierVar(s.tier) }} />
              <div className="lp-step__n" aria-hidden="true">{s.n}</div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

/* =========================================================
   Раздел 05 · Как это выглядит — скриншоты и мини-видео из старого лендинга
   (данные: screenshots из ./landingData)
   ========================================================= */

/** Постер — первый кадр видео, чтобы не тянуть mp4 до зоны видимости */
function posterFor(src: string): string {
  return src.replace(/\.mp4(\?.*)?$/, "-poster.webp");
}

/** Видео играет только в зоне видимости — не тормозит страницу */
function LazyVideo({ src, label }: { src: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video || typeof IntersectionObserver === "undefined") return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !reduce) {
            if (!video.hasAttribute("src")) video.src = src;
            video.play().catch(() => {
              /* автоплей заблокирован — ок */
            });
          } else {
            video.pause();
          }
        });
      },
      { threshold: 0.35 },
    );
    io.observe(video);
    return () => io.disconnect();
  }, [src]);

  return (
    <video
      ref={ref}
      key={src}
      poster={posterFor(src)}
      muted
      loop
      playsInline
      preload="none"
      aria-label={label}
    />
  );
}

function ShotLightbox({ shot, onClose }: { shot: ScreenshotItem; onClose: () => void }) {
  useBodyScrollLock(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="lp-lightbox" role="dialog" aria-modal="true" aria-label={shot.title} onClick={onClose}>
      <div className="lp-lightbox__inner" onClick={(e) => e.stopPropagation()}>
        {shot.videoSrc ? (
          <video src={shot.videoSrc} autoPlay muted loop playsInline controls />
        ) : (
          <img src={shot.src} alt={shot.title} />
        )}
        <button type="button" className="lp-lightbox__close" onClick={onClose} aria-label="Закрыть" autoFocus>
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

/** srcset как в старом лендинге: файлы -400/-640/-800 лежат рядом с оригиналом */
function shotSrcSet(src: string): string {
  return [
    `${src.replace(".webp", "-400.webp")} 400w`,
    `${src.replace(".webp", "-640.webp")} 640w`,
    `${src.replace(".webp", "-800.webp")} 800w`,
    `${src} ${src === DNA_IMAGE ? 1600 : 1200}w`,
  ].join(", ");
}

function ScreenshotsSection() {
  const navigate = useNavigate();
  const [active, setActive] = useState<number | null>(null);
  const close = useCallback(() => setActive(null), []);

  const open = (shot: ScreenshotItem, index: number) => {
    if (shot.navigateOnOpen && shot.to) return navigate(shot.to);
    if (shot.src || shot.videoSrc) return setActive(index);
    if (shot.to) navigate(shot.to);
  };

  return (
    <section className="lp-section lp-section--alt" id="screenshots" data-layer="Как это выглядит">
      <div className="lp-container">
        <Reveal className="lp-section__head">
          <div>
            <p className="lp-eyebrow">Как это выглядит</p>
            <h2>Все экраны BookStrata — вживую</h2>
            <p className="lp-lead">Скриншоты и короткие видео из приложения. Нажмите, чтобы перейти в раздел.</p>
          </div>
          <div className="lp-layer-tag" aria-hidden="true"><b>05</b>ряд</div>
        </Reveal>

        <div className="lp-shots">
          {screenshots.map((shot, i) => {
            const card = (
              <>
                <span className="lp-shot__frame">
                  <span className="lp-shot__bar" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="lp-shot__media">
                    {shot.videoSrc ? (
                      <>
                        <LazyVideo src={shot.videoSrc} label={shot.title} />
                        <span className="lp-shot__play" aria-hidden="true">▶ видео</span>
                      </>
                    ) : shot.src ? (
                      <img
                        src={shot.src}
                        srcSet={shotSrcSet(shot.src)}
                        sizes="(min-width: 1024px) 25vw, (min-width: 480px) 50vw, calc(100vw - 32px)"
                        alt={shot.title}
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <span className="lp-shot__placeholder">{shot.icon}</span>
                    )}
                  </span>
                </span>
                <span className="lp-shot__title">{shot.title}</span>
                <span className="lp-shot__desc">{shot.description}</span>
              </>
            );
            return (
              <Reveal key={shot.title} className="lp-grid-item">
                {shot.to && shot.navigateOnOpen ? (
                  <Link
                    to={shot.to}
                    className="lp-shot"
                    data-analytics={`ui.landing.screenshot_${i}`}
                  >
                    {card}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="lp-shot"
                    onClick={() => open(shot, i)}
                    data-analytics={`ui.landing.screenshot_${i}`}
                  >
                    {card}
                  </button>
                )}
              </Reveal>
            );
          })}
        </div>
      </div>

      {active != null && <ShotLightbox shot={screenshots[active]} onClose={close} />}
    </section>
  );
}

/* =========================================================
   Раздел 06 · Книжный ДНК — реальная картинка из старого лендинга
   ========================================================= */
function DnaSection() {
  return (
    <section className="lp-section" id="lp-layer-dna" data-layer="Книжный ДНК">
      <div className="lp-container lp-dna">
        <Reveal>
          <p className="lp-eyebrow">Спецпроект · новинка</p>
          <h2 className="lp-mt">Книжный ДНК: какой вы читатель на&nbsp;самом деле?</h2>
          <div className="lp-dna__facts">
            {DNA_FACTS.map((f) => (
              <div key={f.title} className="lp-fact">
                <b>{f.big}</b>
                <div>
                  <strong>{f.title}</strong>
                  <span>{f.text}</span>
                </div>
              </div>
            ))}
          </div>
          <Link to="/reading-dna" className="lp-btn lp-btn--primary" data-analytics="cta.landing.try_reading_dna">
            Получить свой билет →
          </Link>
        </Reveal>

        <Reveal>
          <Link to="/reading-dna" className="lp-dna-shot" data-analytics="cta.landing.dna_image">
            <img
              src={DNA_IMAGE}
              srcSet={shotSrcSet(DNA_IMAGE)}
              sizes="auto, (max-width: 552px) calc(100vw - 32px), 520px"
              width={1600}
              height={767}
              alt="Книжный ДНК: читательский архетип и билет"
              loading="lazy"
              decoding="async"
            />
          </Link>
          <p className="lp-dna-shot__cap">Так выглядит ваш Книжный ДНК — нажмите, чтобы пройти тест</p>
        </Reveal>
      </div>
    </section>
  );
}

/* =========================================================
   Раздел 07 · Подборки
   ========================================================= */
function CollectionCard({ collection }: { collection: CollectionItem }) {
  const sources = collection.bookCovers?.length
    ? collection.bookCovers
    : collection.coverImageUrl
      ? [collection.coverImageUrl]
      : [];
  const covers = sources.slice(0, 3);
  const count = collection.books ? Object.keys(collection.books).length : 0;
  const baseHue = hueFromString(collection.slug);

  return (
    <Link to={`/collections/${collection.slug}`} className="lp-coll" data-analytics="cta.landing.collection_card">
      <div className="lp-coll__fan" aria-hidden="true">
        {covers.length > 0
          ? covers.map((src, i) => (
              <BookCover key={i} title={collection.title} src={resolveImage(src, 200)} hue={(baseHue + i * 40) % 360} width={84} />
            ))
          : [0, 1, 2].map((i) => (
              <BookCover key={i} title={i === 1 ? collection.title : ""} hue={(baseHue + i * 40) % 360} width={84} />
            ))}
      </div>
      <div className="lp-coll__body">
        {count > 0 && (
          <span className="lp-coll__count">
            {count} {pluralize(count, ["книга", "книги", "книг"])}
          </span>
        )}
        <h3>{collection.title}</h3>
        {collection.excerpt && <p>{collection.excerpt}</p>}
        <span className="lp-link-arrow">Смотреть подборку →</span>
      </div>
    </Link>
  );
}

function CollectionsSection({ collections }: { collections: CollectionItem[] | undefined }) {
  // Ряд подборок есть на лендинге всегда (как в v3): при пустом списке показываем заглушку,
  // иначе нумерация рядов (теги «07 ряд» и глубинномер) расходится с фактическими секциями.

  return (
    <section className="lp-section" id="lp-layer-collections" data-layer="Подборки">
      <div className="lp-container">
        <Reveal className="lp-section__head">
          <div>
            <p className="lp-eyebrow">Что почитать</p>
            <h2>Редакционные подборки — от&nbsp;детективов до&nbsp;нон-фикшна</h2>
          </div>
          <div className="lp-layer-tag" aria-hidden="true"><b>07</b>ряд</div>
        </Reveal>

        <div className="lp-collections">
          {collections && collections.length > 0
            ? collections.slice(0, 6).map((c) => (
                <Reveal key={c.id} className="lp-grid-item">
                  <CollectionCard collection={c} />
                </Reveal>
              ))
            : collections
              ? (
                <p className="lp-lead lp-collections__empty">
                  Редакционные подборки ещё не опубликованы — все подборки живут в каталоге, кнопка ниже ведёт туда.
                </p>
              )
              : Array.from({ length: 3 }).map((_, i) => <div key={i} className="lp-skeleton__card" aria-hidden="true" />)}
        </div>

        <Reveal className="lp-section__action">
          <Link to="/collections" className="lp-btn lp-btn--ghost" data-analytics="cta.landing.view_all_collections">
            Смотреть все подборки
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

/* =========================================================
   Раздел 07 · Автор + FAQ
   ========================================================= */
function AboutSection() {
  return (
    <section className="lp-section lp-section--alt" id="lp-layer-about" data-layer="Автор и вопросы">
      <div className="lp-container lp-about">
        <Reveal>
          <p className="lp-eyebrow">Кто это делает</p>
          <h2 className="lp-about__title">Сделано одним читателем — для&nbsp;всех остальных</h2>
          <div className="lp-note">
            <p>
              BookStrata родился из&nbsp;простой идеи: дать читателям инструмент, который не&nbsp;просто собирает книги,
              а&nbsp;помогает увидеть свой вкус и&nbsp;находить единомышленников.
            </p>
            <p>Я делаю проект один — без маркетинговых манипуляций, рекламы и&nbsp;платных тарифов.</p>
            <div className="lp-note__sign">
              <b>Фёдор</b>
              <Link to="/history" className="lp-link-arrow" data-analytics="cta.landing.read_history">История проекта →</Link>
            </div>
          </div>
          <div className="lp-free-line" id="pricing">
            <span aria-hidden="true">☕</span>
            <span>
              <strong>Всё бесплатно и&nbsp;без лимитов.</strong> Если проект нравится — можно угостить автора кофе.
            </span>
            <Link to="/pricing" className="lp-link-arrow" data-analytics="cta.landing.donate">Угостить →</Link>
          </div>
        </Reveal>

        <Reveal>
          <p className="lp-eyebrow">Вопросы и ответы</p>
          <div className="lp-faq">
            {FAQ_ITEMS.map((f, i) => (
              <details key={f.q} open={i === 0}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
          <Link to="/faq" className="lp-link-arrow">Все вопросы →</Link>
        </Reveal>
      </div>
    </section>
  );
}

/* =========================================================
   Ядро · финальный CTA
   ========================================================= */
function FinalSection() {
  return (
    <section className="lp-final" id="lp-layer-final" data-layer="Ядро">
      <StrataBands className="lp-final__bands" height={300} top={70} gap={70} amp={22} seed={4} />
      <Reveal className="lp-container lp-final__inner">
        <div className="lp-final__core" aria-hidden="true">
          {(["S", "A", "B", "C", "D"] as TierKey[]).map((k) => (
            <i key={k} style={{ background: tierVar(k), color: tierVar(k) }} />
          ))}
        </div>
        <h2>Соберите свою библиотеку</h2>
        <p className="lp-lead">Первый тир-лист — за&nbsp;две минуты. Без регистрации, без лимитов, без&nbsp;рекламы.</p>
        <Link to="/tier-lists/new" className="lp-btn lp-btn--primary" data-analytics="cta.landing.create_account_final">
          Собрать свой тир-лист →
        </Link>
      </Reveal>
    </section>
  );
}

/* =========================================================
   Глубиномер (десктоп ≥ 1240px)
   ========================================================= */
function DepthGauge() {
  const [layers, setLayers] = useState<{ id: string; name: string }[]>([]);
  const [active, setActive] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(".lp-root [data-layer]"));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- слои страницы читаем из DOM после монтирования всех секций
    setLayers(els.map((el) => ({ id: el.id, name: el.dataset.layer ?? "" })));

    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.innerHeight * 0.45;
      let idx = 0;
      els.forEach((el, i) => {
        if (el.getBoundingClientRect().top < y) idx = i;
      });
      setActive(idx);
      setVisible(window.scrollY > window.innerHeight * 0.5);
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  if (!layers.length) return null;
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <nav className={`lp-depth${visible ? " is-on" : ""}`} aria-label="Ряды страницы">
      <span className="lp-depth__label">
        ряд {pad(active + 1)} / {pad(layers.length)}
      </span>
      {layers.map((l, i) => (
        <button
          key={l.id}
          type="button"
          className={i === active ? "is-active" : ""}
          aria-label={`Ряд ${i + 1}: ${l.name}`}
          aria-current={i === active ? "true" : undefined}
          onClick={() => document.getElementById(l.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
        >
          <span>
            {pad(i + 1)} · {l.name}
          </span>
        </button>
      ))}
    </nav>
  );
}

/* =========================================================
   Тело лендинга
   ========================================================= */
interface LandingBodyProps {
  theme: LandingTheme;
  tierLists: TierListShort[] | undefined;
  dnaTickets: PublicReadingTicketData[] | undefined;
  collections: CollectionItem[] | undefined;
}

export default function LandingBody({ theme, tierLists, dnaTickets, collections }: LandingBodyProps) {
  return (
    <>
      <DoorsSection theme={theme} />
      <WallSection tierLists={tierLists} dnaTickets={dnaTickets} />
      <StrataBands height={46} top={8} gap={11} amp={5} seed={2} style={{ background: "var(--lp-bg-2)" }} />
      <StepsSection />
      <ScreenshotsSection />
      <DnaSection />
      <StrataBands height={46} top={8} gap={11} amp={5} seed={3} />
      <CollectionsSection collections={collections} />
      <AboutSection />
      <FinalSection />
      <DepthGauge />
    </>
  );
}
