import type { EditorialChanges } from "./adminBooksApi";

export interface EditorCopy extends EditorialChanges {
  adminId: number;
  bookId: number;
  copyId: string;
  savedAt: number;
}

const storeName = "copies";
// Все операции одного окна идут в порядке вызова, включая очистку при logout.
let queue = Promise.resolve();

function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const result = queue.then(() => new Promise<T>((resolve, reject) => {
    const request = indexedDB.open("bookstrata-editorial-v1", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, { keyPath: ["adminId", "bookId", "copyId"] });
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Хранилище заблокировано"));
    request.onsuccess = () => {
      const db = request.result;
      try {
        const tx = db.transaction(storeName, mode);
        const operation = run(tx.objectStore(storeName));
        tx.oncomplete = () => resolve(operation.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  }));
  queue = result.then(() => undefined, () => undefined);
  return result;
}

export async function readEditorCopies(adminId: number, bookId: number) {
  const copies = await transaction<EditorCopy[]>("readonly", store =>
    store.getAll(IDBKeyRange.bound([adminId, bookId], [adminId, bookId, []])));
  return copies.sort((a, b) => b.savedAt - a.savedAt);
}

export async function readEditorCopy(adminId: number, bookId: number) {
  return (await readEditorCopies(adminId, bookId))[0];
}

// Если исходная вкладка продолжила работу, не удаляем её более свежую копию.
function consume(store: IDBObjectStore, source: EditorCopy) {
  const key = [source.adminId, source.bookId, source.copyId];
  const request = store.get(key);
  request.onsuccess = () => {
    if (request.result?.savedAt === source.savedAt) store.delete(key);
  };
  return request;
}

export function writeEditorCopy(adminId: number, bookId: number, changes: EditorialChanges, copyId: string = crypto.randomUUID(), source?: EditorCopy) {
  const copy: EditorCopy = { ...changes, adminId, bookId, copyId, savedAt: Date.now() };
  return transaction("readwrite", store => {
    if (source && source.copyId !== copyId) consume(store, source);
    return store.put(copy);
  });
}

export function discardEditorCopy(source: EditorCopy) {
  return transaction("readwrite", store => consume(store, source));
}

export function clearEditorCopies(adminId: number, bookId?: number, copyId?: string) {
  return transaction("readwrite", store => {
    if (bookId !== undefined && copyId !== undefined) return store.delete([adminId, bookId, copyId]);
    const prefix = bookId === undefined ? [adminId] : [adminId, bookId];
    return store.delete(IDBKeyRange.bound(prefix, [...prefix, []]));
  });
}
