import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Download,
  Headphones,
  Info,
  MessageCircle,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { apiTrackEvent } from "@/lib/analyticsApi";
import type { IntentSurveySourceGroup } from "@/lib/bookIntentSurvey";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { HanddrawnSmiley } from "@/components/ui/handdrawn-smiley";
import { Highlighter } from "@/components/ui/highlighter";
import { Icon } from "@/components/Icon";

const STORAGE_KEY = "bookstrata:intent-survey:v1";
const DISMISS_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;

const INTENTS = [
  { id: "download", label: "Скачать книгу", Icon: Download },
  { id: "read_online", label: "Читать онлайн", Icon: BookOpen },
  { id: "listen", label: "Слушать аудиокнигу", Icon: Headphones },
  { id: "buy", label: "Найти, где купить", Icon: ShoppingBag },
  { id: "information", label: "Узнать о книге", Icon: Info },
  { id: "opinions", label: "Почитать мнения", Icon: MessageCircle },
  { id: "other", label: "Другое / просто посмотреть", Icon: Sparkles },
] as const;

type IntentId = (typeof INTENTS)[number]["id"];

interface SurveyState {
  answered: boolean;
  dismissedAt: number | null;
}

interface BookIntentSurveyProps {
  bookTitle: string;
  sourceGroup: Exclude<IntentSurveySourceGroup, "excluded">;
  onCreateTierList: () => void;
}

let memorySurveyState: SurveyState = { answered: false, dismissedAt: null };

function readSurveyState(): SurveyState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      memorySurveyState = { answered: false, dismissedAt: null };
      return memorySurveyState;
    }
    const parsed = JSON.parse(raw) as Partial<SurveyState>;
    return {
      answered: parsed.answered === true,
      dismissedAt:
        typeof parsed.dismissedAt === "number" ? parsed.dismissedAt : null,
    };
  } catch {
    return memorySurveyState;
  }
}

function writeSurveyState(state: SurveyState): void {
  memorySurveyState = state;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // В приватном режиме ограничение действует до закрытия страницы.
  }
}

function canShowSurvey(now: number): boolean {
  const state = readSurveyState();
  if (state.answered) return false;
  if (
    state.dismissedAt !== null &&
    now - state.dismissedAt < DISMISS_INTERVAL_MS
  ) {
    return false;
  }
  return true;
}

function createSurveyInstanceId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

const ANSWERS: Record<IntentId, { text: string; action: string }> = {
  download: {
    text: "Понимаю: хочется сразу получить текст. BookStrata не хранит и не раздаёт файлы книг и не помогает скачивать нелегальные копии. Зато здесь можно получить эксклюзивную информацию о книге, околокнижные факты, характеры ключевых героев, мнения пользователей и похожие подборки. Добавлять книги, составлять книжные тир-листы и делиться ими с друзьями без ограничений и полностью бесплатно. Сохранить эту книгу, и расставить по своему вкусу. Ещё можно посмотреть, в какие тир-листы её включили другие читатели.",
    action: "Создать свой тир-лист",
  },
  read_online: {
    text: "Полного текста и онлайн-читалки у нас нет. Но можно превратить интерес к книге в свою подборку: бесплатно создавать тир-листы без ограничения по количеству и складывать туда книги, которые хочется прочитать, сравнить или оценить. А на этой странице — узнать о книге и авторе, посмотреть цикл и порядок чтения.",
    action: "Создать свой тир-лист",
  },
  listen: {
    text: "Аудиокниги на BookStrata не воспроизводятся. Зато здесь можно получить информацию по книге с неожиданных сторон с помощью лонгрида. Пройти тест 'какой я читатель', получить читательский билет и сравнивать книги со своей совместимостью! Собрать бесплатный тир-лист без ограничения по числу книг: отметить, что хочется прочитать или послушать, сравнить истории и расставить их по настроению. Основная задача сайта - помочь читателю разобраться в книге и авторе, сохранять свои прочитанные книги и составлять красивые тир-листы.",
    action: "Создать свой тир-лист",
  },
  buy: {
    text: "BookStrata не магазин: здесь нельзя заказать или оплатить книгу. Зато можно разобраться, что это за история, кто её написал и как её оценивают читатели. А чтобы не потерять книгу среди будущих покупок, добавьте её в бесплатный тир-лист — подборок и книг в них можно создавать сколько угодно.",
    action: "Создать свой тир-лист",
  },
  information: {
    text: "Тогда вы по адресу. Здесь можно узнать о книге, её авторе, ключевых героях и цикле, разобраться в порядке чтения и посмотреть книжное ДНК. А если хотите не просто посмотреть, а собрать своё читательское мнение — добавьте книгу в тир-лист. Подборки бесплатные, а количество книг и списков не ограничено.",
    action: "Создать свой тир-лист",
  },
  opinions: {
    text: "У каждого читателя свой рейтинг. На BookStrata можно посмотреть тир-листы других читателей, увидеть, с какими книгами они сравнивают эту историю, а затем составить собственный список — даже если ваше мнение окажется совсем другим. Вы можете оставить свой прекрасный отзыв на книгу, предварительно зарегистрировавшись. Тир-лист можно создать бесплатно и добавлять в него сколько угодно книг.",
    action: "Создать свой тир-лист",
  },
  other: {
    text: "На BookStrata можно бесплатно создавать тир-листы без ограничения по количеству и собирать в них книги: ранжировать прочитанное, планировать будущее чтение или просто сравнивать любимые истории. А эта страница поможет узнать о книге чуть больше.",
    action: "Создать свой тир-лист",
  },
};

