/** Проверяем только отобранные карточки: в ответе и в черновике могут остаться альтернативы. */
export function factLimitErrors(items: readonly { icon?: string | null }[]): string[] {
  const errors: string[] = [];
  if (items.filter(item => item.icon === 'movie').length > 1) {
    errors.push('Оставьте одну экранизацию книги. Этот факт используется и на странице автора.');
  }
  if (items.filter(item => item.icon === 'flag').length > 1) {
    errors.push('Оставьте один факт о достижениях. Выберите самое значимое или объедините несколько с их источниками.');
  }
  return errors;
}
