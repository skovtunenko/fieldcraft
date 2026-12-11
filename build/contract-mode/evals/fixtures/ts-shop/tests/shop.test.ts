/** Executed checks of the existing shop behavior. */
import { expect, it } from "vitest";

import { newCatalog } from "#app/catalog.ts";
import {
  newCheckout,
  type Inventory,
  type Orders,
  type Payments,
  type PlaceRequest,
} from "#app/checkout.ts";
import { demo } from "#app/demo.ts";
import {
  AppError,
  InvalidOrderError,
  OrderExistsError,
  OrderNotFoundError,
  OutOfStockError,
  PaymentConflictError,
  PaymentDeclinedError,
  PaymentNotFoundError,
  PaymentRefundedError,
  ShopError,
  UnknownSkuError,
} from "#app/errors.ts";
import { newMemoryInventory } from "#app/inventory.ts";
import { newMemoryOrders } from "#app/orders.ts";
import type { OrderStatus } from "#app/models.ts";
import { newMemoryGateway } from "#app/payment.ts";

const BOOK = "book";
const PEN = "pen";

function newShop(balance: number) {
  const inventory = newMemoryInventory(
    new Map([
      [BOOK, 4],
      [PEN, 10],
    ]),
  );
  const payments = newMemoryGateway(balance);
  const orders = newMemoryOrders();
  const catalog = newCatalog(
    new Map([
      [BOOK, 1200],
      [PEN, 200],
    ]),
  );
  const checkout = newCheckout(catalog, inventory, payments, orders);
  return { inventory, payments, orders, checkout };
}

function oneBook(id: string): PlaceRequest {
  return { id, items: [{ sku: BOOK, quantity: 1 }] };
}

function stock(shop: ReturnType<typeof newShop>): [number, number] {
  return [shop.inventory.available(BOOK), shop.inventory.available(PEN)];
}

it("place saves the quoted order and its references", () => {
  const shop = newShop(10000);
  const order = shop.checkout.place({
    id: "order-1",
    items: [
      { sku: BOOK, quantity: 1 },
      { sku: PEN, quantity: 2 },
      { sku: BOOK, quantity: 1 },
    ],
  });

  const paid: OrderStatus = "paid";
  expect([order.total, order.status]).toEqual([2800, paid]);
  expect(order.payment && order.reservation).toBeTruthy();
  expect(shop.orders.get("order-1")).toEqual(order);
  expect(stock(shop)).toEqual([2, 8]);
  expect(shop.payments.balance()).toBe(7200);
});

it.each<[string, PlaceRequest, new (message: string) => Error]>([
  [
    "missing ID",
    { id: "", items: [{ sku: BOOK, quantity: 1 }] },
    InvalidOrderError,
  ],
  ["empty items", { id: "x", items: [] }, InvalidOrderError],
  [
    "zero quantity",
    { id: "x", items: [{ sku: BOOK, quantity: 0 }] },
    InvalidOrderError,
  ],
  [
    "negative quantity",
    { id: "x", items: [{ sku: BOOK, quantity: -1 }] },
    InvalidOrderError,
  ],
  [
    "unknown product",
    { id: "x", items: [{ sku: "missing", quantity: 1 }] },
    UnknownSkuError,
  ],
  [
    "no stock",
    { id: "x", items: [{ sku: BOOK, quantity: 5 }] },
    OutOfStockError,
  ],
  [
    "repeated lines exceed stock",
    {
      id: "x",
      items: [
        { sku: BOOK, quantity: 3 },
        { sku: BOOK, quantity: 2 },
      ],
    },
    OutOfStockError,
  ],
  [
    "later product has no stock",
    {
      id: "x",
      items: [
        { sku: PEN, quantity: 1 },
        { sku: BOOK, quantity: 5 },
      ],
    },
    OutOfStockError,
  ],
])(
  "a rejected order (%s) leaves stock, balance, and orders untouched",
  (_name, request, expected) => {
    const shop = newShop(10000);

    expect(() => shop.checkout.place(request)).toThrow(expected);

    expect(stock(shop)).toEqual([4, 10]);
    expect(shop.payments.balance()).toBe(10000);
    expect(() => shop.orders.get(request.id)).toThrow(OrderNotFoundError);
  },
);

