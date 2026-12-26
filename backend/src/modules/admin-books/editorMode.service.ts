import { config } from '../../config/env.js';
import { ConflictError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';

const settingId = 1;

// Явное значение в окружении закрепляет режим до снятия блокировки на сервере.
// Читаем БД при каждом запросе, чтобы уже открытые вкладки тоже соблюдали выбор.
export async function getBookEditorMode() {
  if (config.BOOK_EDITORIAL_ENABLED !== undefined) {
    return { editorialEnabled: config.BOOK_EDITORIAL_ENABLED, editorialLocked: true };
  }
  const saved = await prisma.bookEditorSetting.findUnique({ where: { id: settingId } });
  return {
    editorialEnabled: saved?.enabled ?? (config.NODE_ENV !== 'production'),
    editorialLocked: false,
  };
}

export async function setBookEditorMode(enabled: boolean) {
  if (config.BOOK_EDITORIAL_ENABLED !== undefined) {
    throw new ConflictError('Режим редактора задан на сервере.');
  }
  const saved = await prisma.bookEditorSetting.upsert({
    where: { id: settingId },
    create: { id: settingId, enabled },
    update: { enabled },
  });
  return { editorialEnabled: saved.enabled, editorialLocked: false };
}
