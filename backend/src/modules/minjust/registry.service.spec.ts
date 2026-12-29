import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../../lib/prisma.js';
import { decideRegistryMatch, getRegistrySummary, importRegistry, listRegistryMatches, RegistryConflictError, syncPendingBooks } from './registry.service.js';
import { RegistryInputError } from './registryCsv.js';

vi.mock('../../lib/prisma.js', () => ({ prisma: { $transaction: vi.fn() } }));

const material = 'Книга «Далёкий остров», автор Павел Озеров';
const book = {id: 5, title:'Далекий остров', author:'Павел Озеров', mergedIntoId:null};
const records = Array.from({length: 5100}, (_, i) => ({number:i + 1, material: i ? 'Текст' : material}));
function csv(data = records) {
  return Buffer.from('#;Материал;Дата включения\n' + data.map(r => `${r.number};${r.material};`).join('\n'));
}
const tx = {
  $queryRaw: vi.fn(),
  registryRecord: { findMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() },
  registryImport: { create: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn() },
  registryMatch: { findMany: vi.fn(), count: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn(), updateMany: vi.fn() },
  registryPending: { findMany: vi.fn(), deleteMany: vi.fn() },
  book: { findMany: vi.fn() },
};
const now = new Date('2026-11-01T08:00:00Z');
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(prisma.$transaction).mockImplementation(async run => run(tx as never));
  tx.$queryRaw.mockResolvedValue([{ locked:true }]);
  tx.book.findMany.mockResolvedValue([book]);
  tx.registryRecord.findMany.mockResolvedValue(records);
  tx.registryMatch.findMany.mockResolvedValue([]);
  tx.registryImport.create.mockImplementation(({data}) => ({...data,id:21, importedAt:now}));
  tx.registryImport.findMany.mockResolvedValue([]);
  tx.registryPending.findMany.mockResolvedValue([{bookId: 5}]);
});

