import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Modal } from "@/ui/Modal";
import { Highlighter } from "@/components/ui/highlighter";
import { sendFeedback } from "@/lib/feedbackApi";
import { COMMUNITY_LINKS } from "@/lib/communityLinks";

interface ShelfHelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ACCENT = "#7c4df7";
const LINK_CLASS =
  "cursor-pointer font-bold text-(--theme-accent-primary) underline decoration-dotted underline-offset-4 transition-colors hover:decoration-solid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--theme-focus) rounded-sm";

/** Нарисованный крестик закрытия в rough-стиле «Истории проекта» */
function HanddrawnCross({ size = 24 }: { size?: number }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    let cancelled = false;
    import("roughjs").then((mod) => {
      const rough = mod.default || mod;
      if (cancelled || !svg) return;
      svg.innerHTML = "";
      const rc = rough.svg(svg);
      const options = {
        stroke: "#7c4df7",
        strokeWidth: 2.4,
        roughness: 1.3,
        bowing: 0.8,
      };
      svg.appendChild(rc.line(5, 5, size - 5, size - 5, options));
      svg.appendChild(rc.line(size - 5, 5, 5, size - 5, options));
    }).catch(() => {
      // Остаётся статичный запасной path ниже
    });
    return () => {
      cancelled = true;
    };
  }, [size]);

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ overflow: "visible" }}
      aria-hidden="true"
    >
      <path
        d={`M5 5L${size - 5} ${size - 5}M${size - 5} 5L5 ${size - 5}`}
        stroke="#7c4df7"
        strokeWidth="2.4"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/**
 * Справка о полке: коротко, тепло и с «ручными» подчёркиваниями
 * в стиле страницы «История проекта».
 */
