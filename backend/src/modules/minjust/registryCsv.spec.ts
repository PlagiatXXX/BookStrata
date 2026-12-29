import { describe, expect, it } from 'vitest';
import { MAX_CSV_BYTES, parseRegistryCsv, RegistryInputError } from './registryCsv.js';

const header = '#;Материал;Дата включения (указывается с 01.01.2017)\r\n';

describe('parseRegistryCsv', () => {
  it('разбирает UTF-8 с BOM, переносами строк, кавычками и пропусками в нумерации', () => {
    const input = '\uFEFF' + header + '1;"Книга «А; Б»";\r\n4;"Обложка ""А""\nна русском";29.02.2024\r\n';
    expect([...parseRegistryCsv(Buffer.from(input))]).toEqual([[1, 'Книга «А; Б»'], [4, 'Обложка "А"\nна русском']]);
  });

  it('читает оригинальную однобайтную кодировку Windows-1251', () => {
    const input = Buffer.from('233bcc e0 f2 e5 f0 e8 e0 eb3b c4 e0 f2 e0 20 e2 ea eb fe f7 e5 ed e8 ff 0d0a313b ca ed e8 e3 e03b'.replaceAll(' ', ''), 'hex');
    expect([...parseRegistryCsv(input)]).toEqual([[1, 'Книга']]);
  });

  it('отличает исключённые позиции от оговорки внутри текста', () => {
    const input = header + '1;Исключён;\n2;Материалы исключены из списка.;\n3;Запись исключена из списка;\n4;Книга за исключением цитат;';
    expect([...parseRegistryCsv(Buffer.from(input))]).toEqual([[4, 'Книга за исключением цитат']]);
  });

  it.each(['', '1;Исключен;', '0;Текст;', '1;Текст;\n1;Исключён;', '1;Исключён;\n1;Книга;',
    '1; ;', '1;Книга;31.02.2024', '1;Книга;вчера', '1;Книга;\n2;Обрыв', '1;"Книга;',
    '1;A\0Б;', '1;Обложка;;', '2147483648;Книга;'])('отклоняет некорректные данные %j', (rows) => {
    expect(() => parseRegistryCsv(Buffer.from(header + rows))).toThrow(RegistryInputError);
  });

  it('не принимает другой файл и превышение лимита', () => {
    expect(() => parseRegistryCsv(Buffer.from('id;Книга;Автор\n1;Книга;'))).toThrow(RegistryInputError);
    expect(() => parseRegistryCsv(Buffer.alloc(MAX_CSV_BYTES + 1))).toThrow(/МБ/);
  });
});