it("a declined payment releases stock", () => {
  const shop = newShop(100);

  expect(() => shop.checkout.place(oneBook("declined"))).toThrow(
    PaymentDeclinedError,
  );

  expect(shop.inventory.available(BOOK)).toBe(4);
  expect(shop.payments.balance()).toBe(100);
  expect(() => shop.orders.get("declined")).toThrow(OrderNotFoundError);
});

it("a repeated order ID is rejected before any effect", () => {
  const shop = newShop(10000);
  shop.checkout.place(oneBook("same"));

  expect(() => shop.checkout.place(oneBook("same"))).toThrow(OrderExistsError);

  expect(shop.inventory.available(BOOK)).toBe(3);
  expect(shop.payments.balance()).toBe(8800);
});

/** Orders whose save always fails; reads go to the wrapped store. */
function failingSave(orders: Orders, failure: Error): Orders {
  return {
    save: () => {
      throw failure;
    },
    get: (orderId) => orders.get(orderId),
  };
}

/** Payments whose refund always fails; charges go to the wrapped gateway. */
function failingRefund(payments: Payments, failure: Error): Payments {
  return {
    charge: (order, amount) => payments.charge(order, amount),
    refund: () => {
      throw failure;
    },
  };
}

/** Inventory whose release always fails; reservations go to the wrapped inventory. */
function failingRelease(inventory: Inventory, failure: Error): Inventory {
  return {
    reserve: (items) => inventory.reserve(items),
    release: () => {
      throw failure;
    },
  };
}

/** Orders whose read fails with `failure`. */
function failingGet(failure: Error): Orders {
  return {
    save: () => undefined,
    get: () => {
      throw failure;
    },
  };
}

it("a save failure refunds and releases", () => {
  const shop = newShop(10000);
  const saveFailure = new Error("storage unavailable");
  const checkout = newCheckout(
    newCatalog(new Map([[BOOK, 1200]])),
    shop.inventory,
    shop.payments,
    failingSave(shop.orders, saveFailure),
  );

  expect(() => checkout.place(oneBook("failed-save"))).toThrow(saveFailure);

  expect(shop.payments.balance()).toBe(10000);
  expect(shop.inventory.available(BOOK)).toBe(4);
  expect(() => shop.payments.charge("failed-save", 1200)).toThrow(
    PaymentRefundedError,
  );
  expect(() => shop.orders.get("failed-save")).toThrow(OrderNotFoundError);
});

it("every compensation runs and its failure stays visible", () => {
  const shop = newShop(10000);
  const [save, refund, release] = [
    new Error("save"),
    new Error("refund"),
    new Error("release"),
  ];
  const checkout = newCheckout(
    newCatalog(new Map([[BOOK, 1200]])),
    failingRelease(shop.inventory, release),
    failingRefund(shop.payments, refund),
    failingSave(shop.orders, save),
  );

  let raised: unknown;
  try {
    checkout.place(oneBook("cleanup-failed"));
  } catch (error: unknown) {
    raised = error;
  }

  expect(raised).toBeInstanceOf(AggregateError);
  expect(raised).toHaveProperty("errors", [save, refund, release]);
  expect(shop.payments.balance()).toBe(8800);
  expect(shop.inventory.available(BOOK)).toBe(3);
});

it("an unexpected read failure leaves place before any effect", () => {
  const shop = newShop(10000);
  const failure = new Error("storage unavailable");
  const checkout = newCheckout(
    newCatalog(new Map([[BOOK, 1200]])),
    shop.inventory,
    shop.payments,
    failingGet(failure),
  );

  expect(() => checkout.place(oneBook("x"))).toThrow(failure);

  expect(shop.inventory.available(BOOK)).toBe(4);
  expect(shop.payments.balance()).toBe(10000);
});