export function ShelfHelpModal({ isOpen, onClose }: ShelfHelpModalProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [isFeedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackText, setFeedbackText] = useState("");
  const [isSendingFeedback, setSendingFeedback] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false);

  // Открываем всегда с начала (без autoFocus скролл к низу не происходит)
  useEffect(() => {
    if (isOpen) contentRef.current?.scrollTo({ top: 0 });
  }, [isOpen]);

  return (
    <>
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="lg" titleId="shelf-help-title">
      <div ref={contentRef} className="clay-shelf clay-card relative max-h-[90dvh] overflow-y-auto p-6 sm:p-8" role="document">
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть справку"
          className="absolute right-3 top-3 flex size-9 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-white/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--theme-focus)"
        >
          <HanddrawnCross size={22} />
        </button>

        <h2 id="shelf-help-title" className="text-xl sm:text-2xl font-black leading-snug pr-14">
          Что умеет ваша{" "}
          <Highlighter action="underline" color={ACCENT} strokeWidth={2.5} iterations={2} padding={3}>
            книжная полка
          </Highlighter>
          ? 📚
        </h2>

        <div className="mt-5 space-y-4 text-sm leading-relaxed text-(--theme-text) sm:text-[15px]">
          <section>
            <h3 className="font-black mb-1">1️⃣ Добавьте книгу на полку</h3>
            <p>
              На странице книги — одна кнопка{" "}
              <Highlighter action="highlight" color="#d9c8ff" strokeWidth={1.5} iterations={1} padding={2}>
                «На полку»
              </Highlighter>
                 : - клик — и книга уже на вашей полке. Или найдите её поиском
              наверху этой страницы, или добавьте ее из своего{" "}
              <Link
                to="/templates"
                className={LINK_CLASS}
              >
                тир-листа
              </Link>
              .
            </p>
          </section>

          <section>
            <h3 className="font-black mb-1">2️⃣ Выберите полку для книги</h3>
            <p>
              Клик по корешку открывает карточку книги. Три кнопки статуса
              перемещают книгу между полками:{" "}
              <Highlighter action="underline" color={ACCENT} strokeWidth={2} iterations={2} padding={3}>
                «Хочу прочитать» — планы, «Читаю» — в руках, «Прочитано» — трофеи
              </Highlighter>
              . На телефоне внизу появится плашка с названием книги — кнопка
              «Подробнее» разворачивает карточку полностью. Кнопка «Убрать с
              полки» под статусами уберёт книгу отсюда вместе с историей чтения.
            </p>
          </section>

          <section>
            <h3 className="font-black mb-1">3️⃣ Ведите чтение</h3>
            <p>
              Как только книга получает статус «Читаю», полка{" "}
              <Highlighter action="underline" color={ACCENT} strokeWidth={2} iterations={2} padding={3}>
                сама записывает дату начала
              </Highlighter>
              , а статус «Прочитано» — дату финиша. Всё остальное заполняете вы:
              в карточке книги кнопка «Изменить данные» — там текущая страница,
              оценка и даты. Если у книги указано, сколько в ней страниц, полка
              покажет, сколько осталось до финала. Для будущих книг можно
              поставить{" "}
              <Highlighter action="box" color={ACCENT} strokeWidth={2} iterations={2} padding={4}>
                запланированную дату старта
              </Highlighter>
              . Случайные записи истории удаляются по одной, а всю историю можно
              очистить целиком (с подтверждением) 🧹
            </p>
          </section>

          <section>
            <h3 className="font-black mb-1">4️⃣ Собирайте и делитесь</h3>
            <p>
              Кнопка «Создать тир-лист» превращает всю открытую вкладку в
              тир-лист в один клик 🏆 А тумблер в шапке («Полка открыта»)
              показывает вашу полку гостям по адресу{" "}
              <Highlighter action="underline" color={ACCENT} strokeWidth={2} iterations={2} padding={3}>
                /users/ваш_ник/shelf
              </Highlighter>
              . Закрыли полку — гости по ссылке увидят лишь экран «доступ
              закрыт», и это нормально 🔒
            </p>
          </section>

          <section>
            <h3 className="font-black mb-1">5️⃣ Повышение удобства</h3>
            <p>
              В логике полки не все может быть идеально и удобно, поэтому я
              прошу вас делиться своими идеями и замечаниями{" "}
              <button
                type="button"
                className={LINK_CLASS}
                onClick={() => {
                  onClose();
                  setFeedbackOpen(true);
                }}
              >
                сюда
              </button>{" "}
              или{" "}
              <a
                href={COMMUNITY_LINKS.telegram}
                target="_blank"
                rel="noreferrer"
                className={LINK_CLASS}
              >
                сюда
              </a>
              .
            </p>
          </section>

          <div className="rounded-2xl border-2 border-dashed border-(--theme-accent-primary)/50 bg-white/50 p-4 text-center">
            <p className="font-bold">
              Через полгода эта полка расскажет вашу читательскую историю
              лучше любого дневника
            </p>
            <p className="mt-1 text-(--theme-text-muted)">
              Ставьте книги на полку одной кнопкой на любой странице книги —
              и возвращайтесь к ним, когда захочется продолжить.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="clay-btn clay-btn-primary"
          >
            Понятно, на полку! 📚
          </button>
        </div>
      </div>
    </Modal>
    <Modal
      isOpen={isFeedbackOpen}
      onClose={() => {
        setFeedbackOpen(false);
        setFeedbackSent(false);
        setFeedbackText("");
      }}
      maxWidth="sm"
      titleId="shelf-feedback-title"
    >
      <div className="clay-shelf clay-card relative p-6 sm:p-7">
        {feedbackSent ? (
          <div className="text-center py-4">
            <div className="text-4xl mb-3" aria-hidden="true">💌</div>
            <h3 id="shelf-feedback-title" className="text-lg font-black mb-2">
              Идея ушла нам!
            </h3>
            <p className="text-sm text-(--theme-text-muted) mb-5">
              Мы обязательно её рассмотрим. Спасибо!
            </p>
            <button
              type="button"
              className="clay-btn clay-btn-primary"
              onClick={() => {
                setFeedbackOpen(false);
                setFeedbackSent(false);
                setFeedbackText("");
              }}
            >
              Закрыть
            </button>
          </div>
        ) : (
          <>
            <h3 id="shelf-feedback-title" className="text-lg font-black mb-2">
              Ваша идея для полки 💡
            </h3>
            <p className="text-sm text-(--theme-text-muted) mb-4">
              Напишите, что улучшить или добавить на полке, — сообщение
              попадёт нам в «Обратную связь».
            </p>
            <textarea
              value={feedbackText}
              onChange={(event) => setFeedbackText(event.target.value)}
              placeholder="Например: не хватает сортировки по дате добавления…"
              rows={4}
              maxLength={2000}
              autoFocus
              className="w-full resize-none rounded-xl border border-black/10 bg-white/70 p-3 text-sm text-(--theme-text) placeholder:text-(--theme-text-muted) focus:outline-none focus:ring-2 focus:ring-(--theme-accent-primary)"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="clay-btn clay-btn-soft clay-btn-sm"
                disabled={isSendingFeedback}
                onClick={() => setFeedbackOpen(false)}
              >
                Отмена
              </button>
              <button
                type="button"
                className="clay-btn clay-btn-primary clay-btn-sm"
                disabled={!feedbackText.trim() || isSendingFeedback}
                onClick={async () => {
                  setSendingFeedback(true);
                  try {
                    await sendFeedback({
                      type: "feature",
                      message: feedbackText.trim(),
                      pageUrl: window.location.pathname,
                    });
                    setFeedbackSent(true);
                  } catch {
                    // Сообщение не ушло — оставляем форму открытой для повтора
                  } finally {
                    setSendingFeedback(false);
                  }
                }}
              >
                {isSendingFeedback ? "Отправляем…" : "Отправить идею"}
              </button>
            </div>
          </>
        )}
      </div>
    </Modal>
    </>
  );
}
