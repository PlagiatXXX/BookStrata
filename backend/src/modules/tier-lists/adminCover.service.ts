import sharp from 'sharp';
import { ConflictError, NotFoundError, ValidationError } from '../../lib/errors.js';
import { assertImageAllowed } from '../../lib/nsfw-check.js';
import { deleteIfOrphaned } from '../../lib/storage/file-cleanup.js';
import { uploadBase64 } from '../../lib/upload.js';
import { validateImageSize } from '../../lib/validators.js';
import type { AdminBookCoverInput } from './tierList.schema.js';
import { getTierListWhereClause, prisma } from './tierList.utils.js';

const conflictMessage = 'Обложка уже изменилась. Откройте книгу заново и проверьте текущую обложку.';

export async function replacePlacementCover({ params, body }: AdminBookCoverInput) {
  const { bookId, id } = params;
  const { coverImageUrl, expectedCoverImageUrl } = body;
  const sizeError = validateImageSize(coverImageUrl);
  if (sizeError) throw new ValidationError(sizeError);

  const placement = await prisma.bookPlacement.findFirst({
    where: { bookId, tierList: getTierListWhereClause(id) },
    select: { tierListId: true, coverImageUrl: true },
  });
  if (!placement) throw new NotFoundError('В этом тир-листе нет такой книги');
  if (placement.coverImageUrl !== expectedCoverImageUrl) throw new ConflictError(conflictMessage);

  // Хранилище может сохранить исходные байты при ошибке конвертации. Проверяем сам файл, а не только MIME.
  const buffer = Buffer.from(coverImageUrl.slice(coverImageUrl.indexOf(',') + 1), 'base64');
  const meta = await sharp(buffer).metadata().catch(() => null);
  if (!meta || !['jpeg', 'png', 'webp', 'gif', 'heif'].includes(meta.format)) {
    throw new ValidationError('Не удалось прочитать изображение');
  }
  const rejected = await assertImageAllowed(coverImageUrl);
  if (rejected) throw new ValidationError(rejected);

  const { tierListId } = placement;
  const { url } = await uploadBase64(coverImageUrl, 'tiermaker-pro/book-covers', 640);
  try {
    // Составной ключ ограничивает UPDATE одним вхождением. Условие по старому URL защищает правки во время загрузки.
    const result = await prisma.bookPlacement.updateMany({
      where: { tierListId, bookId, coverImageUrl: expectedCoverImageUrl },
      data: { coverImageUrl: url },
    });
    if (result.count !== 1) throw new ConflictError(conflictMessage);
  } catch (error) {
    await deleteIfOrphaned(url);
    throw error;
  }
  await deleteIfOrphaned(placement.coverImageUrl);
  return { tierListId, coverImageUrl: url };
}
