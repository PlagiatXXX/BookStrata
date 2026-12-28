import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { BookEditModal } from "./BookEditModal";
import type {
  BookCharacterInput,
  BookUpdateInput,
} from "@/lib/adminBooksApi";

const mocks = vi.hoisted(() => ({
  uploadBookCover: vi.fn(),
  uploadBookAnimatedCover: vi.fn(),
  searchAdminCharacters: vi.fn(),
  listAdminUniverseSlugs: vi.fn().mockResolvedValue({ items: [] }),
}));

vi.mock("@/lib/adminBooksApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/adminBooksApi")>()),
  uploadBookCover: mocks.uploadBookCover,
  uploadBookAnimatedCover: mocks.uploadBookAnimatedCover,
  searchAdminCharacters: mocks.searchAdminCharacters,
  listAdminUniverseSlugs: mocks.listAdminUniverseSlugs,
}));

const baseBook = {
  id: 1,
  title: "Дюна",
  author: "Герберт",
  slug: "dune",
  authorId: null,
  status: "published",
  genre: null,
  tags: [],
  description: "",
  coverImageUrl: "/c/dune.jpg",
  publishedYear: 1965,
  pageCount: null,
  isbn: null,
  rating: null,
  likesCount: 0,
  isTrending: false,
  contextChain: null,
  readingGuide: null,
  source: null,
  externalId: null,
  mergedIntoId: null,
  publishedAt: null,
  slugHistory: [],
  createdAt: "2024-01-01",
  updatedAt: "2024-01-01",
  ownerUsername: null,
  tierListNames: [],
  _count: { comments: 0, placements: 0, statuses: 0 },
  authorRel: null,
} as any;

describe("BookEditModal — isTrending", () => {
  it("отправляет isTrending при сохранении", () => {
    const onSave = vi.fn();
    render(
      <BookEditModal
        book={baseBook}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: /тренде/i }));
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ isTrending: true }),
    );
  });

  it("отображает начальное значение isTrending из книги", () => {
    render(
      <BookEditModal
        book={{ ...baseBook, isTrending: true }}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={vi.fn()}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole("checkbox", { name: /тренде/i })).toBeChecked();
  });

  it("позволяет выбрать возрастной ценз и отправляет его при сохранении", () => {
    const onSave = vi.fn();
    render(
      <BookEditModal
        book={baseBook}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const select = screen.getByLabelText(/возраст/i);
    expect(select).toBeInTheDocument();
    fireEvent.change(select, { target: { value: "18+" } });
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ ageRating: "18+" }),
    );
  });
});

const renderBookModal = (book: typeof baseBook, onSave = vi.fn()) =>
  render(
    <BookEditModal
      book={book}
      saving={false}
      publishing={false}
      unpublishing={false}
      enriching={false}
      enrichResult={null}
      onSave={onSave}
      onPublish={vi.fn()}
      onUnpublish={vi.fn()}
      onEnrich={vi.fn()}
      onMerge={vi.fn()}
      onClose={vi.fn()}
    />,
  );

describe("BookEditModal — использование книги", () => {
  beforeEach(() => {
    localStorage.removeItem("admin-book-usage-collapsed");
  });

  it("блок «Первым добавил» по умолчанию свернут, раскрывается по клику и запоминает состояние", () => {
    renderBookModal({
      ...baseBook,
      usage: {
        createdBy: { id: 9, username: "reader" },
        shelfUsers: 2,
        tierListUsers: 3,
        uniqueUsers: 4,
        ratings: 7,
      },
    });

    const toggle = screen.getByRole("button", { name: /использование книги/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(document.getElementById("book-usage-panel")).toHaveAttribute("hidden");

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("book-usage-panel")).not.toHaveAttribute("hidden");
    expect(localStorage.getItem("admin-book-usage-collapsed")).toBe("false");
  });

  it("показывает профиль первого добавившего и четыре независимых счётчика", () => {
    renderBookModal({
      ...baseBook,
      usage: {
        createdBy: { id: 9, username: "reader" },
        shelfUsers: 2,
        tierListUsers: 3,
        uniqueUsers: 4,
        ratings: 7,
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /использование книги/i }));
    expect(screen.getByRole("link", { name: "reader" })).toHaveAttribute("href", "/users/9");
    expect(screen.getByText("Владельцы полок").nextElementSibling).toHaveTextContent(/^2$/);
    expect(screen.getByText("Владельцы тир-листов").nextElementSibling).toHaveTextContent(/^3$/);
    expect(screen.getByText("Уникальные пользователи").nextElementSibling).toHaveTextContent(/^4$/);
    expect(screen.getByText("Оценки").nextElementSibling).toHaveTextContent(/^7$/);
  });

  it("показывает «Нет данных» без ссылки и нули для книги без активности", () => {
    renderBookModal({
      ...baseBook,
      ownerUsername: "owner",
      usage: { createdBy: null, shelfUsers: 0, tierListUsers: 0, uniqueUsers: 0, ratings: 0 },
    });
    fireEvent.click(screen.getByRole("button", { name: /использование книги/i }));
    expect(screen.getByText("Первым добавил").nextElementSibling).toHaveTextContent("Нет данных");
    expect(screen.queryByRole("link", { name: /owner|Нет данных/ })).not.toBeInTheDocument();
    expect(screen.getByText("Уникальные пользователи").nextElementSibling).toHaveTextContent(/^0$/);
  });
});

describe("BookEditModal — вставка из буфера", () => {
  it("вставляет JSON гида по чтению и Reading DNA по кнопке", async () => {
    const guideJson = '{"short_hook":"Суть"}';
    const profileJson = '{"storyFocus":25}';
    const readText = vi
      .fn()
      .mockResolvedValueOnce(guideJson)
      .mockResolvedValueOnce(profileJson);
    Object.defineProperty(navigator, "clipboard", {
      value: { readText },
      configurable: true,
    });

    renderBookModal(baseBook);

    fireEvent.click(
      screen.getByRole("button", {
        name: /вставить из буфера.*гид по чтению/i,
      }),
    );
    await waitFor(() => {
      expect(
        (screen.getByRole("textbox", { name: /гид по чтению/i }) as HTMLTextAreaElement)
          .value,
      ).toBe(guideJson);
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: /вставить из буфера.*reading dna/i,
      }),
    );
    await waitFor(() => {
      expect(
        (screen.getByRole("textbox", { name: /reading dna/i }) as HTMLTextAreaElement)
          .value,
      ).toBe(profileJson);
    });
    expect(readText).toHaveBeenCalledTimes(2);
  });
});