export function BookIntentSurvey({
  bookTitle,
  sourceGroup,
  onCreateTierList,
}: BookIntentSurveyProps) {
  const shouldReduceMotion = useReducedMotion();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const instanceIdRef = useRef(createSurveyInstanceId());
  const shownRef = useRef(false);
  const resolvedRef = useRef(false);
  const [isOpen, setIsOpen] = useState(() => {
    if (typeof window === "undefined" || window.__PRERENDER__) return false;
    return canShowSurvey(Date.now());
  });
  const [selectedIntent, setSelectedIntent] = useState<IntentId | null>(null);

  useBodyScrollLock(isOpen);

  const handleDismiss = () => {
    if (!isOpen) return;
    setIsOpen(false);
    if (resolvedRef.current) return;

    resolvedRef.current = true;
    writeSurveyState({ answered: false, dismissedAt: Date.now() });
    void apiTrackEvent(
      "intent_survey_dismissed",
      {
        surveyInstanceId: instanceIdRef.current,
        surveyVersion: 1,
        sourceGroup,
      },
      window.location.pathname,
    );
  };
  const dismissFromEffect = useEffectEvent(() => handleDismiss());

  useEffect(() => {
    if (!isOpen || shownRef.current) return;
    shownRef.current = true;
    void apiTrackEvent(
      "intent_survey_shown",
      {
        surveyInstanceId: instanceIdRef.current,
        surveyVersion: 1,
        sourceGroup,
      },
      window.location.pathname,
    );
  }, [isOpen, sourceGroup]);

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismissFromEffect();
        return;
      }

      if (event.key !== "Tab") return;
      const dialog = document.querySelector<HTMLElement>(
        "[data-book-intent-dialog]",
      );
      const focusable = dialog?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (
        previouslyFocused instanceof HTMLElement &&
        previouslyFocused !== document.body
      ) {
        previouslyFocused.focus();
      }
    };
  }, [isOpen]);

  const handleAnswer = (intent: IntentId) => {
    resolvedRef.current = true;
    setSelectedIntent(intent);
    writeSurveyState({ answered: true, dismissedAt: null });
    void apiTrackEvent(
      "intent_survey_answered",
      {
        surveyInstanceId: instanceIdRef.current,
        surveyVersion: 1,
        sourceGroup,
        intent,
      },
      window.location.pathname,
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-100 flex items-center justify-center p-3 sm:p-5">
          <motion.div
            data-testid="book-intent-backdrop"
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) handleDismiss();
            }}
            className="absolute inset-0 bg-[#07141d]/85 backdrop-blur-[3px]"
            aria-hidden="true"
          />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="book-intent-title"
            aria-describedby="book-intent-description"
            data-book-intent-dialog
            tabIndex={-1}
            initial={
              shouldReduceMotion ? false : { opacity: 0, y: -16, rotate: -0.5 }
            }
            animate={{ opacity: 1, y: 0, rotate: 0 }}
            exit={
              shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 12, rotate: 0.35 }
            }
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { type: "spring", damping: 26, stiffness: 280 }
            }
            data-history-note
            className="relative z-10 max-h-[92dvh] w-full max-w-2xl overflow-y-auto border border-[#d6cdb9] bg-[#f5f0e5] text-[#192a32] shadow-[0_24px_80px_rgba(0,0,0,0.42)] rounded"
          >
            <div className="relative p-5 sm:p-7 md:p-8">
              <div className="pointer-events-none absolute left-0 top-0 h-1 w-full bg-[#c97d60]" />
              <button
                ref={closeButtonRef}
                type="button"
                onClick={handleDismiss}
                aria-label="Закрыть опрос"
                className="absolute right-3 top-3 z-10 flex size-9 items-center justify-center border border-[#aeb8b6] text-[#53656a] transition-colors hover:bg-[#e8e1d3] hover:text-[#192a32] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf5537] active:translate-y-px sm:right-5 sm:top-5"
              >
                <X aria-hidden="true" size={18} />
              </button>

              <div className="mb-4 flex items-center gap-3 pr-11 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#647b7e]">
                <span>Записка на полях</span>
                <span className="h-px flex-1 -rotate-[0.25deg] bg-[#c97d60]/50" />
                <div data-history-smiley aria-hidden="true">
                  <HanddrawnSmiley size={24} />
                </div>
              </div>

              {selectedIntent ? (
                <div aria-live="polite">
                  <button
                    type="button"
                    onClick={() => setSelectedIntent(null)}
                    className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#536b70] underline decoration-[#c97d60] underline-offset-4 hover:text-[#192a32] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf5537]"
                  >
                    <ArrowLeft aria-hidden="true" size={14} />К вариантам
                  </button>
                  <h2
                    className="mb-3 max-w-136 text-[2rem] font-bold leading-tight text-[#192a32] sm:text-[2.35rem]"
                    style={{ fontFamily: '"Caveat", "Segoe Script", cursive' }}
                  >
                    {selectedIntent === "buy"
                      ? "Купить? Не, не слышали..."
                      : selectedIntent === "opinions"
                        ? "Сравним читательские мнения?"
                        : `Вы искали «${bookTitle}»`}
                  </h2>
                  <div className="mb-5 h-1 w-20 -rotate-1 rounded-full bg-[#c97d60]/90" />
                  <p className="max-w-152 text-sm leading-6 text-[#3d5053] sm:text-[15px] sm:leading-7">
                    {ANSWERS[selectedIntent].text}
                  </p>
                  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={handleDismiss}
                      className="inline-flex min-h-11 items-center justify-center gap-2 border border-[#c7c9bd] bg-[#fbf8f0] px-4 py-2.5 text-sm font-semibold text-[#263b40] transition-colors hover:border-[#cb7957] hover:bg-[#eee7d8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf5537] active:translate-y-px"
                    >
                      К книге
                      <ArrowRight aria-hidden="true" size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={onCreateTierList}
                      className="inline-flex min-h-11 items-center justify-center gap-2 border border-[#b74e32] bg-[#bd5639] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#a9472d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#192a32] active:translate-y-px"
                    >
                      {ANSWERS[selectedIntent].action}
                      <ArrowRight aria-hidden="true" size={16} />
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <h2
                    id="book-intent-title"
                    className="mb-3 max-w-136 text-[2.25rem] font-bold leading-tight text-[#192a32] sm:text-[2.8rem]"
                    style={{ fontFamily: '"Caveat", "Segoe Script", cursive' }}
                  >
                    Привет!{" "}
                    <Highlighter
                      action="underline"
                      color="#c97d60"
                      strokeWidth={2}
                      iterations={3}
                      padding={4}
                      animationDuration={800}
                    >
                      Не будем гадать
                    </Highlighter>{" "}
                    <svg
                      data-history-palm
                      aria-hidden="true"
                      viewBox="0 0 34 34"
                      className="inline-block h-[1.05em] w-[1.05em] align-[-0.12em] text-[#c97d60]"
                      fill="none"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path
                        d="M11.8 18.2V8.4c0-1.7 1.1-2.7 2.3-2.7 1.3.1 2 1.1 2 2.7v8.1"
                        strokeWidth="1.7"
                      />
                      <path
                        d="M16.1 15.7V6.9c0-1.6 1-2.5 2.2-2.5 1.3 0 2.1 1.1 2.1 2.6v9.2"
                        strokeWidth="1.7"
                      />
                      <path
                        d="M20.4 16.4V8.7c0-1.4.8-2.3 2-2.3 1.2.1 1.9 1 1.9 2.4v10.1"
                        strokeWidth="1.7"
                      />
                      <path
                        d="M24.3 19.1v-5.4c0-1.3.7-2.1 1.8-2.1 1.1.1 1.8.9 1.8 2.2v7.6c0 5.4-3.6 8.8-8.7 8.8-4.8 0-7.3-2.3-9.7-6.2l-2.2-3.6c-.7-1.2-.4-2.4.6-3 1-.5 2-.1 2.7.9l2.4 3.2"
                        strokeWidth="1.7"
                      />
                      <path
                        d="M11.9 21.6c2.1 1.1 4.3 1.8 6.8 1.7"
                        strokeWidth="1.2"
                        opacity="0.7"
                      />
                    </svg>
                  </h2>
                  <div className="mb-4 h-1 w-28 -rotate-1 rounded-full bg-[#c97d60]/90" />
                  <p
                    id="book-intent-description"
                    className="mb-5 max-w-152 text-sm leading-6 text-[#3d5053] sm:text-[15px] sm:leading-7"
                  >
                    Что вы хотели найти? Выберите один ответ и возможно
                    сэкономите свое время — я честно подскажу, найдете ли вы
                    здесь то, что вам нужно. Вам полезно получать релевантные
                    ответы, а мне полезно дать вам{" "}
                    <span data-history-oval>
                      <Highlighter
                        action="circle"
                        color="#c97d60"
                        strokeWidth={2}
                        iterations={3}
                        padding={5}
                        animationDuration={700}
                        multiline={false}
                      >
                        <span className="inline-block whitespace-nowrap">
                          ЭТО
                        </span>
                      </Highlighter>
                    </span>
                    . С вашей помощью мы можем улучшить сервис. Не хочется
                    отвечать? Проигнорируйте это, закройте на крестик и
                    продолжайте. ps. А вообще мы тут книжные тир-листы
                    составляем, пользуйтесь!
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {INTENTS.map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleAnswer(id)}
                        className="group flex min-h-11 items-center gap-3 border border-[#c7c9bd] bg-[#fbf8f0] px-3 py-2.5 text-left text-sm font-medium leading-5 text-[#263b40] transition-colors hover:border-[#cb7957] hover:bg-[#eee7d8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf5537] active:translate-y-px"
                      >
                        <Icon
                          aria-hidden="true"
                          size={17}
                          strokeWidth={1.8}
                          className="shrink-0 text-[#c97d60]"
                        />
                        <span className="min-w-0 flex-1">{label}</span>
                        <ArrowRight
                          aria-hidden="true"
                          size={14}
                          className="shrink-0 text-[#82918d] transition-transform group-hover:translate-x-0.5"
                        />
                      </button>
                    ))}
                    <a
                      href="/reading-dna?tab=test"
                      className="group flex min-h-11 items-center gap-3 border border-[#4f7f78]/60 bg-[#4f7f78]/10 px-3 py-2.5 text-left text-sm font-medium leading-5 text-[#365e59] transition-colors hover:border-[#2f6b64] hover:bg-[#4f7f78]/16 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f7f78] active:translate-y-px"
                      aria-label="Пройти тест какой я читатель"
                    >
                      <Icon
                        name="dna"
                        className="shrink-0 text-[20px] text-[#4f7f78]"
                      />
                      <span className="min-w-0 flex-1">
                        Тест: какой я читатель
                      </span>
                      <ArrowRight
                        aria-hidden="true"
                        size={14}
                        className="shrink-0 text-[#4f7f78] transition-transform group-hover:translate-x-0.5"
                      />
                    </a>
                  </div>
                  <p className="mt-4 border-t border-[#d6d3c7] pt-3 text-xs leading-5 text-[#6a7774]">
                    Ответ необязателен. Используем его для общей статистики и
                    улучшения сервиса.
                  </p>
                </>
              )}
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
