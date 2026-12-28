/** У страницы и описываемой на ней сущности разные идентификаторы. */
export function entityLink(url: string, kind: "book" | "person" | "series") {
  return { url, "@id": `${url}#${kind}` };
}

/** Schema.org position допускает Integer или Text: для промежуточных книг сохраняем дробь текстом. */
export function seriesPosition(order?: number | null) {
  if (order == null || !Number.isFinite(order)) return {};
  return { position: Number.isInteger(order) ? order : String(order) };
}