describe("BookEditModal — порядок блоков", () => {
  it("идёт в порядке: гид по чтению → Reading DNA → смысловые блоки", () => {
    renderBookModal(baseBook);

    const guide = screen.getByRole("textbox", { name: /гид по чтению/i });
    const dna = screen.getByRole("textbox", { name: /reading dna/i });
    const insights = screen.getByRole("heading", {
      name: /смысловые блоки книги/i,
    });

    expect(
      guide.compareDocumentPosition(dna) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      dna.compareDocumentPosition(insights) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("BookEditModal — rating", () => {
  it("отображает начальный рейтинг книги", () => {
    renderBookModal({ ...baseBook, rating: 9.1 });
    expect(
      (screen.getByLabelText(/рейтинг каталога/i) as HTMLInputElement).value,
    ).toBe("9.1");
  });

  it("отправляет введённую оценку при сохранении", () => {
    const onSave = vi.fn();
    renderBookModal(baseBook, onSave);
    fireEvent.change(screen.getByLabelText(/рейтинг каталога/i), {
      target: { value: "8.7" },
    });
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ rating: 8.7 }),
    );
  });

  it("очищенное поле отправляет rating: null (сброс оценки)", () => {
    const onSave = vi.fn();
    renderBookModal({ ...baseBook, rating: 9.1 }, onSave);
    fireEvent.change(screen.getByLabelText(/рейтинг каталога/i), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ rating: null }),
    );
  });
});

describe("BookEditModal — количество страниц", () => {
  const renderModal = (
    book: typeof baseBook,
    onSave = vi.fn(),
  ) =>
    render(
      <BookEditModal
        book={book}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

  it("отображает заполненное количество страниц и сохраняет целое число", () => {
    const onSave = vi.fn();
    renderModal({ ...baseBook, pageCount: 384 }, onSave);

    const field = screen.getByLabelText(/страниц/i) as HTMLInputElement;
    expect(field.value).toBe("384");

    fireEvent.change(field, { target: { value: "512" } });
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ pageCount: 512 }),
    );
  });

  it("пустое количество страниц отправляет null", () => {
    const onSave = vi.fn();
    renderModal({ ...baseBook, pageCount: 384 }, onSave);

    fireEvent.change(screen.getByLabelText(/страниц/i), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ pageCount: null }),
    );
  });
});

