import { reasons } from "./omissions";
import { axes } from "./progress";

export const labels: Record<string, string> = {
  ...axes, title: "Название", authors: "Авторы", originalTitle: "Оригинальное название", tags: "Теги", service: "Служебные проверки",
  genre: "Жанр", genreReason: "Обоснование жанра", edition: "Издание", series: "Цикл и номер", contents: "Состав сборника",
  description: "Описание", ratings: "Внешние оценки", firstYear: "Год первой публикации", firstVolumeYear: "Год первого тома",
  serialYears: "Годы публикации", short_hook: "Вводная фраза", howToRead: "Как читать", likes: "Кому понравится",
  friction: "Что может помешать", before: "Что знать до чтения", analysis: "Анализ", characters: "Персонажи и связи",
  contextChain: "Факты и цитата", alerts: "Замечания", sources: "Источники", omissions: "Причины пропусков",
  terms: "Термины", term: "Термин", definition: "Определение", context: "Контекст",
  frameworks: "Подходы", practices: "Практики", evidence: "Доказательства", questions: "Вопросы для обсуждения",
  editorialName: "Название дано редакцией", essence: "Суть", ordered: "Важен порядок", steps: "Шаги", useCase: "Применение",
  duration: "Длительность", effect: "Результат", summary: "Вывод", checkedAt: "Дата проверки", claims: "Тезисы",
  claim: "Тезис", basis: "Основание", limits: "Ограничения", translator: "Переводчик", icon: "Значок",
  value: "Оценка", preference: "Предпочтение", reason: "Основание", level: "Достоверность оценки", text: "Текст", name: "Имя", number: "Номер",
  quoteKind: "Вид цитаты", role: "Роль", aliases: "Варианты имени", privateAliases: "Служебные имена", relations: "Связи",
  originalName: "Имя в оригинале", traits: "Черты характера", key: "Код персонажа",
  to: "К кому", label: "Связь", quote: "Цитата", source: "Источник", url: "Ссылка", place: "Место", scope: "Охват",
  year: "Год", format: "Формат", pages: "Страниц", publisher: "Издательство", translators: "Переводчики", isbn: "ISBN",
  type: "Тип", age: "Возрастная маркировка", illustrators: "Иллюстраторы", compilers: "Составители", site: "Площадка",
  score: "Балл", scale: "Максимум", count: "Число оценок", method: "Способ проверки", date: "Дата проверки", ref: "Источник",
  representation: "ЛГБТ-персонажи и отношения", restrictionsRU: "Ограничения в РФ", status: "Статус", note: "Примечание",
  refs: "Источники", id: "Код", fields: "Подтверждает", step: "Раздел", path: "Поле", comment: "Пояснение",
};

// В редакторе фактов цитата создаётся отдельным действием.
export const factIcons = {
  menu_book: "Книга", history_edu: "История создания", movie: "Экранизация", flag: "Достижения",
  person: "Автор", groups: "Сообщество", public: "География и история", palette: "Оформление",
  translate: "Перевод", music_note: "Музыка", theater_comedy: "Спектакль", fact_check: "Другое",
};

export const readable: Record<string, Record<string, string>> = {
  format: { print: "Печатная книга", ebook: "Электронная книга", audio: "Аудиокнига" },
  status: { found: "Только найден", read: "Изучен", confirmed: "Подтверждено", absent: "Отсутствует", unknown: "Не установлено",
    unverified: "Не проверено", possible: "Возможно", not_found: "Не найдено в проверенных источниках",
    partial: "Частично подтверждено", disputed: "Спорно", opinion: "Мнение" },
  method: { visible: "На странице", structured: "В разметке страницы" },
  step: { passport: "Паспорт книги", guide: "Читательский гид", insights: "Смысловые блоки" },
  role: { main: "Главная роль", supporting: "Второстепенная роль" }, reason: reasons,
  level: { insufficient: "Недостаточно данных", preliminary: "Предварительная", medium: "Средняя", good: "Хорошая", high: "Высокая" },
  icon: { ...factIcons, format_quote: "Цитата" },
  quoteKind: { work: "Из произведения", dedication: "Посвящение", epigraph: "Эпиграф", author_words: "Слова автора" },
};
