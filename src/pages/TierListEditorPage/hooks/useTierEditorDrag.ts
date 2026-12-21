import { useRef, useCallback, useState } from "react";
import type { LandedBook } from "@/components/SortableBookCover/LandedBookContext";
import { cancelBookSlamParticles } from "@/utils/bookSlam";
import type {
  DragStartEvent,
  DragEndEvent,
  DragOverEvent,
} from "@dnd-kit/core";
import type { Book, Tier, TierListData } from "@/types";
import { createLogger } from "@/lib/logger";
import { StorageService } from "@/lib/storage";
import { sileo } from "sileo";
import { THEME_COLORS, normalizeTheme } from "@/lib/tierListApi";
import { yieldToBrowser } from "@/utils/yieldToBrowser";
import { attachExportAtmosphere } from "../exportAtmosphere";

// Логгер для хука drag-and-drop
const logger = createLogger("TierEditorDrag", { color: "orange" });

// Прозрачный 1×1 GIF для fallback, если изображение не удалось загрузить
const FALLBACK_PIXEL =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** Преобразует Blob в data URL */
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read blob"));
    reader.readAsDataURL(blob);
  });
}

/**
 * Приводит ошибку экспорта к Error с полезным сообщением.
 * html-to-image reject-ит промис сырым событием `onerror` у <img>, а строковое
 * представление Event — «[object Event]» — бесполезно в Sentry: не видно, какое
 * изображение упало. Для Event достаём URL из target.
 */
function normalizeExportError(err: unknown): Error {
  if (err instanceof Error) return err;

  if (err instanceof Event) {
    const target = err.target as { currentSrc?: string; src?: string } | null;
    const src =
      target !== null && typeof target === "object"
        ? target.currentSrc || target.src
        : undefined;
    return src
      ? new Error(`Не удалось загрузить изображение для экспорта: ${src}`)
      : new Error(`Экспорт прерван событием: ${err.type}`);
  }

  return new Error(String(err));
}

function dataUrlToFile(dataUrl: string, filename: string): File {
  const [header, base64Data] = dataUrl.split(",");
  const mimeMatch = header?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/png";
  const binaryStr = atob(base64Data || "");
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mime });
}

export interface UseTierEditorDragResult {
  tierGridRef: React.RefObject<HTMLDivElement | null>;
  /** Книга, только что брошенная дропом, — для анимации приземления; null в остальное время */
  landedBook: LandedBook | null;
  handleDragStart: (event: DragStartEvent) => void;
  handleDragOver: (event: DragOverEvent) => void;
  handleDragEndAndClear: (event: DragEndEvent) => void;
  onDownloadImage: (
    username?: string,
    options?: { mode?: "download" | "share" },
  ) => Promise<void>;
}

interface UseTierEditorDragParams {
  listData: TierListData;
  setActiveItem: React.Dispatch<React.SetStateAction<Book | Tier | null>>;
  handleDragEndWithUnsaved: (event: DragEndEvent) => void;
}