describe("BookEditModal — readingGuide", () => {
  const validGuideJson = JSON.stringify({
    short_hook: "Эпическая история пустынной планеты.",
    target_audience: "Любителям масштабной научной фантастики.",
    friction_points: "Тем, кто не любит многотомные саги.",
    reading_pace: "Размеренный",
    difficulty: "Средняя сложность",
    vibe: "Мистика пустыни",
    key_takeaways: ["Экология", "Политика", "Мессианство"],
  });

  const renderModal = (onSave = vi.fn()) =>
    render(
      <BookEditModal
        book={baseBook}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

  it("у блока-цитаты появляется вид цитаты, заголовок остаётся подписью", () => {
    renderModal();
    const icon = screen
      .getAllByRole("option", { name: /Цитата \(format_quote\)/ })[0]!
      .closest("select")!;
    const title = screen.getAllByPlaceholderText("Заголовок")[0]!;
    expect(title).toHaveValue("");

    fireEvent.change(icon, { target: { value: "format_quote" } });

    // Заголовок больше не заполняется «Цитата»: это подпись автора/интервьюера
    expect(title).toHaveValue("");
    expect(title).toHaveAttribute(
      "placeholder",
      "Подпись цитаты (автор, интервьюер)",
    );
    const kind = screen.getByLabelText("Вид цитаты 1") as HTMLSelectElement;
    expect(kind.value).toBe("work");

    fireEvent.change(kind, { target: { value: "epigraph" } });
    expect(kind.value).toBe("epigraph");
  });

  it("валидный JSON с markdown-обёрткой: pretty-print + объект в патче", () => {
    const onSave = vi.fn();
    renderModal(onSave);
    const field = screen.getByLabelText(
      /ai-паспорт/i,
    ) as HTMLTextAreaElement;
    fireEvent.change(field, {
      target: { value: "```json\n" + validGuideJson + "\n```" },
    });
    fireEvent.blur(field);
    // Обёртка срезана, JSON отформатирован
    expect(field.value.startsWith("{\n")).toBe(true);
    expect(field.value).not.toContain("```");
    expect(screen.getByText(/✓ заполнен/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        readingGuide: expect.objectContaining({
          reading_pace: "Размеренный",
        }),
      }),
    );
  });

  it("битый JSON: ошибка, в патч паспорт не попадает (существующий не стирается)", () => {
    const onSave = vi.fn();
    renderModal(onSave);
    const field = screen.getByLabelText(/ai-паспорт/i);
    fireEvent.change(field, {
      target: { value: '{"short_hook": "не закрыл' },
    });
    fireEvent.blur(field);
    expect(
      screen.getByText(/невалидный json паспорта/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));
    // readingGuide отсутствует в патче: мусор не отправляется и не стирает
    // существующий паспорт книги в БД
    expect(onSave).toHaveBeenCalledWith(
      expect.not.objectContaining(
        expect.objectContaining({ readingGuide: expect.anything() }),
      ),
    );
  });

  it("пустое поле: readingGuide null в патче", () => {
    const onSave = vi.fn();
    renderModal(onSave);
    const field = screen.getByLabelText(/ai-паспорт/i);
    fireEvent.change(field, { target: { value: "" } });
    fireEvent.blur(field);
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ readingGuide: null }),
    );
  });

  it("существующий паспорт книги отображается в поле", () => {
    render(
      <BookEditModal
        book={{
          ...baseBook,
          readingGuide: JSON.parse(validGuideJson),
        }}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={vi.fn()}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const field = screen.getByLabelText(/ai-паспорт/i);
    expect(field.textContent).toContain("short_hook");
    expect(screen.getByText(/✓ заполнен/i)).toBeInTheDocument();
  });
});

describe("BookEditModal — animated cover prompt & upload", () => {
  it("раздел видео по умолчанию свернут и разворачивается по клику", () => {
    render(
      <BookEditModal
        book={baseBook}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={vi.fn()}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: /загрузить видео/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(/живая анимированная обложка/i));
    expect(screen.getByRole("button", { name: /загрузить видео/i })).toBeInTheDocument();
  });

  it("отображает кнопки подсказки для AI и загрузку видео в оригинале", () => {
    render(
      <BookEditModal
        book={baseBook}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={vi.fn()}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    // Разворачиваем раздел видео
    fireEvent.click(screen.getByText(/живая анимированная обложка/i));

    expect(screen.getByRole("button", { name: /скопировать режиссёрский промпт/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /краткие техпараметры/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /загрузить видео/i })).toBeInTheDocument();

    const posterCheckbox = screen.getByRole("checkbox", {
      name: /обновить статичную обложку книги/i,
    });
    expect(posterCheckbox).not.toBeChecked();
  });

  it("отображает ползунок смещения кадра и пресеты при наличии animatedCoverUrl", () => {
    const onSave = vi.fn();
    render(
      <BookEditModal
        book={{
          ...baseBook,
          animatedCoverUrl: "https://cdn.example.com/cover.mp4#pos=25",
        }}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    // Разворачиваем раздел видео
    fireEvent.click(screen.getByText(/живая анимированная обложка/i));

    const slider = screen.getByLabelText(/смещение кадра по вертикали/i) as HTMLInputElement;
    expect(slider).toBeInTheDocument();
    expect(slider.value).toBe("25");

    // Меняем ползунок на 80
    fireEvent.change(slider, { target: { value: "80" } });
    expect(slider.value).toBe("80");

    // Нажимаем пресет 0% Верх
    fireEvent.click(screen.getByRole("button", { name: /0% верх/i }));
    expect(slider.value).toBe("0");

    // Сохраняем форму
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        animatedCoverUrl: "https://cdn.example.com/cover.mp4#pos=0",
      }),
    );
  });

  it("пресет 50% Центр убирает суффикс #pos и сохраняет чистый URL", () => {
    const onSave = vi.fn();
    render(
      <BookEditModal
        book={{
          ...baseBook,
          animatedCoverUrl: "https://cdn.example.com/cover.mp4#pos=15",
        }}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    // Разворачиваем раздел видео
    fireEvent.click(screen.getByText(/живая анимированная обложка/i));

    fireEvent.click(screen.getByRole("button", { name: /50% центр/i }));
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        animatedCoverUrl: "https://cdn.example.com/cover.mp4",
      }),
    );
  });
});

