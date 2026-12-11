/** Catalog prices and checked quotes. */
import { InvalidOrderError, UnknownSkuError } from "#app/errors.ts";
import type { Item, Money, Sku } from "#app/models.ts";

/** Owns the current prices. Checkout takes prices from this catalog only. */
export interface Catalog {
  /**
   * Return the total price without changing stock or taking payment.
   *
   * @throws InvalidOrderError the order is empty or a quantity is not positive.
   * @throws UnknownSkuError a product has no price.
   */
  quote(items: readonly Item[]): Money;
}

/** Make a catalog from a copy of `prices`; every price must be positive. */
export function newCatalog(prices: ReadonlyMap<Sku, Money>): Catalog {
  for (const [sku, price] of prices) {
    if (!sku || price <= 0) {
      throw new InvalidOrderError(
        `catalog price for "${sku}" must be positive`,
      );
    }
  }
  const own = new Map(prices);
  return {
    quote(items) {
      if (items.length === 0) {
        throw new InvalidOrderError("order has no items");
      }
      let total = 0;
      for (const item of items) {
        if (item.quantity <= 0) {
          throw new InvalidOrderError(
            `quantity of ${item.sku} must be positive`,
          );
        }
        const price = own.get(item.sku);
        if (price === undefined) {
          throw new UnknownSkuError(item.sku);
        }
        total += price * item.quantity;
      }
      return total;
    },
  };
}
