import { sileo } from "sileo";
import { booksCountText, pluralize } from "./plural";

export function notifyBooksAdded(added: number, requested: number) {
  if (added === 0) {
    sileo.info({
      title: requested === 1 ? "Книга уже добавлена" : "Книги уже добавлены",
      description: requested === 1 ? "Эта книга уже есть в тир-листе" : `Все ${booksCountText(requested)} уже в тир-листе`,
      duration: 3000,
    });
    return;
  }
  const skipped = requested - added;
  const verb = pluralize(added, ["Добавлена", "Добавлены", "Добавлено"]);
  sileo.success({
    title: requested === 1 ? "Книга добавлена" : `${verb} ${booksCountText(added)}`,
    description: skipped > 0 ? `${booksCountText(skipped)} уже в тир-листе` : undefined,
    duration: 3000,
  });
}
