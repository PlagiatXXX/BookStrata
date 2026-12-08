// Barrel file — реэкспортирует все сервисы для обратной совместимости импортов
export { prisma, tierListRepository } from "./tierList.utils.js";
export {
  isUuid,
  getTierListWhereClause,
  resolveTierListId,
  assertOwner,
} from "./tierList.utils.js";

export {
  getUserTierLists,
  getFullTierList,
  getPublicTierLists,
  getLikedTierLists,
  createTierList,
  updateTierList,
  updateTierListCover,
  deleteTierList,
  togglePublic,
  clearAllTiers,
  getTierListBooksCount,
  getTierListMetadata,
  getTierListTasteMatch,
  getSimilarTierLists,
} from "./tierList.crud.service.js";

export {
  updatePlacements,
  addBooksToTierList,
  linkBooksToTierList,
  updateBookPlacement,
  updateBookCatalog,
  updateBookCatalogIfPlaced,
  removeBookFromTierList,
} from "./tierList.books.service.js";

export {
  addTier,
  removeTier,
  updateTier,
  updateTiers,
  saveTiers,
} from "./tierList.tiers.service.js";

export { saveAll } from "./tierList.save.service.js";

export { forkTierList } from "./tierList.fork.service.js";

export {
  getFavoritesPreview,
  collectFavorites,
  type FavoritesPreview,
  type CollectFavoritesResult,
} from "./tierList.favorites.service.js";