it("the catalog owns its prices", () => {
  const prices = new Map([[BOOK, 1200]]);
  const catalog = newCatalog(prices);
  prices.set(BOOK, 1);

  expect(catalog.quote([{ sku: BOOK, quantity: 1 }])).toBe(1200);
});

it("release and refund are idempotent", () => {
  const shop = newShop(10000);
  const reservation = shop.inventory.reserve([{ sku: BOOK, quantity: 1 }]);
  const payment = shop.payments.charge("x", 1200);

  expect(shop.payments.charge("x", 1200)).toBe(payment);
  expect(shop.payments.balance()).toBe(8800);
  expect(() => shop.payments.charge("x", 1300)).toThrow(PaymentConflictError);
  for (let n = 0; n < 2; n += 1) {
    shop.inventory.release(reservation);
    shop.payments.refund(payment);
  }

  expect(shop.inventory.available(BOOK)).toBe(4);
  expect(shop.payments.balance()).toBe(10000);
  expect(() => shop.payments.charge("x", 1200)).toThrow(PaymentRefundedError);
});

it.each<[string, () => unknown, new (message: string) => Error]>([
  [
    "a price that is not positive",
    () => newCatalog(new Map([[BOOK, 0]])),
    InvalidOrderError,
  ],
  [
    "a price without a product",
    () => newCatalog(new Map([["", 1]])),
    InvalidOrderError,
  ],
  [
    "a negative stock",
    () => newMemoryInventory(new Map([[BOOK, -1]])),
    InvalidOrderError,
  ],
  [
    "a stock without a product",
    () => newMemoryInventory(new Map([["", 1]])),
    InvalidOrderError,
  ],
  ["a negative balance", () => newMemoryGateway(-1), InvalidOrderError],
  [
    "a reservation of zero units",
    () => newShop(0).inventory.reserve([{ sku: BOOK, quantity: 0 }]),
    InvalidOrderError,
  ],
  [
    "an empty reservation",
    () => newShop(0).inventory.reserve([]),
    InvalidOrderError,
  ],
  [
    "a charge without an order ID",
    () => newShop(10).payments.charge("", 1),
    InvalidOrderError,
  ],
  [
    "a charge that is not positive",
    () => newShop(10).payments.charge("x", 0),
    InvalidOrderError,
  ],
  [
    "a refund of an unknown payment",
    () => {
      newShop(10).payments.refund("p-9");
    },
    PaymentNotFoundError,
  ],
  [
    "a second save of one order",
    () => {
      const orders = newMemoryOrders();
      const order = newShop(10000).checkout.place(oneBook("o"));
      orders.save(order);
      orders.save(order);
    },
    OrderExistsError,
  ],
])("the memory adapters reject %s", (_name, action, expected) => {
  expect(action).toThrow(expected);
});

it("releasing an unknown reservation changes nothing", () => {
  const shop = newShop(10000);
  shop.inventory.release("r-9");

  expect(stock(shop)).toEqual([4, 10]);
});

it("the demo buys two books", () => {
  expect(demo()).toBe(
    "order=demo-order status=paid total_cents=2400 stock=3 balance_cents=7600",
  );
});

it("a domain failure is a ShopError and an AppError with its own name", () => {
  const error = new OutOfStockError(BOOK);

  expect(error).toBeInstanceOf(ShopError);
  expect(error).toBeInstanceOf(AppError);
  expect([error.name, error.message]).toEqual(["OutOfStockError", BOOK]);
});

it("a refund finds its payment among several charges", () => {
  const shop = newShop(10000);
  shop.payments.charge("a", 1200);
  const second = shop.payments.charge("b", 200);
  shop.payments.refund(second);

  expect(shop.payments.balance()).toBe(8800);
});
