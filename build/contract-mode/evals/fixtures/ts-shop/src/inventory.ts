/** Atomic stock reservation and release in memory. */
import { InvalidOrderError, OutOfStockError } from "#app/errors.ts";
import type { Item, ReservationId, Sku } from "#app/models.ts";

/** Holds available stock and active reservations in memory. */
export interface MemoryInventory {
  /**
   * Take all requested units or none, repeated products included.
   *
   * @throws InvalidOrderError the order is empty or a quantity is not positive.
   * @throws OutOfStockError the total quantity of a product is not available.
   */
  reserve(items: readonly Item[]): ReservationId;
  /** Restore the held stock. Releasing an unknown reservation does nothing. */
  release(reservation: ReservationId): void;
  /** Return the number of units that no reservation holds. */
  available(sku: Sku): number;
}

/** Make an inventory from a copy of `stock`; no quantity may be negative. */
export function newMemoryInventory(
  stock: ReadonlyMap<Sku, number>,
): MemoryInventory {
  for (const [sku, quantity] of stock) {
    if (!sku || quantity < 0) {
      throw new InvalidOrderError(`stock of "${sku}" must not be negative`);
    }
  }
  const available = new Map(stock);
  const reservations = new Map<ReservationId, Map<Sku, number>>();
  let next = 0;
  return {
    reserve(items) {
      if (items.length === 0) {
        throw new InvalidOrderError("order has no items");
      }
      const requested = countRequested(items, available);
      next += 1;
      const reservation = `r-${String(next)}`;
      for (const [sku, quantity] of requested) {
        available.set(sku, count(available, sku) - quantity);
      }
      reservations.set(reservation, requested);
      return reservation;
    },
    release(reservation) {
      for (const [sku, quantity] of reservations.get(reservation) ?? []) {
        available.set(sku, count(available, sku) + quantity);
      }
      reservations.delete(reservation);
    },
    available(sku) {
      return count(available, sku);
    },
  };
}

/** Sum the quantity of each product, or throw when stock cannot cover it. */
function countRequested(
  items: readonly Item[],
  available: ReadonlyMap<Sku, number>,
): Map<Sku, number> {
  const requested = new Map<Sku, number>();
  for (const item of items) {
    if (!item.sku || item.quantity <= 0) {
      throw new InvalidOrderError(`quantity of ${item.sku} must be positive`);
    }
    const already = count(requested, item.sku);
    // Compare before adding so that repeated products cannot oversell.
    if (item.quantity > count(available, item.sku) - already) {
      throw new OutOfStockError(item.sku);
    }
    requested.set(item.sku, already + item.quantity);
  }
  return requested;
}

/** Return the units of `sku` in `units`; a missing product has none. */
function count(units: ReadonlyMap<Sku, number>, sku: Sku): number {
  return units.get(sku) ?? 0;
}