describe("BookEditModal — ogImageUrl при загрузке и правке обложки", () => {
  beforeEach(() => {
    mocks.uploadBookCover.mockReset();
    mocks.uploadBookAnimatedCover.mockReset();
  });

  it("сохраняет ogImageUrl после загрузки файла обложки", async () => {
    mocks.uploadBookCover.mockResolvedValueOnce({
      coverImageUrl: "https://bookstrata.ru/img/cover-new.webp",
      ogImageUrl: "https://bookstrata.ru/img/cover-new-og.webp",
    });

    const onSave = vi.fn();
    const { container } = render(
      <BookEditModal
        book={baseBook}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const fileInput = container.querySelector('input[type="file"][accept="image/*"]') as HTMLInputElement;
    const file = new File(["img"], "cover.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mocks.uploadBookCover).toHaveBeenCalledWith(file);
    });

    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        coverImageUrl: "https://bookstrata.ru/img/cover-new.webp",
        ogImageUrl: "https://bookstrata.ru/img/cover-new-og.webp",
      }),
    );
  });

  it("сбрасывает ogImageUrl из формы при ручной правке URL после загрузки файла", async () => {
    mocks.uploadBookCover.mockResolvedValueOnce({
      coverImageUrl: "https://bookstrata.ru/img/cover-new.webp",
      ogImageUrl: "https://bookstrata.ru/img/cover-new-og.webp",
    });

    const onSave = vi.fn();
    const { container } = render(
      <BookEditModal
        book={baseBook}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const fileInput = container.querySelector('input[type="file"][accept="image/*"]') as HTMLInputElement;
    const file = new File(["img"], "cover.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mocks.uploadBookCover).toHaveBeenCalled();
    });

    const urlInput = screen.getByPlaceholderText("/images/books/... или http(s)://");
    fireEvent.change(urlInput, {
      target: { value: "https://example.com/manual-cover.jpg" },
    });

    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        coverImageUrl: "https://example.com/manual-cover.jpg",
      }),
    );
    expect(onSave.mock.calls[0]?.[0]?.ogImageUrl).toBeUndefined();
  });
});

