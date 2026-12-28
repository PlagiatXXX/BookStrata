export function brief(text: string) {
  const clean = text.replace(/\(https?:\/\/[^\s)]+\)|https?:\/\/\S+/gi, "").replace(/\s+([.,;])/g, "$1").trim();
  return clean.length > 220 ? `${clean.slice(0, 217).trimEnd()}…` : clean;
}

export function decision(message: string) {
  const text = message.trim();
  if (/^Важно:/i.test(text)) return brief(text.slice(6));
  // У прежних ответов нет маркера решения. Полный текст всегда доступен в подробностях.
  if (/^(Справка|Охват|Словарь имён|Оригиналы для поиска):/i.test(text)) return "";
  if (!/сверить|сверьте|проверить|проверьте|уточнить|уточните|противореч|расхождени|расходятся|неофициальн/i.test(text)) return "";
  return brief(text.replace(/^(?:book\.)?edition\.year:/i, "Год издания:"));
}