export function useTierEditorDrag({
  listData,
  setActiveItem,
  handleDragEndWithUnsaved,
}: UseTierEditorDragParams): UseTierEditorDragResult {
  const tierGridRef = useRef<HTMLDivElement>(null);

  // landedBook намеренно НЕ сбрасываем по таймеру и на dragStart:
  // смена контекста посреди следующего драга перерендеривает все обложки и роняет кадр.
  // Он заменяется только следующим успешным броском (новый landingKey перезапускает эффект).
  const [landedBook, setLandedBook] = useState<LandedBook | null>(null);
  const landingSeqRef = useRef(0);

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      // Пыль предыдущего броска не должна конкурировать с новым драгом за кадр
      cancelBookSlamParticles();

      const { active } = event;
      const type = active.data.current?.type;

      const bookIdRaw = typeof active.id === "string" && active.id.startsWith("book-") ? active.id.slice(5) : active.id;
      const bookData = active.data.current?.book || listData.books[bookIdRaw];
      const tierData = active.data.current?.tier || listData.tiers[active.id];

      if (type === "book") setActiveItem(bookData || null);
      else if (type === "tier") setActiveItem(tierData || null);
    },
    [listData.books, listData.tiers, setActiveItem],
  );

  const handleDragOver = useCallback((_event: DragOverEvent) => {
     void _event;
    // Intentionally empty — dnd-kit handles droppable detection internally
  }, []);

  const handleDragEndAndClear = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      const activeId = String(active.id);
      const isBookDrop =
        over !== null &&
        (active.data?.current?.type === "book" || activeId.startsWith("book-"));

      if (isBookDrop) {
        const bookId = activeId.startsWith("book-")
          ? activeId.slice(5)
          : activeId;
        landingSeqRef.current += 1;
        setLandedBook({ bookId, landingKey: landingSeqRef.current });
      }

      handleDragEndWithUnsaved(event);
      setActiveItem(null);
    },
    [handleDragEndWithUnsaved, setActiveItem],
  );

  const onDownloadImage = useCallback(
    async (
      username = "",
      options?: { mode?: "download" | "share" },
    ) => {
      if (tierGridRef.current === null) return;

      // Тема редактора — из data-theme на предке (main[data-theme])
      const themeRoot = tierGridRef.current.closest?.("[data-theme]") as HTMLElement | null;
      const themeAttr = themeRoot?.getAttribute("data-theme") ?? "default";
      const theme = normalizeTheme(themeAttr);
      // Берём фактический фон темы из CSS-переменной: THEME_COLORS может
      // расходиться с --theme-bg у сезонных тем (autumn-rain, winter-frost, winter-aurora)
      const cssThemeBg = themeRoot
        ? getComputedStyle(themeRoot).getPropertyValue("--theme-bg").trim()
        : "";
      const themeBg =
        cssThemeBg || THEME_COLORS[theme]?.bg || THEME_COLORS.default.bg;

      logger.info("Downloading tier list as image", {
        title: listData.title,
        theme,
        watermark: true,
      });

      const element = tierGridRef.current;
      const inlineMap = new Map<HTMLElement, string>();
      let titleBar: HTMLDivElement | null = null;
      let watermark: HTMLDivElement | null = null;
      let atmosphereHandle: ReturnType<typeof attachExportAtmosphere> = null;

      try {
        const { toPng } = await import("html-to-image");

        // 1. Инлайним изображения через серверный прокси (обходит CORS)
        //    Прямой fetch к CDN/S3 убран — на продакшене CORS настроен только для bookstrata.ru,
        //    а пользователь может заходить с другого домена.
        const cards = element.querySelectorAll<HTMLElement>(".nb-book-card");
        for (const card of cards) {
          const bg = card.style.backgroundImage;
          if (!bg || bg === "none") continue;

          const match = bg.match(/url\(["']?([^"')]+)["']?\)/);
          if (!match) continue;

          const url = match[1];
          if (url.startsWith("data:")) continue;

          // Пытаемся загрузить через прокси
          try {
            const token = StorageService.getString("authToken");
            const headers: Record<string, string> = {
              "Content-Type": "application/json",
            };
            if (token) {
              headers["Authorization"] = `Bearer ${token}`;
            }
            const proxyUrl = `/api/proxy/image?url=${encodeURIComponent(url)}`;
            const resp = await fetch(proxyUrl, { headers });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const blob = await resp.blob();
            const dataUrl = await blobToDataUrl(blob);
            inlineMap.set(card, card.style.backgroundImage);
            card.style.backgroundImage = `url(${dataUrl})`;
          } catch {
            // Прокси не сработал — ставим прозрачный пиксель вместо кросс-доменного URL,
            // чтобы canvas не стал tainted при отрисовке
            inlineMap.set(card, card.style.backgroundImage);
            card.style.backgroundImage = `url(${FALLBACK_PIXEL})`;
          }
        }

        // 2. Помечаем режим экспорта (скрывает кнопки редактора)
        element.classList.add("is-exporting");

        // 3. Добавляем заголовок тир-листа сверху
        titleBar = document.createElement("div");
        titleBar.className = "export-title-bar";
        titleBar.textContent = listData.title;
        element.insertBefore(titleBar, element.firstChild);

        // 4. Добавляем водяной знак
        watermark = document.createElement("div");
        watermark.className = "export-watermark";

        const brandSpan = document.createElement("span");
        brandSpan.textContent = "bookstrata.ru";

        watermark.append(brandSpan);
        const author = username.trim();
        if (author) {
          const userSpan = document.createElement("span");
          userSpan.textContent = author;
          watermark.append(" • ", userSpan);
        }
        element.appendChild(watermark);

        // 4.5. Переносим фон и погоду сезонной темы (снег, дождь, листья, иней, сияние)
        atmosphereHandle = attachExportAtmosphere(element, theme);

        // 5. Ждем немного для применения стилей и шрифтов
        await new Promise((resolve) => setTimeout(resolve, 100));
        // Отдаём управление браузеру перед тяжёлым toPng (снижает INP)
        await yieldToBrowser();

        // 6. Генерируем PNG
        const dataUrl = await toPng(element, {
          cacheBust: true,
          backgroundColor: themeBg,
          style: {
            transform: "scale(1)",
          },
        });

        // 7. Очищаем временные изменения
        element.classList.remove("is-exporting");
        atmosphereHandle?.cleanup();
        if (titleBar) {
          element.removeChild(titleBar);
        }
        if (watermark) {
          element.removeChild(watermark);
        }
        for (const [card, originalBg] of inlineMap) {
          card.style.backgroundImage = originalBg;
        }
        inlineMap.clear();

        // 7. Скачиваем файл или открываем нативный шеринг
        const filename = `${listData.title.replace(/\s+/g, "-")}.png`;
        const nav =
          typeof window !== "undefined" && window.navigator
            ? window.navigator
            : typeof navigator !== "undefined"
              ? navigator
              : null;

        if (
          options?.mode === "share" &&
          nav &&
          typeof nav.share === "function"
        ) {
          try {
            const file = dataUrlToFile(dataUrl, filename);

            if (!nav.canShare || nav.canShare({ files: [file] })) {
              await nav.share({
                files: [file],
                title: listData.title,
                text: `Мой книжный тир-лист «${listData.title}» на BookStrata`,
              });
              logger.info("Tier list image shared successfully", {
                title: listData.title,
              });
              return;
            }
          } catch (shareErr) {
            if ((shareErr as { name?: string })?.name === "AbortError") {
              logger.info("Tier list image share aborted by user", {
                title: listData.title,
              });
              return;
            }
            logger.warn("Web Share API failed, falling back to download", {
              error: shareErr,
            });
          }
        }

        const link = document.createElement("a");
        link.download = filename;
        link.href = dataUrl;
        link.click();

        logger.info("Tier list image downloaded successfully", {
          title: listData.title,
        });
      } catch (err) {
        // Пытаемся очистить в случае ошибки
        element.classList.remove("is-exporting");
        atmosphereHandle?.cleanup();
        if (titleBar && element.contains(titleBar)) {
          element.removeChild(titleBar);
        }
        if (watermark && element.contains(watermark)) {
          element.removeChild(watermark);
        }
        for (const [card, originalBg] of inlineMap) {
          card.style.backgroundImage = originalBg;
        }
        inlineMap.clear();

        logger.error(normalizeExportError(err), {
          action: "downloadImage",
          title: listData.title,
        });

        sileo.error({
          title: "Не удалось скачать изображение",
          description:
            "Проверьте подключение к интернету или попробуйте ещё раз.",
        });
      }
    },
    [listData.title],
  );

  return {
    tierGridRef,
    landedBook,
    handleDragStart,
    handleDragOver,
    handleDragEndAndClear,
    onDownloadImage,
  };
}
