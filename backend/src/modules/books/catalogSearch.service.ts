import { prisma } from "../../lib/prisma.js";
import { createLogger } from "../../lib/logger.js";
import { Prisma } from "@prisma/client";
import { tokenizeQuery } from "./searchQuery.js";

const logger = createLogger("CatalogSearch", { color: "cyan" });

export interface CatalogBook {
  id: number;
  title: string;
  author: string | null;
  slug: string | null;
  coverImageUrl: string;
  rating: number | null;
}

/**
 * Публичный поиск по каталогу книг.
 * Поиск по title/author с нормализацией ё→е.
 *
 * Запрос ищется по каждому значимому слову отдельно (AND по словам),
 * поэтому «уоллес белая полоса» находит книгу, где автор и название
 * распределены по разным полям.
 *
 * Сортировка по релевантности:
 * 0 — точное совпадение названия
 * 1 — название начинается с запроса (подстрока)
 * 2 — название содержит запрос (подстрока)
 * 3 — все слова запроса есть в названии
 * 4 — все слова запроса есть в названии и/или авторе
 * 5 — автор начинается с запроса (подстрока)
 * 6 — автор содержит запрос (подстрока)
 * 7 — буквы запроса идут по порядку с начала названия (regex ^d.*k, только для коротких запросов)
 * 8 — то же для автора
 */
export async function searchCatalogBooks(
  query: string,
  limit = 10,
): Promise<CatalogBook[]> {
  const q = query.trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
  const safeLimit = Math.min(Math.max(limit, 1), 20);

  if (!q || q.length < 2) return [];

  const tokens = tokenizeQuery(q);

  // Построение regex-паттерна: каждая буква через .*
  // "дк" → "д.*к", "гарри" → "г.*а.*р.*р.*и"
  // Якорь ^ — буквы должны идти строго с начала названия/автора.
  // Только для коротких запросов: на длинных паттерн даёт случайный мусор.
  const seqPattern =
    q.length <= 3
      ? `^${q.split("").map((c) => escapeRegex(c)).join(".*")}`
      : null;

  const titleNorm = Prisma.sql`lower(replace(b.title, 'ё', 'е'))`;
  const variants = Prisma.sql`replace(lower(array_to_string(b.search_titles, ' ')), 'ё', 'е')`;
  const authorNorm = Prisma.sql`lower(replace(coalesce(b.author, ''), 'ё', 'е'))`;

  // AND по словам: каждое слово должно встретиться в названии или авторе
  const tokenConditions = tokens.map(
    (token) =>
      Prisma.sql`(${titleNorm} LIKE ${`%${token}%`} OR ${variants} LIKE ${`%${token}%`} OR ${authorNorm} LIKE ${`%${token}%`})`,
  );
  const tokensMatch =
    tokenConditions.length > 0
      ? Prisma.join(tokenConditions, " AND ")
      : Prisma.sql`FALSE`;

  // Все слова в названии — для ранжирования выше, чем «слова в разных полях»
  const titleTokenConditions = tokens.map(
    (token) => Prisma.sql`${titleNorm} LIKE ${`%${token}%`}`,
  );
  const allTokensInTitle =
    tokens.length > 1
      ? Prisma.join(titleTokenConditions, " AND ")
      : Prisma.sql`FALSE`;

  const seqMatch = seqPattern
    ? Prisma.sql`OR ${titleNorm} ~ ${seqPattern} OR ${authorNorm} ~ ${seqPattern}`
    : Prisma.empty;

  const seqRank = seqPattern
    ? Prisma.sql`WHEN ${titleNorm} ~ ${seqPattern} THEN 7 WHEN ${authorNorm} ~ ${seqPattern} THEN 8`
    : Prisma.empty;

  try {
    const rows = await prisma.$queryRaw<
      Array<{
        id: number;
        title: string;
        author: string | null;
        slug: string | null;
        cover_image_url: string;
        rating: number | null;
      }>
    >(Prisma.sql`
      SELECT b.id, b.title, b.author, b.slug, b.cover_image_url, b.rating
      FROM "Book" b
      WHERE b.status = 'published'
        AND (
          ${titleNorm} LIKE ${`%${q}%`}
          OR ${variants} LIKE ${`%${q}%`}
          OR ${authorNorm} LIKE ${`%${q}%`}
          OR (${tokensMatch})
          ${seqMatch}
        )
      ORDER BY CASE
          WHEN ${titleNorm} = ${q} THEN 0
          WHEN ${titleNorm} LIKE ${`${q}%`} THEN 1
          WHEN ${titleNorm} LIKE ${`%${q}%`} THEN 2
          WHEN (${allTokensInTitle}) THEN 3
          WHEN (${tokensMatch}) THEN 4
          WHEN ${authorNorm} LIKE ${`${q}%`} THEN 5
          WHEN ${authorNorm} LIKE ${`%${q}%`} THEN 6
          ${seqRank}
          ELSE 9
        END, b.title ASC
      LIMIT ${safeLimit}
    `);

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      author: r.author,
      slug: r.slug,
      coverImageUrl: r.cover_image_url,
      rating: r.rating,
    }));
  } catch (error) {
    logger.error(error as Error, { query, limit: safeLimit });
    return [];
  }
}

/** Экранирование спецсимволов regex */
function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
