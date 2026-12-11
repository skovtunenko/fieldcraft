/** Composition root of the demo: one complete purchase with the memory adapters. */
import { newCatalog } from "#app/catalog.ts";
import { newCheckout } from "#app/checkout.ts";
import { newMemoryInventory } from "#app/inventory.ts";
import { newMemoryOrders } from "#app/orders.ts";
import { newMemoryGateway } from "#app/payment.ts";

/** Buy two books and return a line with the order, the stock, and the balance. */
export function demo(): string {
  const book = "book";
  const inventory = newMemoryInventory(new Map([[book, 5]]));
  const payments = newMemoryGateway(10000);
  const checkout = newCheckout(
    newCatalog(new Map([[book, 1200]])),
    inventory,
    payments,
    newMemoryOrders(),
  );
  const order = checkout.place({
    id: "demo-order",
    items: [{ sku: book, quantity: 2 }],
  });
  return `order=${order.id} status=${order.status} total_cents=${String(order.total)} stock=${String(inventory.available(book))} balance_cents=${String(payments.balance())}`;
}
