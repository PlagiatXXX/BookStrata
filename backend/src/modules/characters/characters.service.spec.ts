// backend/src/modules/characters/characters.service.spec.ts
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import type { BookCharacterInput } from "./characters.schema.js";

const { mockTx, mockPrisma } = vi.hoisted(() => {
  const tx = {
    $queryRaw: vi.fn(),
    character: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    bookCharacter: {
      deleteMany: vi.fn(),
      create: vi.fn(),
      count: vi.fn(),
      updateMany: vi.fn(),
    },
    bookCharacterRelation: {
      createMany: vi.fn(),
    },
  };

  const prisma = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    character: {
      findMany: vi.fn(),
    },
    bookCharacter: {
      findMany: vi.fn(),
      count: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };

  return { mockTx: tx, mockPrisma: prisma };
});

vi.mock("../../lib/prisma.js", () => ({
  prisma: mockPrisma,
}));

import {
  getBookCharactersView,
  listUniverseSlugs,
  replaceBookCharacters,
  searchCharacters,
  transferCharactersIfCanonEmpty,
} from "./characters.service.js";

function makeInput(overrides: Partial<BookCharacterInput> = {}): BookCharacterInput {
  return {
    name: "Геральт",
    aliases: [],
    universeSlug: "the-witcher",
    role: "protagonist",
    summary: "Ведьмак-мутант, охотник на чудовищ и мастер меча из Ривии.",
    quote: null,
    traits: ["стоический"],
    relations: [],
    ...overrides,
  };
}

