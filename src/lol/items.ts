// Item prices come from Data Dragon, not the timeline: purchase events only
// carry an itemId. Prices change between patches, so build the catalog from the
// Data Dragon version that matches the match's game version.
// https://ddragon.leagueoflegends.com/cdn/{version}/data/en_US/item.json

export type ItemInfo = {
  /** Full price of the item, including its components. */
  total: number;
  /** Gold refunded when the item is sold. */
  sell: number;
  /** Component item IDs that this item is built from. */
  from: number[];
};

export type ItemCatalog = Map<number, ItemInfo>;

type DataDragonItems = {
  data: Record<
    string,
    { gold: { total: number; sell: number }; from?: string[] }
  >;
};

export function itemCatalogFromDataDragon(json: DataDragonItems): ItemCatalog {
  const catalog: ItemCatalog = new Map();
  for (const [id, item] of Object.entries(json.data)) {
    catalog.set(Number(id), {
      total: item.gold.total,
      sell: item.gold.sell,
      from: (item.from ?? []).map(Number),
    });
  }
  return catalog;
}
