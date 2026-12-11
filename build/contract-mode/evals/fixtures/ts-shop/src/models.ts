/**
 * Identifiers, money, and the order records that the shop modules share.
 *
 * Each identifier carries an optional brand: a plain literal fits it, but an
 * identifier of one kind does not fit another kind.
 */

/** Identifies a product in the catalog. */
export type Sku = string & { readonly brand?: "Sku" };

/** An amount in euro cents; always an integer. */
export type Money = number & { readonly unit?: "euro-cents" };

/** Chosen by the caller; it also identifies the payment request of the order. */
export type OrderId = string & { readonly brand?: "OrderId" };

/** Identifies stock held for an order. */
export type ReservationId = string & { readonly brand?: "ReservationId" };

/** Identifies one accepted charge. */
export type PaymentId = string & { readonly brand?: "PaymentId" };

/** A requested quantity of one product. */
export interface Item {
  readonly sku: Sku;
  readonly quantity: number; // units requested; must be a positive integer
}

/** The recorded lifecycle state of an order. */
export type OrderStatus = "paid";

/** A paid order with the references that reconcile its stock and payment. */
export interface Order {
  readonly id: OrderId;
  readonly items: readonly Item[];
  readonly total: Money; // the quoted amount
  readonly status: OrderStatus;
  readonly reservation: ReservationId; // the stock that the order holds
  readonly payment: PaymentId; // the accepted charge of the order
}
