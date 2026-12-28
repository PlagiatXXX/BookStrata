// src/pages/BookPage/BookReadingGuide.test.tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { BookReadingGuide } from "./BookReadingGuide";
import { ComicReadingGuide } from "./comic/sections/ComicReadingGuide";
import type { ReadingGuide } from "@/lib/bookApi";

vi.mock("motion/react", async importOriginal => ({ ...await importOriginal<object>(), useInView: () => true }));

const guide: ReadingGuide = {
  short_hook: "История любви и мифа об американской мечте.",
  target_audience:
    "Ценителям лиричной прозы и читателям, любящим атмосферные романы о судьбах эпохи.",
  friction_points:
    "Тем, кто ждёт динамичного сюжета с интригами и погонями.",
  reading_pace: "размеренный",
  difficulty: "средне",
  vibe: "Ностальгия, атмосфера, Лирика",
  key_takeaways: [
    "Цена американской мечты",
    "Иллюзия и реальность",
    "Любовь как одержимость",
  ],
};

describe("BookReadingGuide", () => {
  it.each([
    { name: "Классика", Guide: BookReadingGuide },
    { name: "Комикс", Guide: ComicReadingGuide },
  ])("$name: выделяет маркером только подзаголовки, отдельно для рекомендаций и предостережений", async ({ Guide }) => {
    const likes = [{ preference: "Если нравятся флешбэки", reason: "Сюжет меняет время действия." }];
    const friction = [{ preference: "Если ждёте быстрого начала", reason: "Вступление занимает три главы." }];
    const { container } = render(<Guide guide={{ ...guide, likes, friction }} />);
    // В happy-dom нет вёрстки. Задаём перенос строки до загрузки rough-notation.
    const lines = [new DOMRect(0, 0, 150, 20), new DOMRect(0, 22, 80, 20)];
    for (const { preference } of [...likes, ...friction]) {
      const label = screen.getByText(preference).parentElement!;
      vi.spyOn(label, "getClientRects").mockReturnValue(Object.assign(lines, { item: (i: number) => lines[i] ?? null }));
    }
    await vi.dynamicImportSettled();
    expect(container.querySelectorAll("svg.rough-annotation")).toHaveLength(2);
    for (const [preference, color] of [
      [likes[0].preference, "rgba(16, 185, 100, 0.38)"],
      [friction[0].preference, "rgba(239, 68, 68, 0.42)"],
    ]) {
      const label = screen.getByText(preference).parentElement!;
      expect(label.textContent).toBe(preference);
      const strokes = label.previousElementSibling?.querySelectorAll("path");
      expect(strokes).toHaveLength(2);
      strokes?.forEach(stroke => {
        expect(stroke).toHaveAttribute("stroke", color);
        expect(Number(stroke.getAttribute("stroke-width"))).toBeGreaterThan(15);
      });
    }
  });

  it("не повторяет старые советы в акцентах и сохраняет отличающийся список", () => {
    const howToRead = "Не спешите.";
    const before = ["Начните с первой части."];
    const legacy = { ...guide, howToRead, before, key_takeaways: [howToRead, ...before] };
    const { rerender } = render(<BookReadingGuide guide={legacy} />);
    expect(screen.queryByText("Ключевые акценты")).toBeNull();
    expect(screen.getAllByText(howToRead)).toHaveLength(1);
    expect(screen.getAllByText(before[0])).toHaveLength(1);

    rerender(<BookReadingGuide guide={{ ...legacy, key_takeaways: ["Конфликт поколений", "Роль памяти"] }} />);
    expect(screen.getByText("Ключевые акценты")).toBeVisible();
    expect(screen.getByText("Роль памяти")).toBeVisible();
  });

  it("разделяет рекомендации и предостережения на пункты с пояснениями без дублирования старого текста", () => {
    const likes = [
      { preference: "Если важны обе точки зрения", reason: "Кейд и Стейси рассказывают по очереди." },
      { preference: "Если нравятся флешбэки", reason: "Прошлое контрастирует с настоящим." },
      { preference: "Если ищете тёмный роман", reason: "Тон мрачнее, чем в первой книге." },
      { preference: "Если интересен второй шанс", reason: "Героям мешают обиды." },
    ];
    const friction = [
      { preference: "Если любите линейный сюжет", reason: "Действие перемещается во времени." },
      { preference: "Если предпочитаете спокойную прозу", reason: "Герои часто ссорятся." },
    ];
    render(<BookReadingGuide guide={{ ...guide, likes, friction }} />);

    for (const [title, points] of [["Кому понравится", likes], ["Кому пропустить", friction]] as const) {
      const card = screen.getByRole("heading", { name: title }).parentElement!;
      const items = within(card).getAllByRole("listitem");
      expect(items).toHaveLength(points.length);
      points.forEach(({ preference, reason }, i) => {
        expect(within(items[i]).getByText(preference, { selector: "strong" })).toBeVisible();
        expect(within(items[i]).getByText(reason, { selector: "p" })).toBeVisible();
      });
    }
    expect(screen.queryByText(guide.target_audience)).toBeNull();
    expect(screen.queryByText(guide.friction_points)).toBeNull();
  });

  it("рендерит «Как читать» и «Что знать до чтения», скрывает пустые параметры чтения", () => {
    render(<BookReadingGuide guide={{ ...guide, howToRead: "Следите за рассказчиком.", before: ["Сначала прочитайте первую книгу"], reading_pace: "", difficulty: "" }} />);
    expect(screen.getByText("Как читать")).toBeVisible();
    expect(screen.getByText("Следите за рассказчиком.")).toBeVisible();
    expect(screen.getByText("Что знать до чтения")).toBeVisible();
    expect(screen.getByText("Сначала прочитайте первую книгу")).toBeVisible();
    expect(screen.queryByText("Параметры чтения")).toBeNull();
  });

  it("показывает предостережения без старого текста и сохраняет старое описание для пустого likes", () => {
    const { container } = render(<BookReadingGuide guide={{
      ...guide, likes: [], friction_points: "",
      friction: [{ preference: "Если важна хронология", reason: "Главы идут вразнобой." }],
    }} />);
    expect(screen.getByText(guide.target_audience)).toBeVisible();
    expect(screen.getByText("Главы идут вразнобой.")).toBeVisible();
    expect(container.querySelector('[data-mascot="reading-guide"]')).toBeInTheDocument();
  });

  it("оставляет одну карточку без маскота, если есть только предостережения", () => {
    const { container } = render(<BookReadingGuide guide={{
      ...guide, target_audience: "", friction_points: "", friction: [], not_recommended_for: "Тем, кто ждёт экшена.",
    }} />);
    expect(screen.getByText("Тем, кто ждёт экшена.")).toBeVisible();
    expect(screen.queryByText("Кому понравится")).toBeNull();
    expect(container.querySelector('[data-mascot="reading-guide"]')).toBeNull();
  });

  it("рендерит все секции паспорта", () => {
    render(<BookReadingGuide guide={guide} />);
    expect(screen.getByText(/стоит ли читать/i)).toBeInTheDocument();
    expect(screen.getByText(/кому понравится/i)).toBeInTheDocument();
    expect(screen.getByText(/кому пропустить/i)).toBeInTheDocument();
    expect(screen.getByText(guide.short_hook)).toBeInTheDocument();
    expect(screen.getByText(guide.target_audience)).toBeInTheDocument();
    expect(screen.getByText(guide.friction_points)).toBeInTheDocument();
    // takeaways рендерятся дважды (desktop + mobile) — используем getAllByText
    expect(screen.getAllByText("Цена американской мечты").length).toBeGreaterThan(0);
  });

  it("маскот декоративный: рендерится фоном без <img> и скрыт от скринридеров", () => {
    const { container } = render(<BookReadingGuide guide={guide} />);
    // Декоративная картинка не должна быть <img> в DOM:
    // Google выбирает миниатюру выдачи из <img> на странице,
    // и квадратный маскот 1024×1024 перебивал вертикальную обложку книги.
    expect(container.querySelector('img[src="/bookstrazh-books.webp"]')).toBeNull();

    const mascot = container.querySelector('[data-mascot="reading-guide"]') as HTMLElement | null;
    expect(mascot).not.toBeNull();
    expect(mascot?.getAttribute("aria-hidden")).toBe("true");
    expect(mascot?.style.backgroundImage).toContain("/bookstrazh-books.webp");
  });

  it("рендерит темп животными: быстрый — активный заяц (emerald), остальные приглушены", () => {
    render(
      <BookReadingGuide guide={{ ...guide, reading_pace: "быстрый" }} />,
    );
    const paceSection = screen.getByLabelText(/темп/i) as HTMLElement;
    const rabbits = paceSection.querySelectorAll(".text-emerald-400");
    const others = paceSection.querySelectorAll(".text-white\\/25");
    expect(rabbits.length).toBe(1);
    expect(others.length).toBe(2); // белка и черепаха приглушены
    expect(screen.getByText("Быстрый")).toBeInTheDocument();
  });

  it("рендерит темп животными: размеренный — активная белка (amber)", () => {
    render(
      <BookReadingGuide guide={{ ...guide, reading_pace: "размеренный" }} />,
    );
    const paceSection = screen.getByLabelText(/темп/i) as HTMLElement;
    const squirrels = paceSection.querySelectorAll(".text-amber-400");
    expect(squirrels.length).toBe(1);
    expect(screen.getByText("Размеренный")).toBeInTheDocument();
  });

  it("рендерит темп животными: медленный — активная черепаха (indigo)", () => {
    render(
      <BookReadingGuide guide={{ ...guide, reading_pace: "медленный" }} />,
    );
    const paceSection = screen.getByLabelText(/темп/i) as HTMLElement;
    const turtles = paceSection.querySelectorAll(".text-indigo-400");
    expect(turtles.length).toBe(1);
    expect(screen.getByText("Медленный")).toBeInTheDocument();
  });

  it("рендерит шкалу сложности книгами: легко — 1 зелёная книга", () => {
    render(
      <BookReadingGuide guide={{ ...guide, difficulty: "легко" }} />,
    );
    const diffSection = screen.getByLabelText(/сложность/i) as HTMLElement;
    const books = diffSection.querySelectorAll(".text-emerald-400");
    expect(books.length).toBe(1);
    expect(diffSection.querySelectorAll("svg")).toHaveLength(3);
  });

  it("рендерит шкалу сложности книгами: средне — 2 оранжевые книги", () => {
    render(
      <BookReadingGuide guide={{ ...guide, difficulty: "средне" }} />,
    );
    const diffSection = screen.getByLabelText(/сложность/i) as HTMLElement;
    const books = diffSection.querySelectorAll(".text-amber-400");
    expect(books.length).toBe(2);
  });

  it("рендерит шкалу сложности книгами: сложно — 3 красные книги", () => {
    render(
      <BookReadingGuide guide={{ ...guide, difficulty: "сложно" }} />,
    );
    const diffSection = screen.getByLabelText(/сложность/i) as HTMLElement;
    const books = diffSection.querySelectorAll(".text-rose-400");
    expect(books.length).toBe(3);
  });

  it("fallback: неизвестное значение темпа → текстовый бейдж без шкалы", () => {
    render(
      <BookReadingGuide guide={{ ...guide, reading_pace: "Легко читается" }} />,
    );
    expect(screen.getByText("Легко читается")).toBeInTheDocument();
    // Шкала темпа не рендерится — aria-label "Темп:" отсутствует
    expect(screen.queryByLabelText(/темп:/i)).not.toBeInTheDocument();
  });

  it("нормализация: «Размеренный» (с большой буквы) → белка-шкала", () => {
    render(
      <BookReadingGuide guide={{ ...guide, reading_pace: "Размеренный" }} />,
    );
    const paceSection = screen.getByRole("img", { name: /темп:/i });
    expect(paceSection).toBeInTheDocument();
    const squirrels = paceSection.querySelectorAll(".text-amber-400");
    expect(squirrels.length).toBe(1);
    expect(screen.getByText("Размеренный")).toBeInTheDocument();
  });

  it("нормализация: «Средняя сложность» → две раскрытые книги (средне)", () => {
    render(
      <BookReadingGuide guide={{ ...guide, difficulty: "Средняя сложность" }} />,
    );
    const diffSection = screen.getByRole("img", { name: /сложность:/i });
    expect(diffSection).toBeInTheDocument();
    // Сложность — три контурные книги, а не точки (§4)
    expect(diffSection.querySelectorAll("svg")).toHaveLength(3);
    expect(diffSection.querySelectorAll(".text-amber-400")).toHaveLength(2);
    expect(screen.getByText("Средне")).toBeInTheDocument();
  });

  it("сложность книгами: легко — одна зелёная, сложно — три красные", () => {
    const { unmount } = render(
      <BookReadingGuide guide={{ ...guide, difficulty: "легко" }} />,
    );
    const easy = screen.getByRole("img", { name: /сложность: легко/i });
    expect(easy.querySelectorAll(".text-emerald-400")).toHaveLength(1);
    expect(easy.querySelectorAll("svg")).toHaveLength(3);
    unmount();

    render(<BookReadingGuide guide={{ ...guide, difficulty: "сложно" }} />);
    const hard = screen.getByRole("img", { name: /сложность: сложно/i });
    expect(hard.querySelectorAll(".text-rose-400")).toHaveLength(3);
  });

  it("fallback: неизвестное значение сложности → текстовый бейдж без шкалы", () => {
    render(
      <BookReadingGuide guide={{ ...guide, difficulty: "Непонятно" }} />,
    );
    expect(screen.getByText("Непонятно")).toBeInTheDocument();
    // Шкала сложности не рендерится — aria-label "Сложность:" отсутствует
    expect(screen.queryByLabelText(/сложность:/i)).not.toBeInTheDocument();
  });

  it("разбивает vibe по запятым и рендерит бейджи", () => {
    render(<BookReadingGuide guide={guide} />);
    expect(screen.getByText("Ностальгия")).toBeInTheDocument();
    expect(screen.getByText("атмосфера")).toBeInTheDocument();
    expect(screen.getByText("Лирика")).toBeInTheDocument();
  });

  it("рендерит vibe как один бейдж если без запятых", () => {
    render(
      <BookReadingGuide guide={{ ...guide, vibe: "интеллектуальный" }} />,
    );
    expect(screen.getByText("интеллектуальный")).toBeInTheDocument();
  });

  it("нумерует тезисы 01, 02, 03", () => {
    render(<BookReadingGuide guide={guide} />);
    expect(screen.getByText("01")).toBeInTheDocument();
    expect(screen.getByText("02")).toBeInTheDocument();
    expect(screen.getByText("03")).toBeInTheDocument();
  });

  it("скрывает секцию инсайтов при пустом key_takeaways", () => {
    render(<BookReadingGuide guide={{ ...guide, key_takeaways: [] }} />);
    expect(screen.queryByText(/ключевые/i)).not.toBeInTheDocument();
  });

  it("не рендерит блок «Кому пропустить» если friction_points пустой", () => {
    render(
      <BookReadingGuide guide={{ ...guide, friction_points: "" }} />,
    );
    expect(screen.queryByText(/кому пропустить/i)).not.toBeInTheDocument();
    expect(screen.getByText(/кому понравится/i)).toBeInTheDocument();
  });

  it("показывает маскота между «Кому понравится» и «Кому пропустить»", () => {
    const { container } = render(<BookReadingGuide guide={guide} />);
    const mascot = container.querySelector('[data-mascot="reading-guide"]');
    expect(mascot).toBeInTheDocument();
    // Только desktop (hidden md:block), на мобиле картинка не показывается
    expect(mascot?.className).toContain("hidden");
    expect(mascot?.className).toContain("md:block");
  });

  it("скрывает маскота, если friction_points пустой", () => {
    const { container } = render(
      <BookReadingGuide guide={{ ...guide, friction_points: "" }} />,
    );
    expect(container.querySelector('[data-mascot="reading-guide"]')).toBeNull();
  });

  it("имеет aria-label для доступности", () => {
    render(<BookReadingGuide guide={guide} />);
    expect(
      screen.getByRole("region", { name: /стоит ли читать/i }),
    ).toBeInTheDocument();
  });

  it("ставит «Ключевые акценты» перед «Параметрами чтения» и отдаёт им более широкую колонку", () => {
    render(<BookReadingGuide guide={guide} />);
    const takeaways = screen.getByText("Ключевые акценты");
    const metrics = screen.getByText("Параметры чтения");

    // DOM-порядок: акценты левее/раньше параметров чтения
    expect(
      takeaways.compareDocumentPosition(metrics) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Размеры поменялись местами: акценты шире (4 колонки), параметры — уже (3)
    expect(takeaways.closest("div")?.className).toContain("lg:col-span-4");
    expect(metrics.closest("div")?.className).toContain("lg:col-span-3");
  });

  it("держит «Ключевые акценты» и «Параметры чтения» на одном уровне: акценты слева, параметры справа", () => {
    render(<BookReadingGuide guide={guide} />);

    const takeawaysCard = screen
      .getByText("Ключевые акценты")
      .closest('[class*="md:col-span-6"]');
    const metricsCard = screen
      .getByText("Параметры чтения")
      .closest('[class*="md:col-span-6"]');

    expect(takeawaysCard).not.toBeNull();
    expect(metricsCard).not.toBeNull();
    expect(takeawaysCard?.parentElement).toBe(metricsCard?.parentElement);
    // Акценты идут первыми в разметке — значит слева
    expect(
      takeawaysCard!.compareDocumentPosition(metricsCard!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
