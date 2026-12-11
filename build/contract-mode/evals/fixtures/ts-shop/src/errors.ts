/**
 * Errors of the shop. Every domain failure derives from `ShopError`.
 *
 * A programmer error, such as a wrong argument, stays a builtin like `RangeError`.
 */
export class AppError extends Error {
  override name = this.constructor.name;
}

/** Base class of the domain failures of the shop. */
export class ShopError extends AppError {}

/** The request breaks an order rule: empty order, missing ID, or a quantity that is not positive. */
export class InvalidOrderError extends ShopError {}

/** The catalog has no price for the requested product. */
export class UnknownSkuError extends ShopError {}

/** The available stock cannot cover the total quantity of a product. */
export class OutOfStockError extends ShopError {}

/** The account balance cannot cover the charge. */
export class PaymentDeclinedError extends ShopError {}

/** A payment key was reused with another amount. */
export class PaymentConflictError extends ShopError {}

/** No accepted charge has the payment ID. */
export class PaymentNotFoundError extends ShopError {}

/** The charge of this payment key was refunded; the key cannot be charged again. */
export class PaymentRefundedError extends ShopError {}

/** An order with this ID is already saved. */
export class OrderExistsError extends ShopError {}

/** No order with this ID is saved. */
export class OrderNotFoundError extends ShopError {}
