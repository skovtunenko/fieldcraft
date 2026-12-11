/** Consumer interfaces and the order placement flow. */
import type { Catalog } from "#app/catalog.ts";
import {
  InvalidOrderError,
  OrderExistsError,
  OrderNotFoundError,
} from "#app/errors.ts";
import type {
  Item,
  Money,
  Order,
  OrderId,
  PaymentId,
  ReservationId,
} from "#app/models.ts";

/** Owns the stock that checkout reserves. */
export interface Inventory {
  reserve(items: readonly Item[]): ReservationId;
  release(reservation: ReservationId): void;
}

/** Accepts and compensates payments. */
export interface Payments {
  charge(order: OrderId, amount: Money): PaymentId;
  refund(payment: PaymentId): void;
}

/** Stores and reads the paid orders that checkout produces. */
export interface Orders {
  /** @throws OrderExistsError an order with this ID is already saved. */
  save(order: Order): void;
  /** @throws OrderNotFoundError no order with this ID is saved. */
  get(orderId: OrderId): Order;
}

/** Identifies an order and the products to buy. */
export interface PlaceRequest {
  readonly id: OrderId; // chosen by the caller; a saved ID throws OrderExistsError
  readonly items: readonly Item[]; // positive quantities; the catalog owns the prices
}

/** Coordinates quoting, stock reservation, payment, and order storage. */
export interface Checkout {
  /**
   * Quote, reserve, charge, and save a paid order, in this order.
   *
   * The quote happens before any effect. A failed charge releases the
   * reservation. A failed save refunds the charge and releases the
   * reservation. Every compensation runs, also when an earlier one fails.
   *
   * @throws InvalidOrderError the ID is empty, the order is empty, or a quantity is not positive.
   * @throws OrderExistsError an order with this ID is already saved; nothing changed.
   * @throws UnknownSkuError a product has no price; nothing changed.
   * @throws OutOfStockError stock cannot cover the order; nothing changed.
   * @throws PaymentDeclinedError the charge failed; the reservation was released.
   * @throws AggregateError a step failed and at least one compensation failed too.
   *   Its `errors` hold the step failure first, then each compensation failure,
   *   and the state of each failed compensation remains.
   */
  place(request: PlaceRequest): Order;
}

/** Make a checkout over the given catalog and boundaries. */
export function newCheckout(
  catalog: Catalog,
  inventory: Inventory,
  payments: Payments,
  orders: Orders,
): Checkout {
  return {
    place(request) {
      if (!request.id) {
        throw new InvalidOrderError("order ID is empty");
      }
      rejectSaved(orders, request.id);
      const total = catalog.quote(request.items);
      const reservation = inventory.reserve(request.items);
      let payment: PaymentId;
      try {
        payment = payments.charge(request.id, total);
      } catch (failure: unknown) {
        compensate(failure, [
          () => {
            inventory.release(reservation);
          },
        ]);
      }
      const order: Order = {
        id: request.id,
        items: request.items,
        total,
        status: "paid",
        reservation,
        payment,
      };
      try {
        orders.save(order);
      } catch (failure: unknown) {
        compensate(failure, [
          () => {
            payments.refund(payment);
          },
          () => {
            inventory.release(reservation);
          },
        ]);
      }
      return order;
    },
  };
}

/** Throw OrderExistsError when `orders` already holds `id`. */
function rejectSaved(orders: Orders, id: OrderId): void {
  try {
    orders.get(id);
  } catch (error: unknown) {
    if (error instanceof OrderNotFoundError) {
      return;
    }
    throw error;
  }
  throw new OrderExistsError(id);
}

/**
 * Run every compensation step, then throw the failure.
 *
 * When a step fails, the failure and each step failure leave together as one
 * AggregateError.
 */
function compensate(failure: unknown, steps: readonly (() => void)[]): never {
  const stepFailures: unknown[] = [];
  for (const step of steps) {
    try {
      step();
    } catch (stepFailure: unknown) {
      stepFailures.push(stepFailure);
    }
  }
  if (stepFailures.length > 0) {
    throw new AggregateError([failure, ...stepFailures], "compensation failed");
  }
  throw failure;
}