describe("BookEditModal — подтверждение объединения персонажей", () => {
  const geraltMatch = {
    id: 42,
    slug: "geralt",
    name: "Геральт",
    aliases: ["Белый Волк"],
    universeSlug: "the-witcher",
    traits: ["ведьмак"],
    bookCount: 3,
    contexts: [{ authorId: null, author: 'Герберт', seriesId: null }],
  };

  const renderModal = (
    onSave: (
      patch: BookUpdateInput,
      characters?: BookCharacterInput[],
    ) => void | Promise<unknown>,
    book = baseBook,
  ) =>
    render(
      <BookEditModal
        book={book}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

  const importGeralt = (universeSlug?: string, name = "Геральт", secondName?: string) => {
    const charactersHeading = screen.getByRole("heading", {
      name: /персонажи книги/i,
    });
    const charactersRoot = charactersHeading.parentElement!.parentElement!;
    fireEvent.click(
      within(charactersRoot).getByRole("button", {
        name: /вставить json из ии/i,
      }),
    );
    fireEvent.change(screen.getByLabelText(/json персонажей из ии/i), {
      target: {
        value: JSON.stringify([name, ...(secondName ? [secondName] : [])].map(hero => ({
            name: hero,
            aliases: [],
            universeSlug: universeSlug ?? "",
            role: "protagonist",
            summary: "Ведьмак из Ривии, охотник на чудовищ.",
            traits: [],
            relations: [],
        }))),
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /применить json/i }));
    // Модалка предупреждает о расхождении universeSlug — для этих тестов оставляем вариант ИИ
    const keepAiButton = screen.queryByRole("button", { name: /оставить вариант ии/i });
    if (keepAiButton) fireEvent.click(keepAiButton);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.searchAdminCharacters.mockResolvedValue({ items: [] });
    mocks.listAdminUniverseSlugs.mockResolvedValue({ items: [] });
  });

  it('не публикует героев до разрешения совпадений и успешного сохранения', async () => {
    mocks.searchAdminCharacters.mockResolvedValue({ items: [geraltMatch] });
    const save = vi.fn().mockRejectedValueOnce(Error('Офлайн')).mockResolvedValueOnce(undefined);
    renderModal(save, { ...baseBook, status: 'draft' });
    const publish = screen.getByRole('button', { name: /^опубликовать$/i });
    expect(publish).toBeEnabled();
    importGeralt();
    expect(publish).toBeDisabled();
    const submit = screen.getByRole('button', { name: /^сохранить$/i });
    fireEvent.click(submit);
    fireEvent.click(await screen.findByRole('button', { name: /связать с #42/i }));
    expect(publish).toBeDisabled();
    fireEvent.click(submit);
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(publish).toBeDisabled();
    fireEvent.click(submit);
    await waitFor(() => expect(publish).toBeEnabled());
  });

  it('не привязывает двух героев к одной записи через основное имя и псевдоним', async () => {
    mocks.searchAdminCharacters.mockResolvedValue({ items: [geraltMatch] });
    const save = vi.fn();
    renderModal(save);
    importGeralt('the-witcher', 'Геральт', 'Белый Волк');
    const submit = screen.getByRole('button', { name: /^сохранить$/i });
    fireEvent.click(submit);
    const options = await screen.findAllByRole('button', { name: /связать с #42/i });
    expect(options).toHaveLength(2);
    fireEvent.click(options[0]);
    expect(screen.queryByRole('button', { name: /связать с #42/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /создать нового героя: Белый Волк/i }));
    fireEvent.click(submit);
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0][1]).toMatchObject([{ characterId: 42 }, { characterId: null }]);
  });

  it("блокирует сохранение, пока для совпавшего имени не выбран вариант", async () => {
    mocks.searchAdminCharacters.mockResolvedValue({ items: [geraltMatch] });
    const onSave = vi.fn();
    renderModal(onSave);

    importGeralt();
    fireEvent.click(screen.getByRole("button", { name: /^сохранить$/i }));

    await waitFor(() => {
      expect(mocks.searchAdminCharacters).toHaveBeenCalledWith("Геральт");
    });
    expect(
      await screen.findByText(/сверьте персонажей с каталогом/i),
    ).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: /связать с #42/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^сохранить$/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    expect(onSave.mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({ characterId: 42, name: "Геральт", universeSlug: 'the-witcher' }),
    ]);
  });

  it("связывает автоматически, если имя и universeSlug совпадают", async () => {
    mocks.searchAdminCharacters.mockResolvedValue({ items: [geraltMatch] });
    const onSave = vi.fn();
    renderModal(onSave);

    importGeralt("the-witcher");
    fireEvent.click(screen.getByRole("button", { name: /^сохранить$/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    expect(onSave.mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({ characterId: 42, universeSlug: "the-witcher" }),
    ]);
    expect(screen.queryByText(/сверьте персонажей с каталогом/i)).not.toBeInTheDocument();
  });

  it('связывает героя общего цикла без ручного выбора и не стирает вселенную, если у томов разные авторы', async () => {
    mocks.searchAdminCharacters.mockResolvedValue({ items: [{ ...geraltMatch,
      contexts: [{ authorId: 71, author: 'Другой автор', seriesId: 45 }] }] });
    const onSave = vi.fn();
    const book = { ...baseBook, series: { id: 45, name: 'Ведьмак', slug: 'the-witcher' } };
    renderModal(onSave, book);
    importGeralt();
    fireEvent.click(screen.getByRole('button', { name: /^сохранить$/i }));
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(onSave.mock.calls[0][1]).toMatchObject([{ characterId: 42, universeSlug: 'the-witcher' }]);
  });

  it('перепроверяет автоматический выбор после смены цикла, пока редактор решал другое совпадение', async () => {
    const geralt = { ...geraltMatch, contexts: [{ authorId: 71, author: 'Другой автор', seriesId: 45 }] };
    const bard = { ...geraltMatch, name: 'Лютик', id: 77, universeSlug: 'other' };
    mocks.searchAdminCharacters.mockResolvedValue({ items: [geralt, bard] });
    const onSave = vi.fn();
    const book = { ...baseBook, series: { id: 45, name: 'Ведьмак', slug: 'the-witcher' } };
    renderModal(onSave, book);
    importGeralt('the-witcher', 'Геральт', 'Лютик');
    const save = screen.getByRole('button', { name: /^сохранить$/i });
    fireEvent.click(save);
    const create = await screen.findByRole('button', { name: /создать нового героя: Лютик/i });
    expect(screen.queryByRole('button', { name: /связать с #42/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Отвязать цикл' }));
    fireEvent.click(create);
    fireEvent.click(save);
    expect(await screen.findByRole('button', { name: /связать с #42/i })).toBeEnabled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it.each([
    { authorId: 71, author: 'Другой автор', seriesId: null },
    { authorId: null, author: 'Герберт', seriesId: 45 },
  ])('проверяет автора и цикл для полного имени в одной вселенной: $author, $seriesId', async context => {
    mocks.searchAdminCharacters.mockResolvedValue({ items: [{ ...geraltMatch, contexts: [context] }] });
    const onSave = vi.fn();
    renderModal(onSave);
    importGeralt('the-witcher');
    fireEvent.click(screen.getByRole('button', { name: /^сохранить$/i }));
    const link = await screen.findByRole('button', { name: /связать с #42/i });
    expect(link).toBeEnabled();
    expect(link).toHaveTextContent(context.author);
    if (context.seriesId) expect(link).toHaveTextContent('Другой цикл');
    expect(onSave).not.toHaveBeenCalled();
  });

  it("спрашивает, если имя совпало, но вселенная другая", async () => {
    mocks.searchAdminCharacters.mockResolvedValue({ items: [geraltMatch] });
    const onSave = vi.fn();
    renderModal(onSave);

    importGeralt("dune");
    fireEvent.click(screen.getByRole("button", { name: /^сохранить$/i }));

    expect(
      await screen.findByText(/сверьте персонажей с каталогом/i),
    ).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("не спрашивает и не связывает при частичном совпадении имени (Марк ≠ Ремарк)", async () => {
    mocks.searchAdminCharacters.mockResolvedValue({
      items: [
        {
          id: 99,
          slug: "remark",
          name: "Ремарк",
          aliases: [],
          universeSlug: null,
          traits: [],
          bookCount: 5,
        },
      ],
    });
    const onSave = vi.fn();
    renderModal(onSave);

    importGeralt(undefined, "Марк");
    fireEvent.click(screen.getByRole("button", { name: /^сохранить$/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByText(/сверьте персонажей с каталогом/i)).not.toBeInTheDocument();
    expect(onSave.mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({ name: "Марк" }),
    ]);
    expect(
      (onSave.mock.calls[0]?.[1]?.[0] as { characterId?: number })
        .characterId,
    ).toBeUndefined();
  });

  it('не привязывает по псевдониму без решения редактора даже в одной вселенной', async () => {
    mocks.searchAdminCharacters.mockResolvedValue({ items: [{ ...geraltMatch, name: 'Майкл', aliases: ['Май'] }] });
    const onSave = vi.fn();
    renderModal(onSave);
    importGeralt('the-witcher', 'Май');
    fireEvent.click(screen.getByRole('button', { name: /^сохранить$/i }));
    expect(await screen.findByText(/совпал псевдоним/i)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("не выбирает тёзку по популярности при нескольких совпадениях в одной вселенной", async () => {
    mocks.searchAdminCharacters.mockResolvedValue({
      items: [geraltMatch, { ...geraltMatch, id: 77, bookCount: 9 }],
    });
    const onSave = vi.fn();
    renderModal(onSave);

    importGeralt("the-witcher");
    fireEvent.click(screen.getByRole("button", { name: /^сохранить$/i }));

    expect(await screen.findByRole('button', { name: /связать с #77/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /связать с #42/i })).toBeEnabled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("«Это новый герой» пропускает сохранение с characterId: null", async () => {    mocks.searchAdminCharacters.mockResolvedValue({ items: [geraltMatch] });
    const onSave = vi.fn();
    renderModal(onSave);

    importGeralt();
    fireEvent.click(screen.getByRole("button", { name: /^сохранить$/i }));

    fireEvent.click(
      await screen.findByRole("button", {
        name: /создать нового героя: геральт/i,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^сохранить$/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    expect(onSave.mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({ characterId: null }),
    ]);
    expect(mocks.searchAdminCharacters).toHaveBeenCalledTimes(1);
  });

  it("не ищет совпадения для героя, уже связанного по ID", async () => {
    const onSave = vi.fn();
    render(
      <BookEditModal
        book={{
          ...baseBook,
          characters: [
            {
              id: 1,
              characterId: 42,
              slug: "geralt",
              name: "Геральт",
              aliases: [],
              universeSlug: "the-witcher",
              role: "protagonist",
              summary: "Ведьмак из Ривии, охотник на чудовищ.",
              traits: [],
              relations: [],
              otherBooks: [],
            },
          ],
        }}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText(/описание персонажа/i), {
      target: { value: "Ведьмак из Ривии, охотник на чудовищ и людей." },
    });
    fireEvent.click(screen.getByRole("button", { name: /^сохранить$/i }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
    });
    expect(mocks.searchAdminCharacters).not.toHaveBeenCalled();
    expect(onSave.mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({ characterId: 42 }),
    ]);
  });
});

describe("BookEditModal — копирование названия и автора", () => {
  it("копирует название и автора одной кнопкой", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(
      <BookEditModal
        book={baseBook}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={vi.fn()}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /скопировать название и автора/i }),
    );
    expect(writeText).toHaveBeenCalledWith("Дюна Герберт");
  });
});

describe("BookEditModal — иконки contextChain", () => {
  it("список иконок: порядок, новые пункты, без star", () => {
    render(
      <BookEditModal
        book={{
          ...baseBook,
          contextChain: [{ icon: "menu_book", title: "Факт", text: "Текст" }],
        }}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={vi.fn()}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    const select = screen.getAllByDisplayValue(/Книга \(menu_book\)/)[0]!;
    const values = Array.from(select.querySelectorAll("option")).map(
      (o) => o.value,
    );
    expect(values).toEqual([
      "menu_book",
      "lightbulb",
      "history_edu",
      "movie",
      "flag",
      "groups",
      "format_quote",
      "fact_check",
      "person",
      "palette",
      "music_note",
      "theater_comedy",
      "public",
      "psychology",
      "forum",
      "newspaper",
      "code",
      "translate",
      "emoji_objects",
    ]);
    expect(values).not.toContain("star");
    expect(screen.getAllByText(/Автор \(person\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Художники \(palette\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Музыка \(music_note\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Театр \(theater_comedy\)/).length).toBeGreaterThan(0);
  });
});

describe("BookEditModal — contextChain: пять готовых блоков", () => {
  const renderModal = (overrides: Record<string, unknown> = {}, onSave = vi.fn()) =>
    render(
      <BookEditModal
        book={{ ...baseBook, ...overrides }}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

  it("при пустом contextChain сразу готово 5 блоков", () => {
    renderModal();
    expect(screen.getAllByPlaceholderText("Заголовок")).toHaveLength(5);
  });

  it("существующие блоки сохраняются, список добивается до 5", () => {
    renderModal({
      contextChain: [
        { icon: "menu_book", title: "Первый", text: "А" },
        { icon: "flag", title: "Второй", text: "Б" },
      ],
    });
    const titles = screen
      .getAllByPlaceholderText("Заголовок")
      .map((input) => (input as HTMLInputElement).value);
    expect(titles).toEqual(["Первый", "Второй", "", "", ""]);
  });

  it("больше пяти блоков не обрезается", () => {
    renderModal({
      contextChain: Array.from({ length: 7 }, (_, i) => ({
        icon: "menu_book",
        title: `Блок ${i + 1}`,
        text: "Текст",
      })),
    });
    expect(screen.getAllByPlaceholderText("Заголовок")).toHaveLength(7);
  });

  it("пустые блоки не сохраняются в книгу", async () => {
    const onSave = vi.fn();
    renderModal({}, onSave);

    fireEvent.change(screen.getAllByPlaceholderText("Заголовок")[0]!, {
      target: { value: "Факт" },
    });
    fireEvent.change(screen.getAllByPlaceholderText("Текст")[0]!, {
      target: { value: "Текст факта" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Сохранить$/ }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const patch = onSave.mock.calls[0]![0] as BookUpdateInput;
    expect(patch.contextChain).toEqual([
      { icon: "menu_book", title: "Факт", text: "Текст факта" },
    ]);
  });
});

describe("BookEditModal — источники рубрики", () => {
  const renderModal = (overrides: Record<string, unknown> = {}, onSave = vi.fn()) =>
    render(
      <BookEditModal
        book={{ ...baseBook, ...overrides }}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

  it("источники факта уходят в патч с обрезанными пробелами", async () => {
    const onSave = vi.fn();
    renderModal(
      {
        contextChain: [
          {
            icon: "history",
            title: "Зеркальное начало",
            text: "Совпадение завязок",
            sources: [
              {
                title: " Эксмо PDF ",
                url: "https://cdn.eksmo.ru/a.pdf",
                place: " с. 7 ",
              },
            ],
          },
        ],
      },
      onSave,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Сохранить$/ }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());

    const patch = onSave.mock.calls[0]![0] as BookUpdateInput;
    expect(patch.contextChain).toEqual([
      {
        icon: "history",
        title: "Зеркальное начало",
        text: "Совпадение завязок",
        sources: [
          { title: "Эксмо PDF", url: "https://cdn.eksmo.ru/a.pdf", place: "с. 7" },
        ],
      },
    ]);
  });

  it("пустая строка источника отбрасывается, а цитата получает вид", async () => {
    const onSave = vi.fn();
    renderModal(
      {
        contextChain: [
          {
            icon: "format_quote",
            title: "Посвящение автора",
            text: "Посвящается всем, кто остался",
            sources: [{ title: "", url: "", place: "" }],
          },
        ],
      },
      onSave,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Сохранить$/ }));
    await waitFor(() => expect(onSave).toHaveBeenCalled());

    const patch = onSave.mock.calls[0]![0] as BookUpdateInput;
    expect(patch.contextChain).toEqual([
      {
        icon: "format_quote",
        title: "Посвящение автора",
        text: "Посвящается всем, кто остался",
        quoteKind: "work",
      },
    ]);
  });

  it("источник без ссылки не даёт сохранить и объясняет причину", async () => {
    const onSave = vi.fn();
    renderModal(
      {
        contextChain: [
          {
            icon: "history",
            title: "Деталь",
            text: "Текст",
            sources: [{ title: "Эксмо", url: "" }],
          },
        ],
      },
      onSave,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Сохранить$/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "У источника нужны и название, и ссылка",
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it('предупреждает о неполных сведениях в сохранённой книге, оставляя публикацию доступной', () => {
    renderBookModal({ ...baseBook, status: 'draft' });
    expect(screen.getByText(/В сохранённой карточке не заполнены/)).toHaveTextContent(/жанр.*теги.*описание/);
    expect(screen.getByRole('button', { name: 'Опубликовать' })).toBeEnabled();
  });

  it("сохраняет источник Wikipedia несмотря на рекомендацию", async () => {
    const onSave = vi.fn();
    renderModal(
      {
        contextChain: [
          {
            icon: "history",
            title: "Деталь",
            text: "Текст",
            sources: [
              { title: "Википедия", url: "https://ru.wikipedia.org/wiki/X" },
            ],
          },
        ],
      },
      onSave,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Сохранить$/ }));

    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].contextChain).toMatchObject([{ sources: [{ url: 'https://ru.wikipedia.org/wiki/X' }] }]);
  });

  it("ссылка источника не http(s) не сохраняется", async () => {
    const onSave = vi.fn();
    renderModal(
      {
        contextChain: [
          {
            icon: "history",
            title: "Деталь",
            text: "Текст",
            sources: [{ title: "Эксмо", url: "eksmo.ru/a.pdf" }],
          },
        ],
      },
      onSave,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Сохранить$/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "должна начинаться с http(s)://",
    );
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("BookEditModal — смысловые блоки (bookInsights)", () => {
  const validInsights = {
    terms: [
      {
        term: "Ментальная модель",
        definition: "Упрощённое представление о том, как устроен мир.",
      },
    ],
    questions: ["Что я изменю в своём мышлении после этой книги?"],
  };

  const renderModal = (overrides: Record<string, unknown> = {}, onSave = vi.fn()) =>
    render(
      <BookEditModal
        book={{ ...baseBook, ...overrides }}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );

  const applyInsightsJson = (json: string) => {
    const section = screen.getByRole("region", { name: /смысловые блоки/i });
    fireEvent.click(
      within(section).getByRole("button", { name: /вставить json смысловых блоков/i }),
    );
    fireEvent.change(within(section).getByLabelText(/json смысловых блоков из ии/i), {
      target: { value: json },
    });
    fireEvent.click(
      within(section).getByRole("button", { name: /применить json/i }),
    );
  };

  it("не добавляет bookInsights в patch без изменений", () => {
    const onSave = vi.fn();
    renderModal({}, onSave);
    fireEvent.click(screen.getByRole("button", { name: /^сохранить$/i }));
    const patch = onSave.mock.calls[0]![0] as Record<string, unknown>;
    expect(patch.bookInsights).toBeUndefined();
  });

  it("отправляет bookInsights в patch после импорта JSON из ИИ", () => {
    const onSave = vi.fn();
    renderModal({}, onSave);
    applyInsightsJson(JSON.stringify(validInsights));
    expect(screen.getByText("Ментальная модель")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^сохранить$/i }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ bookInsights: validInsights }),
    );
  });

  it("отправляет null при очистке смысловых блоков", () => {
    const onSave = vi.fn();
    renderModal({ bookInsights: validInsights }, onSave);
    const section = screen.getByRole("region", { name: /смысловые блоки/i });
    fireEvent.click(within(section).getByRole("button", { name: /очистить/i }));
    fireEvent.click(screen.getByRole("button", { name: /^сохранить$/i }));
    const patch = onSave.mock.calls[0]![0] as Record<string, unknown>;
    expect(patch.bookInsights).toBeNull();
  });

  it("показывает промпт смысловых блоков рядом с редактором", () => {
    renderModal();
    expect(
      screen.getByRole("button", { name: /ai-промпт для смысловых блоков/i }),
    ).toBeInTheDocument();
  });

  it("отображает существующие bookInsights книги", () => {
    renderModal({ bookInsights: validInsights });
    expect(screen.getByText("Ментальная модель")).toBeInTheDocument();
  });
});

describe("BookEditModal — готовность рубрики по ревью", () => {
  const renderModal = (book: unknown, onSave = vi.fn()) => {
    render(
      <BookEditModal
        book={book as never}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    return onSave;
  };

  it("показывает «Без ревью», если заключения нет", () => {
    renderModal(baseBook);
    expect(screen.getByText("Готовность рубрики")).toBeDefined();
    expect(screen.getByText("Без ревью")).toBeDefined();
  });

  it("показывает сохранённое заключение и дату в подсказке", () => {
    renderModal({ ...baseBook, contextReviewConclusion: "attention_needed" });
    expect(screen.getByText("Требует внимания")).toBeDefined();
  });

  it("сохраняет заключение ревью в патче после применения итогового JSON", () => {
    const onSave = renderModal({ ...baseBook, contextChain: [] });

    fireEvent.click(
      screen.getByRole("button", {
        name: /Промпты рубрики: факты → фактчек → ревью/i,
      }),
    );
    fireEvent.change(screen.getByLabelText("Итоговый JSON после ревью"), {
      target: {
        value: JSON.stringify({
          conclusion: "ready",
          facts: [
            {
              icon: "history_edu",
              title: "Название придумала Зельда",
              text: "Текст факта.",
              sources: [{ title: "Письма", url: "https://example.com/l" }],
            },
          ],
        }),
      },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Применить итоговые факты/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^Сохранить$/i }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ contextReviewConclusion: "ready" }),
    );
  });
});

describe("BookEditModal — внешний рейтинг (§3.3)", () => {
  function renderModal(onSave = vi.fn()) {
    render(
      <BookEditModal
        book={baseBook}
        saving={false}
        publishing={false}
        unpublishing={false}
        enriching={false}
        enrichResult={null}
        onSave={onSave}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        onEnrich={vi.fn()}
        onMerge={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    return onSave;
  }

  it.each(["ЛитРес", "Читай-город"])("отправляет площадку %s, балл, шкалу и число оценок", (platform) => {
    const onSave = renderModal();

    fireEvent.click(screen.getByRole("button", { name: "Площадка" }));
    fireEvent.change(screen.getByLabelText("Площадка 1"), {
      target: { value: platform },
    });
    fireEvent.change(screen.getByLabelText("Балл 1"), {
      target: { value: "4.8" },
    });
    fireEvent.change(screen.getByLabelText("Оценок 1"), {
      target: { value: "787" },
    });
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        externalRatings: [
          { platform, score: 4.8, scale: 5, votes: 787 },
        ],
      }),
    );
  });

  it("блокирует сохранение, если балл больше шкалы", () => {
    const onSave = renderModal();

    fireEvent.click(screen.getByRole("button", { name: "Площадка" }));
    fireEvent.change(screen.getByLabelText("Площадка 1"), {
      target: { value: "Goodreads" },
    });
    fireEvent.change(screen.getByLabelText("Балл 1"), {
      target: { value: "9" },
    });
    fireEvent.change(screen.getByLabelText("Оценок 1"), {
      target: { value: "10" },
    });
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));

    expect(screen.getByText(/балл не может превышать шкалу/i)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("при отсутствии внешних оценок строку не отправляет", () => {
    const onSave = renderModal();
    expect(
      screen.getByText(/Внешних оценок нет/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /сохранить/i }));
    expect(onSave).toHaveBeenCalledWith(
      expect.not.objectContaining({ externalRatings: expect.anything() }),
    );
  });
});