describe('загрузка реестра', () => {
  it('обновляет только изменённые записи, проверяет каталог и оставляет последние 10 сводок', async () => {
    tx.registryRecord.findMany.mockResolvedValue([...records.slice(0,-1), {number:6100, material:'Текст'}]);
    tx.registryImport.findMany.mockResolvedValue([{id:11}]);
    const result = await importRegistry(csv([{...records[0]!,material:material + '.'}, ...records.slice(1)]));
    expect(result).toEqual({id:21, importedAt:now.toISOString(), active:5100, added:1, changed:1, removed:1, checked:1, newMatches:1});
    expect(tx.registryRecord.deleteMany).toHaveBeenCalledWith({where:{number:{in:[1,6100]}}});
    expect(tx.registryRecord.createMany).toHaveBeenCalledWith({data:[{number:1,material:material+'.'}, {number:5100,material:'Текст'}]});
    expect(tx.registryImport.findMany).toHaveBeenCalledWith(expect.objectContaining({skip:10, orderBy:{id:'desc'}}));
    expect(tx.registryImport.deleteMany).toHaveBeenCalledWith({where:{id:{in:[11]}}});
    expect(tx.registryPending.deleteMany).toHaveBeenCalledBefore(tx.book.findMany);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
  it('при повторной загрузке обновляет дату, но не дублирует предупреждение', async () => {
    await importRegistry(csv());
    const [row] = tx.registryMatch.createMany.mock.calls[0]![0].data;
    tx.registryMatch.findMany.mockResolvedValue([{...row, id: 8, decision:'dismissed'}]);
    expect(await importRegistry(csv())).toMatchObject({added:0,changed:0,removed:0,newMatches:0});
    expect(tx.registryMatch.createMany).toHaveBeenCalledTimes(1);
    expect(tx.registryMatch.deleteMany).not.toHaveBeenCalled();
    expect(tx.registryImport.create).toHaveBeenCalledTimes(2);
  });
  it('при плохом файле или занятой блокировке не изменяет данные', async () => {
    await expect(importRegistry(Buffer.from('обрыв'))).rejects.toThrow(RegistryInputError);
    await expect(importRegistry(csv(records.slice(0,100)))).rejects.toThrow(RegistryInputError);
    tx.$queryRaw.mockResolvedValue([{locked:false}]);
    await expect(importRegistry(csv())).rejects.toThrow(RegistryConflictError);
    expect(tx.registryPending.deleteMany).not.toHaveBeenCalled();
    expect(tx.registryRecord.deleteMany).not.toHaveBeenCalled();
    expect(tx.registryImport.create).not.toHaveBeenCalled();
  });
  it('не скрывает ошибку записи пары от транзакции импорта', async () => {
    tx.registryMatch.createMany.mockRejectedValue(new Error('запись не удалась'));
    await expect(importRegistry(csv())).rejects.toThrow('запись не удалась');
    expect(tx.registryImport.create).not.toHaveBeenCalled();
  });
});

describe('очередь и администрирование', () => {
  it('обрабатывает только накопленные ID, при пустой очереди не загружает реестр', async () => {
    tx.registryPending.findMany.mockResolvedValueOnce([]);
    await syncPendingBooks();
    expect(tx.registryRecord.findMany).not.toHaveBeenCalled();
    await syncPendingBooks();
    expect(tx.registryPending.deleteMany).toHaveBeenCalledWith({where:{bookId:{in:[5]}}});
    expect(tx.book.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{id:{in:[5]}}}));
    expect(tx.registryMatch.createMany).toHaveBeenCalledWith({data:[expect.objectContaining({bookId:5,number:1})]});
  });
  it('передаёт ошибку фоновой обработки транзакции, чтобы не терять задачу', async () => {
    tx.registryMatch.createMany.mockRejectedValue(new Error('ошибка пары'));
    await expect(syncPendingBooks()).rejects.toThrow('ошибка пары');
    expect(tx.registryPending.deleteMany).toHaveBeenCalledBefore(tx.book.findMany);
  });
  it('решение требует актуальной версии и книги без незавершённого изменения', async () => {
    tx.registryMatch.updateMany.mockResolvedValueOnce({count:1}).mockResolvedValue({count:0});
    await decideRegistryMatch(3, 'confirmed', 2);
    expect(tx.registryMatch.updateMany).toHaveBeenCalledWith({
      where:{id:3,version:2,book:{registryPending:null,mergedIntoId:null}}, data:{decision:'confirmed',version:{increment:1}},
    });
    await expect(decideRegistryMatch(3, 'dismissed', 2)).rejects.toThrow(RegistryConflictError);
  });
  it('на главной учитывает только сильные ожидающие, а для метки ещё и подтверждённые пары', async () => {
    tx.registryImport.findMany.mockResolvedValue([{id:12,importedAt:now}]);
    tx.registryMatch.findMany.mockResolvedValue([{bookId:3, decision:'pending'},{bookId:3,decision:'confirmed'},{bookId:4,decision:'confirmed'}]);
    expect(await getRegistrySummary()).toEqual({history:[{id:12,importedAt:now.toISOString()}],pendingHigh:1,flaggedBookIds:[3,4]});
    expect(tx.registryMatch.findMany.mock.calls[0]![0].where).toEqual({book:{registryPending:null,mergedIntoId:null},OR:[{decision:'pending',confidence:'high'},{decision:'confirmed'}]});
  });
  it('использует одинаковый фильтр для страницы и счётчика, отдаёт только агрегаты', async () => {
    tx.registryMatch.count.mockResolvedValue(25);
    const pair = {id:1,decision:'pending',confidence:'low',version:1,number:9,reason:'часть названия'};
    const info = {id:book.id,title:book.title,author:book.author,status:'draft',coverImageUrl:'/cover'};
    tx.registryMatch.findMany.mockResolvedValue([{...pair,record:{material},book:{...info,_count:{statuses:7,placements:2}}}]);
    const result = await listRegistryMatches({offset:20,limit:20,decision:'pending',confidence:'low'});
    const where = {decision:'pending',confidence:'low',book:{registryPending:null,mergedIntoId:null}};
    expect(tx.registryMatch.findMany).toHaveBeenCalledWith(expect.objectContaining({where,skip:20,take:20}));
    expect(tx.registryMatch.count).toHaveBeenCalledWith({where});
    expect(result).toEqual({total:25,items:[{...pair,material,book:{...info,shelves:7,tierLists:2}}]});
  });
});
