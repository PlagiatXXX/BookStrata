import { describe, expect, it } from 'vitest';
import { buildRegistryIndex } from './registryMatcher.js';

describe('сверка с реестром', () => {
  const find = buildRegistryIndex(new Map([
    [1, 'Книга автора Иванова А.А. «Зелёный берег». Издательство «Институт»'],
    [2, 'Электронная книга под названием «Старая набережная» (решение суда)'],
    [3, 'Печатное издание – книга «Пароход у причала: воспоминания», автор — С. Липин.'],
    [4, 'Книга серии «Путешествия» «Путь домой», автора Вербицкого В.'],
    [5, 'Книга «Мы»'],
    [6, 'Статья «Зелёный берег» автора Иванова А.А.'],
    [7, 'Книга «Зелёный берег» (автор Алексей Иванов), 2-е издание'],
    [8, 'Информационный материал – книга Ф. Невской "Во дворе"'],
    [9, 'Книга «Мир «Красной звезды» сегодня» (издание 2)'],
    [10, 'Книга «Мост» автора Соколова И.И.'],
    [11, 'Статьи на сайте «Чемодан и море»'],
  ]));
  it('находит разные издания, учитывает пунктуацию, ё/е, инициалы и склонение автора', () => {
    expect(find({ title: 'Зеленый — БЕРЕГ!', author: 'Алексей Иванов' })).toMatchObject([
      {number: 1, confidence: 'high'}, {number: 7, confidence: 'high'},
    ]);
    expect(find({title:'Путь домой',author:'Вербицкий В.'})).toMatchObject([{number:4, confidence:'high'}]);
    expect(find({title:'Во дворе',author:'Фаина Невская'})).toMatchObject([{number:8,confidence:'high'}]);
    expect(find({title:'Мост',author:'Иван Соколов'})).toMatchObject([{number:10,confidence:'high'}]);
  });
  it('отделяет точное название без автора от совпадения части с автором', () => {
    expect(find({title:'Старая набережная',author:null})).toMatchObject([{number:2,confidence:'medium'}]);
    expect(find({title:'Пароход у причала',author:'Семён Липин'})).toMatchObject([{number:3,confidence:'low'}]);
    expect(find({title:'Пароход у причала',author:null})).toEqual([]);
    expect(find({title:'Мир Красной звезды сегодня',author:null})).toMatchObject([{number:9,confidence:'medium'}]);
  });
  it.each(['Институт','Чемодан','Мы','Путешествия','Звезды','Берег','Красной звезды','','—'])('не сигналит по упоминанию %s', title => {
    expect(find({title,author:'Алексей Иванов'})).toEqual([]);
  });
  it('не принимает чужого автора и конфликтующие инициалы за уверенное совпадение', () => {
    expect(find({title:'Мост',author:'Павел Соколов'})).toEqual([]);
    expect(find({title:'Мост',author:'Иван Дроздов'})).toEqual([]);
    expect(find({title:'Зелёный берег',author:'Иван Петров'}).some(m => m.confidence === 'high')).toBe(false);
  });
  it('не подменяет автора полным тёзкой по имени или ссылкой на чужое произведение', () => {
    const lookup = buildRegistryIndex(new Map([
      [31, 'Статья о книге «Озеро на горе»'],
      [32, 'Видеозапись «Книга „Озеро на горе“»'],
      [33, 'Книга «Озеро на горе», автор Иван Сергеев'],
      [34, 'Книга «Дорога домой», издательство «Озеро на горе»'],
    ]));
    expect(lookup({title:'Озеро на горе',author:'Иван Смирнов'})).toMatchObject([{number:33,confidence:'medium'}]);
    expect(lookup({title:'Озеро на горе',author:'И. Сергеев'})).toMatchObject([{number:33,confidence:'high'}]);
    expect(lookup({title:'Озеро на горе',author:'Игорь Сергеев'})).toMatchObject([{number:33,confidence:'medium'}]);
  });
  it('находит основной заголовок с подзаголовком только при совпадении автора', () => {
    expect(find({title:'Зелёный берег: заметки',author:'А. Иванов'})).toMatchObject([
      {number:1,confidence:'low'},{number:7,confidence:'low'},
    ]);
    expect(find({title:'Зелёный берег: заметки',author:null})).toEqual([]);
  });
});
