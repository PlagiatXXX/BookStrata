import { describe, expect, it } from "vitest";

import {
  buildTierListSeoDescription,
  buildTierListSeoTitle,
  isMeaningfulBookForSeo,
  isTechnicalBookTitle,
  sanitizePublicAuthorName,
  shouldNoindexTierList,
} from "./seo";

describe("buildTierListSeoTitle", () => {
  it("ставит «Книжный тир-лист — {название}» и автора — уникализирует одинаковые названия", () => {
    expect(buildTierListSeoTitle("2026", "fedora")).toBe("Книжный тир-лист — 2026 от fedora");
  });

  it("не добавляет автора, если никнейм отсутствует", () => {
    expect(buildTierListSeoTitle("2026", null)).toBe("Книжный тир-лист — 2026");
    expect(buildTierListSeoTitle("2026", undefined)).toBe("Книжный тир-лист — 2026");
  });

  it("добавляет количество книг в заголовок", () => {
    expect(buildTierListSeoTitle("2026", "fedora", 12)).toBe(
      "Книжный тир-лист — 2026: 12 книг от fedora",
    );
    expect(buildTierListSeoTitle("2026", null, 5)).toBe(
      "Книжный тир-лист — 2026: 5 книг",
    );
  });

  it("игнорирует нулевое/отрицательное количество книг", () => {
    expect(buildTierListSeoTitle("2026", "fedora", 0)).toBe(
      "Книжный тир-лист — 2026 от fedora",
    );
  });

  it("возвращает дефолтный заголовок без названия", () => {
    expect(buildTierListSeoTitle(undefined, "fedora")).toBe("Книжный тир-лист");
    expect(buildTierListSeoTitle(null, null)).toBe("Книжный тир-лист");
    expect(buildTierListSeoTitle("", "fedora")).toBe("Книжный тир-лист");
  });
});

describe("buildTierListSeoDescription", () => {
  it("добавляет автора в описание", () => {
    expect(buildTierListSeoDescription("2026", "fedora")).toBe(
      "Тир-лист «2026» от пользователя fedora — визуальный рейтинг книг, созданный на BookStrata",
    );
  });

  it("не добавляет автора, если никнейм отсутствует", () => {
    expect(buildTierListSeoDescription("2026", null)).toBe(
      "Тир-лист «2026» — визуальный рейтинг книг, созданный на BookStrata",
    );
  });

  it("добавляет количество книг и топ в описание", () => {
    expect(
      buildTierListSeoDescription("2026", "fedora", 12, ["Dune", "1984", "Solaris"]),
    ).toBe(
      "Тир-лист «2026» от пользователя fedora: 12 книг (топ: Dune, 1984, Solaris) — визуальный рейтинг книг, созданный на BookStrata",
    );
  });

  it("добавляет только количество без топа", () => {
    expect(buildTierListSeoDescription("2026", null, 5)).toBe(
      "Тир-лист «2026»: 5 книг — визуальный рейтинг книг, созданный на BookStrata",
    );
  });

  it("возвращает дефолтное описание без названия", () => {
    expect(buildTierListSeoDescription(undefined, "fedora")).toBe(
      "Книжный тир-лист на BookStrata — рейтинг книг по уровням",
    );
  });
});

describe("shouldNoindexTierList", () => {
  it("возвращает true для нового несохранённого тир-листа (new)", () => {
    expect(shouldNoindexTierList("new", true, 10, "Мой список")).toBe(true);
  });

  it("возвращает true для приватного тир-листа", () => {
    expect(shouldNoindexTierList("tl-1", false, 10, "Мой список")).toBe(true);
  });

  it("возвращает true если в списке менее 5 книг (thin content)", () => {
    expect(shouldNoindexTierList("tl-1", true, 4, "Мой список")).toBe(true);
    expect(shouldNoindexTierList("tl-1", true, 1, "Мой список")).toBe(true);
    expect(shouldNoindexTierList("tl-1", true, 0, "Мой список")).toBe(true);
  });

  it("возвращает true если отсутствует название", () => {
    expect(shouldNoindexTierList("tl-1", true, 10, "")).toBe(true);
    expect(shouldNoindexTierList("tl-1", true, 10, null)).toBe(true);
  });

  it("возвращает false для публичного тир-листа с названием и >= 5 книг", () => {
    expect(shouldNoindexTierList("tl-1", true, 5, "Топ фэнтези")).toBe(false);
    expect(shouldNoindexTierList("tl-1", true, 12, "Топ фэнтези")).toBe(false);
  });
});

describe("sanitizePublicAuthorName", () => {
  it("обрезает домен у логина, похожего на email", () => {
    expect(sanitizePublicAuthorName("nazar199947@gmail.com")).toBe("nazar199947");
    expect(sanitizePublicAuthorName(" user.name@mail.ru ")).toBe("user.name");
  });

  it("не меняет обычные никнеймы", () => {
    expect(sanitizePublicAuthorName("fedora")).toBe("fedora");
    expect(sanitizePublicAuthorName("@fedor")).toBe("@fedor");
  });

  it("возвращает null для пустых значений", () => {
    expect(sanitizePublicAuthorName(null)).toBeNull();
    expect(sanitizePublicAuthorName("")).toBeNull();
  });
});

