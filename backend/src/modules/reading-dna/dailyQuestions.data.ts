import type { DnaAxisKey } from "./archetypes.data.js";

export interface DailyQuestionOption {
  label: string;
  signals: Partial<Record<DnaAxisKey, 1 | -1>>;
  effectText: string;
}

export interface DailyQuestionTemplate {
  id: string;
  axes: DnaAxisKey[];
  text: string;
  options: DailyQuestionOption[];
}

const NEUTRAL = "Зависит от книги";

export const DAILY_QUESTIONS: DailyQuestionTemplate[] = [
  {
    id: "slow-plot-alive-heroes",
    axes: ["storyFocus", "pace"],
    text: "Прочитали 100 страниц. Сюжет почти не сдвинулся, но герои уже как живые.",
    options: [
      { label: "Продолжу — героев уже держит лучше сюжета",
        signals: { storyFocus: 1, pace: 1 },
        effectText: "Отмечаем: вам важны люди и размышление больше, чем движение сюжета." },
      { label: "К 150-й странице нужно событие, иначе брошу",
        signals: { storyFocus: -1, pace: -1 },
        effectText: "Отмечаем: сюжет и темп для вас — условие продолжения." },
      { label: NEUTRAL, signals: {}, effectText: "Принято: здесь всё решает сама книга." },
    ],
  },
  {
    id: "draining-book",
    axes: ["emotionalWeight"],
    text: "Книга выматывает: после 30 страниц чувствуешь себя выжатым, но не отпускает.",
    options: [
      { label: "Дочитываю. Такие и остаются со мной",
        signals: { emotionalWeight: 1 },
        effectText: "Отмечаем: усилие ради сильной книги для вас нормально." },
      { label: "Бросаю. Чтение не должно так выматывать",
        signals: { emotionalWeight: -1 },
        effectText: "Отмечаем: лёгкость чтения для вас важнее усилия." },
      { label: NEUTRAL, signals: {}, effectText: "Принято: здесь всё решает сама книга." },
    ],
  },
  {
    id: "hero-loses-everything",
    axes: ["darkness"],
    text: "К середине книги герой теряет работу, дом и человека, которого любил. Дальше, судя по всему, будет только хуже.",
    options: [
      { label: "Это честно. Иду дальше",
        signals: { darkness: 1 },
        effectText: "Отмечаем: мрачный поворот вас не останавливает." },
      { label: "Мне нужен хотя бы поворот к надежде",
        signals: { darkness: -1 },
        effectText: "Отмечаем: вам важен свет в истории, а не только честность." },
      { label: NEUTRAL, signals: {}, effectText: "Принято: здесь всё решает сама книга." },
    ],
  },
  {
    id: "half-page-sentence",
    axes: ["complexity"],
    text: "Предложение на полстраницы. Перечитали трижды, чтобы понять.",
    options: [
      { label: "Кайф. Ради такого и читаю",
        signals: { complexity: 1 },
        effectText: "Отмечаем: разгадывать текст — часть удовольствия." },
      { label: "Пробиваюсь через силу. Не моё",
        signals: { complexity: -1 },
        effectText: "Отмечаем: ясность с первой страницы вам ближе." },
      { label: NEUTRAL, signals: {}, effectText: "Принято: здесь всё решает сама книга." },
    ],
  },
  {
    id: "one-room-family",
    axes: ["scope"],
    text: "Восемьсот страниц — одна семья, одна квартира, ни одного сражения.",
    options: [
      { label: "Камерность затягивает сильнее армий",
        signals: { scope: -1 },
        effectText: "Отмечаем: маленькое пространство вас не пугает." },
      { label: "Мне нужен мир шире одной комнаты",
        signals: { scope: 1 },
        effectText: "Отмечаем: масштаб истории вас привлекает." },
      { label: NEUTRAL, signals: {}, effectText: "Принято: здесь всё решает сама книга." },
    ],
  },
  {
    id: "perfect-intrigue-flat-heroes",
    axes: ["storyFocus"],
    text: "Интрига идеальная, но герои — чистые функции сюжета.",
    options: [
      { label: "Интрига держит до конца",
        signals: { storyFocus: -1 },
        effectText: "Отмечаем: сильный сюжет может закрыть слабых героев." },
      { label: "Не верю этим людям. Брошу раньше финала",
        signals: { storyFocus: 1 },
        effectText: "Отмечаем: живые герои для вас обязательны." },
      { label: NEUTRAL, signals: {}, effectText: "Принято: здесь всё решает сама книга." },
    ],
  },
  {
    id: "month-or-two-evenings",
    axes: ["pace"],
    text: "Перед вами отпуск. Выбор: толстый роман на месяц или короткая вещь на два вечера.",
    options: [
      { label: "Беру толстый и погружаюсь надолго",
        signals: { pace: 1 },
        effectText: "Отмечаем: долгое погружение вам в радость." },
      { label: "Хочу начать и закончить за пару вечеров",
        signals: { pace: -1 },
        effectText: "Отмечаем: быстрый завершённый ритм вам ближе." },
      { label: NEUTRAL, signals: {}, effectText: "Принято: здесь всё решает сама книга." },
    ],
  },
  {
    id: "ruthless-finale",
    axes: ["darkness", "emotionalWeight"],
    text: "Финал честный и безжалостный. Хорошего финала не будет.",
    options: [
      { label: "Сильный финал важнее хорошего",
        signals: { darkness: 1, emotionalWeight: 1 },
        effectText: "Отмечаем: честность финала важнее, чем облегчение." },
      { label: "После таких пустота на несколько дней. Избегаю",
        signals: { darkness: -1, emotionalWeight: -1 },
        effectText: "Отмечаем: тяжёлых финалов вы стараетесь избегать." },
      { label: NEUTRAL, signals: {}, effectText: "Принято: здесь всё решает сама книга." },
    ],
  },
  {
    id: "world-encyclopedia",
    axes: ["scope", "complexity"],
    text: "Девятьсот страниц устройства мира: карты, схемы родословных, история империй.",
    options: [
      { label: "Обожаю вникать, как устроен мир",
        signals: { scope: 1, complexity: 1 },
        effectText: "Отмечаем: устройство мира и слои вам интересны сами по себе." },
      { label: "Мне нужны люди, а не энциклопедия мира",
        signals: { scope: -1, complexity: -1 },
        effectText: "Отмечаем: люди и ясность вам ближе энциклопедичности." },
      { label: NEUTRAL, signals: {}, effectText: "Принято: здесь всё решает сама книга." },
    ],
  },
  {
    id: "mean-act-for-loved-ones",
    axes: ["storyFocus"],
    text: "Герой совершает подлый поступок — ради близких, но всё равно подлый.",
    options: [
      { label: "Понимаю мотив. Интересно, куда это выведет",
        signals: { storyFocus: 1 },
        effectText: "Отмечаем: мотив и последствия поступка вам интереснее знака поступка." },
      { label: "После такого сопереживать не могу",
        signals: { storyFocus: -1 },
        effectText: "Отмечаем: поступок героя для вас может закрыть книгу." },
      { label: NEUTRAL, signals: {}, effectText: "Принято: здесь всё решает сама книга." },
    ],
  },
  {
    id: "quiet-book-work",
    axes: ["emotionalWeight", "complexity"],
    text: "Книгу нужно читать в тишине, перечитывая абзацы. Телефон — в другой комнате.",
    options: [
      { label: "Книга-работа на выходные — моё",
        signals: { emotionalWeight: 1, complexity: 1 },
        effectText: "Отмечаем: усилия и слои в выходные вас не пугают." },
      { label: "Читаю только в потоке. Иначе отложу навсегда",
        signals: { emotionalWeight: -1, complexity: -1 },
        effectText: "Отмечаем: чтение без специальных условий вам ближе." },
      { label: NEUTRAL, signals: {}, effectText: "Принято: здесь всё решает сама книга." },
    ],
  },
  {
    id: "essay-chapters",
    axes: ["storyFocus", "complexity"],
    text: "Главы — сплошные эссе и размышления. Сюжета почти нет, но идеи цепляют.",
    options: [
      { label: "Заходит, если есть о чём подумать",
        signals: { storyFocus: 1, complexity: 1 },
        effectText: "Отмечаем: идеи могут заменить сюжет." },
      { label: "Мне нужна история, а не лекции",
        signals: { storyFocus: -1, complexity: -1 },
        effectText: "Отмечаем: история нужна, размышления сами по себе — нет." },
      { label: NEUTRAL, signals: {}, effectText: "Принято: здесь всё решает сама книга." },
    ],
  },
];
