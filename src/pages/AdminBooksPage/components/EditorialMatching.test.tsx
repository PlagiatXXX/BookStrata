import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@/lib/api-client";
import type { EditorialPayload } from "@/lib/adminBooksApi";
import { draftFixture } from "../editorial/fixtures.test-utils";
import type { Section } from "../editorial/progress";
import { EditorialMatching } from "./EditorialMatching";

vi.mock("@/lib/api-client", () => ({ apiClient: { get: vi.fn() } }));

function setup(section: Section, patch: Partial<EditorialPayload> = {}) {
  const initial = { ...draftFixture().payload, ...patch };
  const change = vi.fn<(patch: Partial<EditorialPayload>) => void>();
  function Editor() {
    const [data, setData] = useState(initial);
    return <EditorialMatching section={section} data={data} change={update => {
      change(update);
      setData({ ...data, ...update });
    }} />;
  }
  render(<QueryClientProvider client={new QueryClient()}><Editor /></QueryClientProvider>);
  return change;
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function input(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

beforeEach(() => { vi.resetAllMocks(); });

describe("Ручное сопоставление с каталогом", () => {
  it("связывает псевдоним соавтора только по выбору и учитывает старый authorId без массива", async () => {
    const book = { authors: ["А. Чехов", "Ричард Бахман"], authorId: 7 };
    const change = setup("passport", { book });
    vi.mocked(apiClient.get).mockResolvedValue({
      authors: [{ id: 12, name: "Стивен Кинг", slug: "king" }], page: 1, total: 1, pageSize: 20,
    });
    fireEvent.click(screen.getByText("Сопоставление с каталогом"));
    input("Поиск: автор 2", " Кинг ");
    expect(apiClient.get).not.toHaveBeenCalled();
    click("Найти: автор 2");
    const link = await screen.findByRole("button", { name: "Связать: Стивен Кинг (№12)" });
    expect(apiClient.get).toHaveBeenCalledWith("/admin/authors", { q: "Кинг", page: 1 });
    expect(screen.getByRole("link", { name: "Стивен Кинг" })).toHaveAttribute("href", "/authors/king");
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(change).toHaveBeenLastCalledWith({ book: { ...book, authorIds: [7, 12] } });
    click("Отвязать: автор 1");
    expect(change).toHaveBeenLastCalledWith({ book: { ...book, authorIds: [null, 12], authorId: null } });
    vi.mocked(apiClient.get).mockResolvedValue({
      authors: [{ id: 14, name: "Антон Чехов", slug: null }], page: 1, total: 1, pageSize: 20,
    });
    click("Найти: автор 1");
    fireEvent.click(await screen.findByRole("button", { name: "Связать: Антон Чехов (№14)" }));
    expect(change).toHaveBeenLastCalledWith({ book: { ...book, authorIds: [14, 12], authorId: 14 } });
  });

  it("даёт сравнить одноимённые циклы по автору; привязка и отвязка сохраняют номер и написания", async () => {
    const series = { name: "Башня", originalName: "Tower", number: 2, role: "main" };
    const book = { series, authors: ["А. Дюма"] };
    const change = setup("passport", { book });
    vi.mocked(apiClient.get)
      .mockResolvedValueOnce({ items: [{ id: 5, name: "Башня", author: { name: "А. Блок" } }], page: 1, limit: 1, total: 2 })
      .mockResolvedValueOnce({ items: [{ id: 8, name: "Башня", author: { name: "А. Дюма" } }], page: 2, limit: 1, total: 2 });
    fireEvent.click(screen.getByText("Сопоставление с каталогом"));
    click("Найти: цикл");
    expect(await screen.findByText(/А\. Блок/)).toBeInTheDocument();
    click("Далее");
    const link = await screen.findByRole("button", { name: "Связать: Башня (№8)" });
    expect(apiClient.get).toHaveBeenLastCalledWith(`/admin/series?q=${encodeURIComponent("Башня")}&page=2`);
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(change).toHaveBeenLastCalledWith({ book: { ...book, series: { ...series, id: 8 } } });
    click("Отвязать: цикл");
    expect(change).toHaveBeenLastCalledWith({ book: { ...book, series: { ...series, id: null } } });
  });

  it("позволяет перепроверить и заменить старую связь без промежуточной отвязки", async () => {
    const book = { authors: ["А. Чехов"], authorId: 7 };
    const change = setup("passport", { book });
    vi.mocked(apiClient.get).mockResolvedValue({ authors: [
      { id: 7, name: "А. Чехов", slug: null }, { id: 14, name: "Антон Чехов", slug: "anton" },
    ], page: 1, total: 2, pageSize: 20 });
    fireEvent.click(screen.getByText("Сопоставление с каталогом"));
    click("Найти: автор 1");
    expect(await screen.findByText("Текущая запись")).toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();
    click("Заменить связь: Антон Чехов (№14)");
    expect(change).toHaveBeenCalledExactlyOnceWith({ book: { ...book, authorIds: [14], authorId: 14 } });
  });

  it.each([['Май', 'Майкл'], ['Майкл', 'Майкл Крист'], ['Марк', 'Ремарк']])(
    'не предлагает связывать «%s» и «%s» по фрагменту имени даже в одной вселенной', async (name, longer) => {
      const change = setup('characters', { characters: [{ key: 'a', name, universeSlug: 'night' }] });
      vi.mocked(apiClient.get).mockResolvedValue({ items: [
        { id: 3, name: longer, universeSlug: 'night', aliases: [], traits: [], bookCount: 2 },
        { id: 4, name: 'Другой', universeSlug: 'night', aliases: [longer], traits: [], bookCount: 1 },
      ] });
      fireEvent.click(screen.getByText('Сопоставление с каталогом'));
      click('Найти: персонаж 1');
      expect(await screen.findByText(/Ничего не найдено/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Связать:/ })).not.toBeInTheDocument();
      expect(change).not.toHaveBeenCalled();
    },
  );

  it('отмечает точный псевдоним и ждёт явного выбора, не меняя имя в книге', async () => {
    const hero = { key: 'a', name: 'Май', universeSlug: 'night' };
    const change = setup('characters', { characters: [hero] });
    vi.mocked(apiClient.get).mockResolvedValue({ items: [
      { id: 3, name: 'Майкл', universeSlug: 'night', aliases: [' МАЙ '], traits: [], bookCount: 2 },
      { id: 4, name: 'Майя', universeSlug: 'night', aliases: [], traits: [], bookCount: 1 },
    ] });
    fireEvent.click(screen.getByText('Сопоставление с каталогом'));
    click('Найти: персонаж 1');
    expect(await screen.findByText(/совпал псевдоним/i)).toBeInTheDocument();
    expect(screen.queryByText('Майя')).not.toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();
    click('Связать: Майкл (№3)');
    expect(change).toHaveBeenCalledWith({ characters: [{ ...hero, characterId: 3 }] });
  });

  it("сохраняет карточку тома, связи и словарь; не привязывает двух героев к одной записи", async () => {
    const hero = { key: "a", name: "Лиса", originalName: "Fox", aliases: ["Лисичка"],
      privateAliases: ["Княжна"], relations: [{ to: "b", label: "сосед" }], description: "В лесу", universeSlug: "forest" };
    const other = { key: "b", name: "Лиса", characterId: 3 };
    const dictionary = [{ name: "Лиса", note: "Сверить по изданию" }];
    const change = setup("characters", { characters: [hero, other], dictionary });
    vi.mocked(apiClient.get).mockResolvedValue({ items: [
      { id: 3, name: "Лиса", universeSlug: "sea", aliases: [], traits: [], bookCount: 5 },
      { id: 4, name: "Лиса", universeSlug: "forest", aliases: ["Улика"], traits: ["Хитрая"], bookCount: 2 },
    ] });
    fireEvent.click(screen.getByText("Сопоставление с каталогом"));
    click("Найти: персонаж 1");
    const link = await screen.findByRole("button", { name: "Связать: Лиса (№4)" });
    expect(apiClient.get).toHaveBeenCalledWith(`/admin/characters?q=${encodeURIComponent("Лиса")}`);
    expect(screen.getByText(/sea/)).toBeInTheDocument();
    expect(screen.getByText(/Улика/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Связать: Лиса (№3)" })).toBeDisabled();
    expect(change).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(change).toHaveBeenLastCalledWith({ characters: [{ ...hero, characterId: 4 }, other] });
    click("Отвязать: персонаж 1");
    expect(change).toHaveBeenLastCalledWith({ characters: [{ ...hero, characterId: null }, other] });
    expect(apiClient.get).toHaveBeenCalledTimes(1);
  });

  it("оставляет ошибку поиска в блоке, скрывает прежний результат при правке запроса и не повторяет запрос сам", async () => {
    const change = setup("characters");
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error("Нет сети"))
      .mockResolvedValueOnce({ items: [{ id: 2, name: "Собака", aliases: ['Каштанка'], traits: [], bookCount: 1 }] })
      .mockResolvedValueOnce({ items: [] });
    fireEvent.click(screen.getByText("Сопоставление с каталогом"));
    click("Найти: персонаж 1");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    click("Повторить");
    expect(await screen.findByRole("button", { name: "Связать: Собака (№2)" })).toBeEnabled();
    input("Поиск: персонаж 1", "Рыжая");
    expect(screen.queryByRole("button", { name: /Связать:/ })).not.toBeInTheDocument();
    expect(apiClient.get).toHaveBeenCalledTimes(2);
    click("Найти: персонаж 1");
    expect(await screen.findByText(/Ничего не найдено/)).toBeInTheDocument();
    expect(change).not.toHaveBeenCalled();
  });
});

describe("Согласованные имена", () => {
  it("вносит персонажа в словарь по команде без служебных имён и перезаписи тёзки", () => {
    const entry = { name: "Сэм", characterId: 6, note: "Проверено" };
    const hero = { name: "Сэм", characterId: 7, originalName: "Sam", aliases: ["Сэмми", "тайна"], privateAliases: ["Тайна", "Скрыто"] };
    const change = setup("characters", { characters: [hero], dictionary: [entry] });
    fireEvent.click(screen.getByText("Сопоставление с каталогом"));
    click("В словарь: персонаж 1");
    expect(change).toHaveBeenLastCalledWith({ dictionary: [entry, { name: "Сэм", characterId: 7, originalName: "Sam", aliases: ["Сэмми"] }] });
    expect(screen.queryByRole("button", { name: "В словарь: персонаж 1" })).not.toBeInTheDocument();
  });

  it("позволяет вести словарь с паспорта до заполнения карточек и оставляет заметки при изменении написания", () => {
    const entry = { name: "Сэм", note: "Том 1", characterId: 8 };
    const change = setup("passport", { characters: [], dictionary: [entry] });
    fireEvent.click(screen.getByText("Словарь имён"));
    input("Согласованное имя 1", "Сэмюэл");
    click("Добавить имя");
    input("Согласованное имя 2", "Том");
    input("Оригинал 2", "Tom");
    input("Другие написания 2", "Томас\nТомми");
    expect(change).toHaveBeenLastCalledWith({ dictionary: [
      { ...entry, name: "Сэмюэл" }, { name: "Том", originalName: "Tom", aliases: ["Томас", "Томми"] },
    ] });
    click("Удалить имя 2");
    expect(change.mock.lastCall?.[0].dictionary).toEqual([{ ...entry, name: "Сэмюэл" }]);
    expect(apiClient.get).not.toHaveBeenCalled();
  });

  it("связывает ранее утверждённое имя с выбранной записью персонажа и снимает связь отдельно от карточки", () => {
    const entry = { name: "Иван", aliases: ["Ваня"], originalName: "Iwan", note: "Проверено" };
    const characters = [{ key: "a", name: "Иван", characterId: 3 }, { key: "b", name: "Иван", characterId: 7 }];
    const change = setup("characters", { characters, dictionary: [entry] });
    fireEvent.click(screen.getByText("Словарь имён"));
    expect(change).not.toHaveBeenCalled();
    input("Персонаж в словаре 1", "7");
    expect(change).toHaveBeenLastCalledWith({ dictionary: [{ ...entry, characterId: 7 }] });
    input("Персонаж в словаре 1", "");
    expect(change).toHaveBeenLastCalledWith({ dictionary: [{ ...entry, characterId: null }] });
  });
});
