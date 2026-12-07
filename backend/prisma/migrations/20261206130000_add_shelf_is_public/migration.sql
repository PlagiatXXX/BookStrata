-- Публичная полка пользователя: по умолчанию открыта всем,
-- владелец может закрыть доступ к /users/:username/shelf
ALTER TABLE "User" ADD COLUMN "shelf_is_public" BOOLEAN NOT NULL DEFAULT true;