describe("buildTierListSeoTitle / Description с email-логином", () => {
  it("скрывает доменную часть email в title и description", () => {
    expect(buildTierListSeoTitle("Мой топ", "nazar199947@gmail.com", 10)).toBe(
      "Книжный тир-лист — Мой топ: 10 книг от nazar199947",
    );
    expect(buildTierListSeoDescription("Мой топ", "nazar199947@gmail.com", 10)).toBe(
      "Тир-лист «Мой топ» от пользователя nazar199947: 10 книг — визуальный рейтинг книг, созданный на BookStrata",
    );
  });
});

describe("shouldNoindexTierList — расширенные фильтры качества", () => {
  it("не блокирует по названию: короткие/цифровые/шаблонные названия с >= 5 осмысленными книгами индексируются", () => {
    expect(shouldNoindexTierList("tl-1", true, 8, "да")).toBe(false);
    expect(shouldNoindexTierList("tl-1", true, 20, "мяу")).toBe(false);
    expect(shouldNoindexTierList("tl-1", true, 19, "1747")).toBe(false);
    expect(shouldNoindexTierList("tl-1", true, 21, "2026")).toBe(false);
    expect(shouldNoindexTierList("tl-1", true, 23, "Тир-лист")).toBe(false);
    expect(shouldNoindexTierList("tl-1", true, 13, "Без названия")).toBe(false);
    expect(shouldNoindexTierList("tl-1", true, 10, "Моя библиотека (копия)")).toBe(false);
  });

  it("возвращает false для шаблонного названия независимо от описания и мыслей автора", () => {
    expect(
      shouldNoindexTierList("tl-1", true, 10, "Тир-лист", { hasDescription: true }),
    ).toBe(false);
    expect(
      shouldNoindexTierList("tl-1", true, 10, "Без названия", { hasThoughts: true }),
    ).toBe(false);
    expect(
      shouldNoindexTierList("tl-1", true, 10, "Тир-лист", { hasDescription: false, hasThoughts: false }),
    ).toBe(false);
  });

  it("возвращает false для обычных названий и >= 5 расставленных книг", () => {
    expect(
      shouldNoindexTierList("tl-1", true, 15, "Мой топ детективов"),
    ).toBe(false);
    expect(shouldNoindexTierList("tl-1", true, 8, "Прочитано")).toBe(false);
    expect(shouldNoindexTierList("tl-1", true, 8, "Интересно")).toBe(false);
    expect(shouldNoindexTierList("tl-1", true, 8, "Мои книги")).toBe(false);
    expect(shouldNoindexTierList("tl-1", true, 8, "Подборка")).toBe(false);
  });
});

describe("isTechnicalBookTitle и isMeaningfulBookForSeo", () => {
  it("распознаёт md5/hex-хэши, UUID и имена файлов изображений", () => {
    expect(isTechnicalBookTitle("f7b21e2b0a472bece4e63b3e5d4fcf8e")).toBe(true);
    expect(isTechnicalBookTitle("14055da3182a4fde2f91a5a7053f317d")).toBe(true);
    expect(isTechnicalBookTitle("image (347)")).toBe(true);
    expect(isTechnicalBookTitle("IMG_20261126_123456.jpg")).toBe(true);
    expect(isTechnicalBookTitle("Screenshot_2026-01-01.png")).toBe(true);
    expect(isTechnicalBookTitle("photo_12.webp")).toBe(true);
    expect(isTechnicalBookTitle("12345678")).toBe(true);
  });

  it("не блокирует настоящие короткие или числовые названия книг", () => {
    expect(isTechnicalBookTitle("1984")).toBe(false);
    expect(isTechnicalBookTitle("2666")).toBe(false);
    expect(isTechnicalBookTitle("451 градус по Фаренгейту")).toBe(false);
    expect(isTechnicalBookTitle("Дюна")).toBe(false);
    expect(isTechnicalBookTitle("Мы")).toBe(false);
    expect(isTechnicalBookTitle("Идиот")).toBe(false);
  });

  it("считает книгу значимой, если у неё есть автор, мысли или статус published", () => {
    expect(
      isMeaningfulBookForSeo({ title: "image (347)", author: "Неизвестен" }),
    ).toBe(false);
    expect(
      isMeaningfulBookForSeo({ title: "f7b21e2b0a472bece4e63b3e5d4fcf8e" }),
    ).toBe(false);
    expect(
      isMeaningfulBookForSeo({ title: "image (347)", author: "Джордж Оруэлл" }),
    ).toBe(true);
    expect(
      isMeaningfulBookForSeo({ title: "image (347)", thoughts: "Классная книга" }),
    ).toBe(true);
    expect(
      isMeaningfulBookForSeo({ title: "Дюна" }),
    ).toBe(true);
  });
});