describe("characters.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (fn: (tx: typeof mockTx) => Promise<unknown>) => fn(mockTx),
    );
    mockTx.bookCharacter.deleteMany.mockResolvedValue({ count: 0 });
    mockTx.bookCharacter.updateMany.mockResolvedValue({ count: 0 });
    mockTx.bookCharacterRelation.createMany.mockResolvedValue({ count: 0 });
  });

  describe("getBookCharactersView", () => {
    it("возвращает отсортированных героев с relations и запрашивает только published/не-merged otherBooks со слагом", async () => {
      mockPrisma.bookCharacter.findMany.mockResolvedValue([
        {
          id: 101,
          bookId: 10,
          characterId: 1,
          role: "protagonist",
          summary: "Главный герой саги, ведьмак из Школы Волка.",
          quote: "«Зло — это зло. Меньшее, большее, среднее — всё едино.»",
          traits: ["хладнокровный", "верный"],
          sortOrder: 0,
          character: {
            id: 1,
            slug: "geralt",
            name: "Геральт",
            aliases: ["Белый Волк"],
            universeSlug: "the-witcher",
            books: [
              {
                book: {
                  id: 11,
                  slug: "mech-prednaznacheniya",
                  title: "Меч Предназначения",
                },
              },
              {
                book: {
                  id: 14,
                  slug: null,
                  title: "Неожиданно без слага",
                },
              },
            ],
          },
          relationsFrom: [
            {
              label: "наставник и друг",
              to: {
                character: {
                  id: 2,
                  name: "Лютик",
                },
              },
            },
          ],
        },
        {
          id: 102,
          bookId: 10,
          characterId: 2,
          role: "supporting",
          summary: "Странствующий бард, поэт и верный спутник ведьмака.",
          traits: ["остроумный"],
          sortOrder: 1,
          character: {
            id: 2,
            slug: "lyutik",
            name: "Лютик",
            aliases: [],
            universeSlug: "the-witcher",
            books: [],
          },
          relationsFrom: [],
        },
      ]);

      const result = await getBookCharactersView(10);

      expect(mockPrisma.bookCharacter.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { bookId: 10 },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          include: expect.objectContaining({
            character: expect.objectContaining({
              include: expect.objectContaining({
                books: expect.objectContaining({
                  where: {
                    bookId: { not: 10 },
                    book: {
                      status: "published",
                      mergedIntoId: null,
                      slug: { not: null },
                    },
                  },
                }),
              }),
            }),
          }),
        }),
      );

      expect(result).toEqual([
        {
          id: 101,
          characterId: 1,
          slug: "geralt",
          name: "Геральт",
          aliases: ["Белый Волк"],
          universeSlug: "the-witcher",
          role: "protagonist",
          summary: "Главный герой саги, ведьмак из Школы Волка.",
          quote: "«Зло — это зло. Меньшее, большее, среднее — всё едино.»",
          traits: ["хладнокровный", "верный"],
          relations: [
            {
              targetCharacterId: 2,
              targetName: "Лютик",
              label: "наставник и друг",
            },
          ],
          otherBooks: [
            {
              id: 11,
              slug: "mech-prednaznacheniya",
              title: "Меч Предназначения",
            },
          ],
        },
        {
          id: 102,
          characterId: 2,
          slug: "lyutik",
          name: "Лютик",
          aliases: [],
          universeSlug: "the-witcher",
          role: "supporting",
          summary: "Странствующий бард, поэт и верный спутник ведьмака.",
          quote: null,
          traits: ["остроумный"],
          relations: [],
          otherBooks: [],
        },
      ]);
    });

    it("возвращает пустой массив, если у книги нет персонажей", async () => {
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      const result = await getBookCharactersView(99);

      expect(result).toEqual([]);
    });
  });

  describe("quote персонажа", () => {
    it("сохраняет quote при замене списка персонажей", async () => {
      mockTx.character.findUnique.mockResolvedValue({
        id: 7,
        slug: "geralt",
        name: "Геральт",
        aliases: [],
        universeSlug: "the-witcher",
        traits: ["стоический"],
      });
      mockTx.bookCharacter.create.mockResolvedValue({
        id: 501,
        characterId: 7,
      });
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [
        makeInput({
          characterId: 7,
          quote: "«В этом клубе правда стоит дороже жизни.»",
        }),
      ]);

      expect(mockTx.bookCharacter.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          bookId: 10,
          characterId: 7,
          quote: "«В этом клубе правда стоит дороже жизни.»",
        }),
      });
    });
  });

  describe("searchCharacters", () => {
    it("возвращает [] без запроса к БД для пустой или пробельной строки", async () => {
      expect(await searchCharacters("")).toEqual([]);
      expect(await searchCharacters("   \t\n ")).toEqual([]);
      expect(mockPrisma.character.findMany).not.toHaveBeenCalled();
    });

    it('отбирает точное имя и псевдонимы до лимита: частичные совпадения не вытесняют Май', async () => {
      const people = ['Майкл', 'Майя', 'Май', 'Мария'].map((name, id) => ({ id, name,
        aliases: name === 'Мария' ? ['Май'] : [], slug: String(id), traits: [], universeSlug: null, books: [], _count: { books: 1 } }));
      mockPrisma.$queryRaw.mockResolvedValueOnce([{ id: 2 }, { id: 3 }]);
      mockPrisma.character.findMany.mockImplementationOnce(({ where, take }) =>
        people.filter(p => !where.id || where.id.in.includes(p.id)).slice(0, take));
      expect((await searchCharacters('май', 2)).map(p => p.name)).toEqual(['Май', 'Мария']);
    });

    it("возвращает найденных героев с bookCount и учитывает limit", async () => {
      mockPrisma.$queryRaw.mockResolvedValueOnce([{ id: 1 }]);
      mockPrisma.character.findMany.mockResolvedValue([
        {
          id: 1,
          slug: "geralt",
          name: "Геральт",
          aliases: ["Белый Волк", "Мясник из Блавикена"],
          universeSlug: "the-witcher",
          traits: ["стоический"],
          _count: { books: 7 },
          books: [{ book: { authorId: 7, author: 'Автор', seriesId: 8 } }],
        },
      ]);

      const result = await searchCharacters("  Геральт ", 5);

      expect(mockPrisma.character.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 5,
          where: { id: { in: [1] } },
        }),
      );

      expect(result).toEqual([
        {
          id: 1,
          slug: "geralt",
          name: "Геральт",
          aliases: ["Белый Волк", "Мясник из Блавикена"],
          universeSlug: "the-witcher",
          traits: ["стоический"],
          bookCount: 7,
          contexts: [{ authorId: 7, author: 'Автор', seriesId: 8 }],
        },
      ]);
    });

    it("клампит limit в диапазон [1, 50]", async () => {
      mockPrisma.$queryRaw.mockResolvedValue([{ id: 1 }]);
      mockPrisma.character.findMany.mockResolvedValue([]);

      await searchCharacters("Геральт", 0);
      expect(mockPrisma.character.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ take: 1 }),
      );

      await searchCharacters("Геральт", -10);
      expect(mockPrisma.character.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ take: 1 }),
      );

      await searchCharacters("Геральт", 250);
      expect(mockPrisma.character.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({ take: 50 }),
      );
    });
  });

  describe("listUniverseSlugs", () => {
    it("возвращает distinct непустые slug вселенных", async () => {
      mockPrisma.character.findMany.mockResolvedValue([
        { universeSlug: "cosmere" },
        { universeSlug: "dune" },
        { universeSlug: null },
      ]);

      await expect(listUniverseSlugs("")).resolves.toEqual(["cosmere", "dune"]);
      expect(mockPrisma.character.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          distinct: ["universeSlug"],
          where: { universeSlug: { not: null } },
        }),
      );
    });

    it("с запросом добавляет contains insensitive", async () => {
      mockPrisma.character.findMany.mockResolvedValue([{ universeSlug: "cosmere" }]);

      await listUniverseSlugs("  co ");

      expect(mockPrisma.character.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            universeSlug: { not: null, contains: "co", mode: "insensitive" },
          },
        }),
      );
    });
  });

  describe("replaceBookCharacters", () => {
    it('проверяет появившийся черновик под блокировкой до удаления связей', async () => {
      mockTx.$queryRaw.mockResolvedValueOnce([{ id: 10 }]).mockResolvedValueOnce([{ id: 10 }]);
      await expect(replaceBookCharacters(10, [])).rejects.toThrow(/редактор/);
      expect(mockTx.bookCharacter.deleteMany).not.toHaveBeenCalled();
    });
    it("удаляет старых персонажей книги и при пустом списке возвращает []", async () => {
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      const result = await replaceBookCharacters(10, []);

      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
      expect(mockTx.bookCharacter.deleteMany).toHaveBeenCalledWith({
        where: { bookId: 10 },
      });
      expect(mockTx.bookCharacter.create).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it("переиспользует Character только по characterId с мержем aliases, создаёт нового без ID", async () => {
      mockTx.character.findUnique.mockImplementation(
        async (args: { where: { id?: number; slug?: string } }) => {
          if (args.where.id === 1) {
            return {
              id: 1,
              slug: "geralt",
              name: "Геральт",
              aliases: ["Белый Волк"],
              universeSlug: "the-witcher",
              traits: ["стойкий"],
            };
          }
          if (args.where.id === 2) {
            return {
              id: 2,
              slug: "jennifer",
              name: "Йеннифэр",
              aliases: ["Йен"],
              universeSlug: null,
              traits: [],
            };
          }
          if (args.where.slug === "lyutik") {
            return { id: 999 };
          }
          if (args.where.slug === "lyutik-2") {
            return null;
          }
          return null;
        },
      );

      mockTx.character.update.mockImplementation(
        async (args: { where: { id: number }; data: Record<string, unknown> }) => ({
          id: args.where.id,
          slug: args.where.id === 1 ? "geralt" : "jennifer",
          name: args.where.id === 1 ? "Геральт" : "Йеннифэр",
          aliases: args.data.aliases ?? [],
          universeSlug: args.data.universeSlug ?? null,
          traits: args.data.traits ?? [],
        }),
      );

      mockTx.character.create.mockResolvedValue({
        id: 3,
        slug: "lyutik-2",
        name: "Лютик",
        aliases: ["Юлиан Альфред Панкрац"],
        universeSlug: "the-witcher",
        traits: ["болтливый"],
      });

      mockTx.bookCharacter.create
        .mockResolvedValueOnce({ id: 201, characterId: 1 })
        .mockResolvedValueOnce({ id: 202, characterId: 2 })
        .mockResolvedValueOnce({ id: 203, characterId: 3 });

      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [
        makeInput({
          characterId: 1,
          name: "Геральт",
          aliases: ["белый волк", "Мясник из Блавикена"],
          traits: ["стойкий", "одиночка"],
          relations: [{ targetName: "Йеннифэр", label: "возлюбленная" }],
        }),
        makeInput({
          characterId: 2,
          name: "йеннифэр",
          aliases: ["Чародейка из Венгерберга"],
          universeSlug: "the-witcher",
          role: "supporting",
          summary: "Могущественная чародейка из Венгерберга с железной волей.",
          traits: ["решительная"],
          relations: [{ targetName: "Геральт", label: "возлюбленный" }],
        }),
        makeInput({
          name: "Лютик",
          aliases: ["Юлиан Альфред Панкрац"],
          role: "supporting",
          summary: "Талантливый поэт, бард и лучший друг ведьмака Геральта.",
          traits: ["болтливый"],
          relations: [],
        }),
      ]);

      expect(mockTx.character.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          aliases: ["Белый Волк", "Мясник из Блавикена"],
          universeSlug: "the-witcher",
          traits: ["стойкий", "одиночка"],
        },
      });

      expect(mockTx.character.findFirst).not.toHaveBeenCalled();
      expect(mockTx.character.update).toHaveBeenCalledWith({
        where: { id: 2 },
        data: {
          aliases: ["Йен", "Чародейка из Венгерберга"],
          universeSlug: "the-witcher",
          traits: ["решительная"],
        },
      });

      expect(mockTx.character.create).toHaveBeenCalledWith({
        data: {
          name: "Лютик",
          slug: "lyutik-2",
          aliases: ["Юлиан Альфред Панкрац"],
          universeSlug: "the-witcher",
          traits: ["болтливый"],
        },
      });

      expect(mockTx.bookCharacterRelation.createMany).toHaveBeenCalledWith({
        data: [
          { fromId: 201, toId: 202, label: "возлюбленная" },
          { fromId: 202, toId: 201, label: "возлюбленный" },
        ],
        skipDuplicates: true,
      });
    });

    it.each([{ aliases: ['Май'] }, { aliases: [] }])('сохраняет выбранный псевдоним только в этой книге, не меняя каталог ($aliases)', async ({ aliases }) => {
      const person = { id: 42, slug: 'michael', name: 'Майкл', aliases, traits: [], universeSlug: 'night' };
      mockTx.character.findUnique.mockResolvedValue(person);
      mockTx.character.update.mockResolvedValue(person);
      mockTx.bookCharacter.create.mockResolvedValue({ id: 51, characterId: 42 });
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);
      await replaceBookCharacters(10, [makeInput({ characterId: 42, name: 'Май', aliases: ['М.'], universeSlug: 'other' })]);
      expect(mockTx.bookCharacter.create).toHaveBeenCalledWith({ data: expect.objectContaining({
        bookId: 10, characterId: 42, displayName: 'Май', publicAliases: ['М.'],
      }) });
      expect(mockTx.character.update).not.toHaveBeenCalled();
    });

    it("без characterId не привязывает по имени — создаёт нового героя", async () => {
      mockTx.character.findFirst.mockResolvedValue({
        id: 2,
        slug: "jennifer",
        name: "Йеннифэр",
        aliases: [],
        universeSlug: null,
        traits: [],
      });
      mockTx.character.findUnique.mockResolvedValue(null);
      mockTx.character.create.mockResolvedValue({
        id: 55,
        slug: "jennifer",
        name: "Йеннифэр",
        aliases: [],
        universeSlug: null,
        traits: [],
      });
      mockTx.bookCharacter.create.mockResolvedValue({ id: 201, characterId: 55 });
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [makeInput({ name: "Йеннифэр" })]);

      expect(mockTx.character.findFirst).not.toHaveBeenCalled();
      expect(mockTx.character.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ name: "Йеннифэр" }),
        }),
      );
    });

    it("characterId: null явно создаёт нового героя, даже если имя совпадает", async () => {
      mockTx.character.findFirst.mockResolvedValue({
        id: 2,
        slug: "jennifer",
        name: "Йеннифэр",
        aliases: [],
        universeSlug: null,
        traits: [],
      });
      mockTx.character.findUnique.mockResolvedValue(null);
      mockTx.character.create.mockResolvedValue({
        id: 56,
        slug: "jennifer",
        name: "Йеннифэр",
        aliases: [],
        universeSlug: null,
        traits: [],
      });
      mockTx.bookCharacter.create.mockResolvedValue({ id: 202, characterId: 56 });
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [
        makeInput({ characterId: null, name: "Йеннифэр" }),
      ]);

      expect(mockTx.character.findFirst).not.toHaveBeenCalled();
      expect(mockTx.character.create).toHaveBeenCalled();
      expect(mockTx.character.update).not.toHaveBeenCalled();
    });

    it("не вызывает tx.character.update, если aliases, traits и universeSlug не изменились", async () => {
      mockTx.character.findUnique.mockResolvedValue({
        id: 1,
        slug: "geralt",
        name: "Геральт",
        aliases: ["Белый Волк"],
        universeSlug: "the-witcher",
        traits: ["стоический"],
      });
      mockTx.bookCharacter.create.mockResolvedValue({ id: 201, characterId: 1 });
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [
        makeInput({
          characterId: 1,
          name: "Геральт",
          aliases: ["белый волк"],
          universeSlug: "the-witcher",
          traits: ["СТОИЧЕСКИЙ"],
        }),
      ]);

      expect(mockTx.character.update).not.toHaveBeenCalled();
      expect(mockTx.bookCharacter.create).toHaveBeenCalledTimes(1);
    });

    it("перезаписывает universeSlug существующего персонажа значением из формы (исправление ошибочного слага)", async () => {
      mockTx.character.findUnique.mockResolvedValue({
        id: 1,
        slug: "geralt",
        name: "Геральт",
        aliases: ["Белый Волк"],
        universeSlug: "staryj-nepravilnyj-slug",
        traits: ["стоический"],
      });
      mockTx.character.update.mockImplementation(
        async (args: { where: { id: number }; data: Record<string, unknown> }) => ({
          id: args.where.id,
          slug: "geralt",
          name: "Геральт",
          aliases: args.data.aliases ?? [],
          universeSlug: args.data.universeSlug ?? null,
          traits: args.data.traits ?? [],
        }),
      );
      mockTx.bookCharacter.create.mockResolvedValue({ id: 201, characterId: 1 });
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [
        makeInput({
          characterId: 1,
          name: "Геральт",
          aliases: ["Белый Волк"],
          universeSlug: "pravilnyj-slug",
          traits: ["стоический"],
        }),
      ]);

      expect(mockTx.character.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: expect.objectContaining({ universeSlug: "pravilnyj-slug" }),
      });
    });

    it("очищает universeSlug существующего персонажа, если в форме передан null", async () => {
      mockTx.character.findUnique.mockResolvedValue({
        id: 1,
        slug: "geralt",
        name: "Геральт",
        aliases: ["Белый Волк"],
        universeSlug: "staryj-slug",
        traits: ["стоический"],
      });
      mockTx.character.update.mockImplementation(
        async (args: { where: { id: number }; data: Record<string, unknown> }) => ({
          id: args.where.id,
          slug: "geralt",
          name: "Геральт",
          aliases: args.data.aliases ?? [],
          universeSlug: args.data.universeSlug ?? null,
          traits: args.data.traits ?? [],
        }),
      );
      mockTx.bookCharacter.create.mockResolvedValue({ id: 201, characterId: 1 });
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [
        makeInput({
          characterId: 1,
          name: "Геральт",
          aliases: ["Белый Волк"],
          universeSlug: null,
          traits: ["стоический"],
        }),
      ]);

      expect(mockTx.character.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: expect.objectContaining({ universeSlug: null }),
      });
    });

    it("использует фоллбэк slug 'character' при пустом slugify и разрешает коллизию двух слагов в одной транзакции", async () => {
      const createdBySlug = new Map<string, { id: number; slug: string; name: string }>();
      let nextCharId = 10;

      mockTx.character.findUnique.mockImplementation(
        async (args: { where: { slug?: string } }) => {
          if (args.where.slug && createdBySlug.has(args.where.slug)) {
            return { id: createdBySlug.get(args.where.slug)!.id };
          }
          return null;
        },
      );
      mockTx.character.findFirst.mockResolvedValue(null);
      mockTx.character.create.mockImplementation(
        async (args: { data: { name: string; slug: string; aliases: string[]; universeSlug: string | null; traits: string[] } }) => {
          const created = {
            id: nextCharId++,
            ...args.data,
          };
          createdBySlug.set(created.slug, created);
          return created;
        },
      );
      mockTx.bookCharacter.create
        .mockResolvedValueOnce({ id: 301, characterId: 10 })
        .mockResolvedValueOnce({ id: 302, characterId: 11 });
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [
        makeInput({ name: "???" }),
        makeInput({ name: "!!!" }),
      ]);

      expect(mockTx.character.create).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ data: expect.objectContaining({ slug: "character" }) }),
      );
      expect(mockTx.character.create).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ data: expect.objectContaining({ slug: "character-2" }) }),
      );
    });

    it("проверяет fallback slug с timestamp через findUnique, если все 20 попыток заняты", async () => {
      const checkedSlugs: string[] = [];
      mockTx.character.findFirst.mockResolvedValue(null);
      mockTx.character.findUnique.mockImplementation(
        async (args: { where: { slug?: string } }) => {
          const slug = args.where.slug ?? "";
          checkedSlugs.push(slug);
          // Первые 20 попыток заняты (geralt, geralt-2 .. geralt-20)
          if (slug === "geralt" || /^geralt-(?:[2-9]|1\d|20)$/.test(slug)) {
            return { id: 999 };
          }
          return null;
        },
      );
      mockTx.character.create.mockImplementation(
        async (args: { data: { slug: string; name: string; aliases: string[]; universeSlug: string | null; traits: string[] } }) => ({
          id: 50,
          ...args.data,
        }),
      );
      mockTx.bookCharacter.create.mockResolvedValue({ id: 501, characterId: 50 });
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [makeInput({ name: "Геральт" })]);

      expect(checkedSlugs.length).toBe(21);
      const fallbackSlug = checkedSlugs[20];
      expect(fallbackSlug).toMatch(/^geralt-[0-9a-z]+$/);
      expect(mockTx.character.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ slug: fallbackSlug }),
        }),
      );
    });

    it("ограничивает рост aliases и traits до 20 элементов при мерже", async () => {
      const existingAliases = Array.from({ length: 18 }, (_, i) => `Alias ${i + 1}`);
      const incomingAliases = ["Alias 19", "Alias 20", "Alias 21", "Alias 22"];
      const existingTraits = Array.from({ length: 19 }, (_, i) => `Trait ${i + 1}`);
      const incomingTraits = ["Trait 20", "Trait 21"];

      mockTx.character.findUnique.mockResolvedValue({
        id: 1,
        slug: "geralt",
        name: "Геральт",
        aliases: existingAliases,
        universeSlug: "the-witcher",
        traits: existingTraits,
      });
      mockTx.character.update.mockImplementation(
        async (args: { data: Record<string, unknown> }) => ({
          id: 1,
          slug: "geralt",
          name: "Геральт",
          ...args.data,
        }),
      );
      mockTx.bookCharacter.create.mockResolvedValue({ id: 201, characterId: 1 });
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [
        makeInput({
          characterId: 1,
          aliases: incomingAliases,
          traits: incomingTraits,
        }),
      ]);

      expect(mockTx.character.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          aliases: [...existingAliases, "Alias 19", "Alias 20"],
          universeSlug: "the-witcher",
          traits: [...existingTraits, "Trait 20"],
        },
      });
    });

    it('для связи предпочитает имя в этом томе каталожному имени другого героя', async () => {
      const people = [
        { id: 42, name: 'Майкл', aliases: ['Май'] },
        { id: 43, name: 'Майкл', aliases: [] },
        { id: 44, name: 'Иван', aliases: [] },
      ];
      for (const person of people) {
        mockTx.character.findUnique.mockResolvedValueOnce({ ...person, traits: [], universeSlug: null });
        mockTx.bookCharacter.create.mockResolvedValueOnce({ id: 100 + person.id, characterId: person.id });
      }
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);
      await replaceBookCharacters(10, people.map(({ id, name }) => makeInput({
        characterId: id, name: id === 42 ? 'Май' : name, aliases: [], traits: [], universeSlug: null,
        relations: id === 44 ? [{ targetName: 'Майкл', label: 'брат' }, { targetName: 'Май', label: 'друг' }] : [],
      })));
      expect(mockTx.bookCharacterRelation.createMany).toHaveBeenCalledWith({
        data: [{ fromId: 144, toId: 143, label: 'брат' }, { fromId: 144, toId: 142, label: 'друг' }],
        skipDuplicates: true,
      });
    });

    it("фильтрует самоссылки, несуществующие цели, пробельные label и дубли одинаковых связей", async () => {
      mockTx.character.findUnique.mockResolvedValue(null);
      mockTx.character.findFirst.mockResolvedValue(null);
      mockTx.character.create
        .mockResolvedValueOnce({
          id: 1,
          slug: "geralt",
          name: "Геральт",
          aliases: ["Белый Волк"],
          universeSlug: null,
          traits: [],
        })
        .mockResolvedValueOnce({
          id: 2,
          slug: "lyutik",
          name: "Лютик",
          aliases: [],
          universeSlug: null,
          traits: [],
        });

      mockTx.bookCharacter.create
        .mockResolvedValueOnce({ id: 301, characterId: 1 })
        .mockResolvedValueOnce({ id: 302, characterId: 2 });

      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [
        makeInput({
          name: "Геральт",
          aliases: ["Белый Волк"],
          relations: [
            { targetName: "Геральт", label: "сам себе враг" },
            { targetName: "белый волк", label: "альтер-эго" },
            { targetName: "Цири", label: "подопечная" },
            { targetName: "Лютик", label: "   " },
            { targetName: "лютик", label: "друг" },
            { targetName: "Лютик", label: "друг" },
          ],
        }),
        makeInput({
          name: "Лютик",
          role: "supporting",
          summary: "Странствующий поэт, бард и верный спутник Геральта.",
          relations: [],
        }),
      ]);

      expect(mockTx.bookCharacterRelation.createMany).toHaveBeenCalledTimes(1);
      expect(mockTx.bookCharacterRelation.createMany).toHaveBeenCalledWith({
        data: [{ fromId: 301, toId: 302, label: "друг" }],
        skipDuplicates: true,
      });
    });

    it("дедуплицирует повторно переданный characterId и не пересчитывает sortOrder с пропусками", async () => {
      mockTx.character.findUnique.mockImplementation(
        async (args: { where: { id?: number } }) => {
          if (args.where.id === 5) {
            return {
              id: 5,
              slug: "geralt",
              name: "Геральт",
              aliases: [],
              universeSlug: null,
              traits: [],
            };
          }
          if (args.where.id === 6) {
            return {
              id: 6,
              slug: "lyutik",
              name: "Лютик",
              aliases: [],
              universeSlug: null,
              traits: [],
            };
          }
          return null;
        },
      );
      mockTx.bookCharacter.create
        .mockResolvedValueOnce({ id: 401, characterId: 5 })
        .mockResolvedValueOnce({ id: 402, characterId: 6 });
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [
        makeInput({ characterId: 5, name: "Геральт", universeSlug: null, traits: [] }),
        makeInput({
          characterId: 5,
          name: "Геральт дубль",
          aliases: ["Новое прозвище"],
          universeSlug: null,
          traits: [],
        }),
        makeInput({
          characterId: 6,
          name: "Лютик",
          role: "supporting",
          universeSlug: null,
          traits: [],
        }),
      ]);

      expect(mockTx.character.update).not.toHaveBeenCalled();
      expect(mockTx.bookCharacter.create).toHaveBeenCalledTimes(2);
      expect(mockTx.bookCharacter.create).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          data: expect.objectContaining({ characterId: 5, sortOrder: 0 }),
        }),
      );
      expect(mockTx.bookCharacter.create).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          data: expect.objectContaining({ characterId: 6, sortOrder: 1 }),
        }),
      );
    });

    it("пропускает второй элемент с тем же characterId, не создавая дубль связи", async () => {
      mockTx.character.findUnique.mockResolvedValue({
        id: 7,
        slug: "geralt",
        name: "Геральт",
        aliases: [],
        universeSlug: "the-witcher",
        traits: ["стоический"],
      });
      mockTx.character.update.mockResolvedValue({
        id: 7,
        slug: "geralt",
        name: "Геральт",
        aliases: ["Лишний алиас"],
        universeSlug: "the-witcher",
        traits: ["стоический"],
      });
      mockTx.bookCharacter.create.mockResolvedValue({ id: 401, characterId: 7 });
      mockPrisma.bookCharacter.findMany.mockResolvedValue([]);

      await replaceBookCharacters(10, [
        makeInput({ characterId: 7, name: "Геральт", aliases: ["Белый Волк"] }),
        makeInput({ characterId: 7, name: "Геральт", aliases: ["Лишний алиас"] }),
      ]);

      expect(mockTx.bookCharacter.create).toHaveBeenCalledTimes(1);
      expect(mockTx.character.update).toHaveBeenCalledTimes(1);
      expect(mockTx.character.update).toHaveBeenCalledWith({
        where: { id: 7 },
        data: expect.objectContaining({ aliases: ["Белый Волк"] }),
      });
    });
  });

  describe("transferCharactersIfCanonEmpty", () => {
    it("удаляет связи дубля, если у канона уже есть персонажи", async () => {
      mockTx.bookCharacter.count.mockResolvedValueOnce(3);

      await transferCharactersIfCanonEmpty(20, 10);

      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
      expect(mockTx.bookCharacter.count).toHaveBeenCalledTimes(1);
      expect(mockTx.bookCharacter.count).toHaveBeenCalledWith({
        where: { bookId: 10 },
      });
      expect(mockTx.bookCharacter.updateMany).not.toHaveBeenCalled();
      expect(mockTx.bookCharacter.deleteMany).toHaveBeenCalledWith({
        where: { bookId: 20 },
      });
    });

    it("переносит персонажей дубля на канон одним updateMany, если у канона 0 персонажей", async () => {
      mockTx.bookCharacter.count.mockResolvedValueOnce(0);
      mockTx.bookCharacter.updateMany.mockResolvedValue({ count: 4 });

      await transferCharactersIfCanonEmpty(20, 10);

      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
      expect(mockTx.bookCharacter.count).toHaveBeenCalledTimes(1);
      expect(mockTx.bookCharacter.updateMany).toHaveBeenCalledWith({
        where: { bookId: 20 },
        data: { bookId: 10 },
      });
      expect(mockTx.bookCharacter.deleteMany).not.toHaveBeenCalled();
    });

    it("использует переданный tx без создания вложенной транзакции", async () => {
      const externalTx = {
        bookCharacter: {
          count: vi.fn().mockResolvedValueOnce(0),
          updateMany: vi.fn().mockResolvedValue({ count: 2 }),
          deleteMany: vi.fn(),
        },
      } as unknown as Prisma.TransactionClient;

      await transferCharactersIfCanonEmpty(20, 10, externalTx);

      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
      expect(externalTx.bookCharacter.count).toHaveBeenCalledWith({
        where: { bookId: 10 },
      });
      expect(externalTx.bookCharacter.updateMany).toHaveBeenCalledWith({
        where: { bookId: 20 },
        data: { bookId: 10 },
      });
    });

    it("ничего не делает, если dupBookId === canonBookId", async () => {
      await transferCharactersIfCanonEmpty(10, 10);

      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
      expect(mockTx.bookCharacter.count).not.toHaveBeenCalled();
      expect(mockTx.bookCharacter.updateMany).not.toHaveBeenCalled();
      expect(mockTx.bookCharacter.deleteMany).not.toHaveBeenCalled();
    });
  });
});
