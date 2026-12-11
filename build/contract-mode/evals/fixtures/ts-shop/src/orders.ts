/** Storage of paid orders in memory. */
import { OrderExistsError, OrderNotFoundError } from "#app/errors.ts";
import type { Order, OrderId } from "#app/models.ts";

/** Stores orders in memory. It creates records and never updates them. */
export interface MemoryOrders {
  /**
   * Create the order record.
   *
   * @throws OrderExistsError an order with this ID is already saved.
   */
  save(order: Order): void;
  /**
   * Return the saved order.
   *
   * @throws OrderNotFoundError no order with this ID is saved.
   */
  get(orderId: OrderId): Order;
}

/** Make an empty memory store of orders. */
export function newMemoryOrders(): MemoryOrders {
  const orders = new Map<OrderId, Order>();
  return {
    save(order) {
      if (orders.has(order.id)) {
        throw new OrderExistsError(order.id);
      }
      orders.set(order.id, order);
    },
    get(orderId) {
      const order = orders.get(orderId);
      if (order === undefined) {
        throw new OrderNotFoundError(orderId);
      }
      return order;
    },
  };
}
