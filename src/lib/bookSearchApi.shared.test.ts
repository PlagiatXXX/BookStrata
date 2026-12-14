import { describe, expect, it, vi } from 'vitest';
import { apiClient } from './api-client';
import { addBookFromGoogleBooks, batchAddBooksFromSearch } from './bookSearchApi';

vi.mock('./api-client', () => ({ apiClient: { post: vi.fn() } }));

describe('Идентификатор издания при добавлении из поиска', () => {
  it('возвращает null при повторном добавлении', async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({ book: null });
    expect(await addBookFromGoogleBooks('list', {
      title: 'Книга', author: 'Автор', openLibraryKey: 'key', coverUrl: '/cover', coverUrlLarge: null,
    })).toBeNull();
  });
  it('одиночный выбор и пакетная отправка передают одну и ту же пару источника и ID', async () => {
    const book = {
      title: 'Книга', author: 'Автор', coverUrl: null, coverUrlLarge: null,
      openLibraryKey: 'display-key', externalId: 'OL123M', source: 'open_library' as const,
    };
    vi.mocked(apiClient.post).mockResolvedValue({ book: { id: 5 }, results: [] });
    await addBookFromGoogleBooks('list', book);
    await batchAddBooksFromSearch('list', [book]);
    const edition = expect.objectContaining({ source: 'open_library', externalId: 'OL123M' });
    expect(apiClient.post).toHaveBeenCalledWith('/tier-lists/list/books/search', edition);
    expect(apiClient.post).toHaveBeenCalledWith('/tier-lists/list/books', { books: [edition] });
  });
});
