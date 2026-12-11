/** Local charge, decline, and refund state. */
import {
  InvalidOrderError,
  PaymentConflictError,
  PaymentDeclinedError,
  PaymentNotFoundError,
  PaymentRefundedError,
} from "#app/errors.ts";
import type { Money, OrderId, PaymentId } from "#app/models.ts";

interface Charge {
  readonly payment: PaymentId;
  readonly amount: Money;
  readonly refunded: boolean;
}

/**
 * Simulates the funded payment account of one customer.
 *
 * It makes no network calls and keeps charge and refund state in memory.
 */
export interface MemoryGateway {
  /**
   * Debit the amount, with the order ID as the idempotency key.
   * An identical retry returns the first payment ID.
   *
   * @throws InvalidOrderError the order ID is empty or the amount is not positive.
   * @throws PaymentConflictError the key was charged with another amount.
   * @throws PaymentRefundedError the charge of the key was refunded.
   * @throws PaymentDeclinedError the balance cannot cover the amount.
   */
  charge(order: OrderId, amount: Money): PaymentId;
  /**
   * Restore the full charge once. A repeated refund succeeds and changes nothing.
   *
   * @throws PaymentNotFoundError no charge has this payment ID.
   */
  refund(payment: PaymentId): void;
  /** Return the remaining account balance. */
  balance(): Money;
}

/** Make a gateway whose account holds `initial`; it must not be negative. */
export function newMemoryGateway(initial: Money): MemoryGateway {
  if (initial < 0) {
    throw new InvalidOrderError("balance must not be negative");
  }
  let balance = initial;
  const charges = new Map<OrderId, Charge>();
  let next = 0;
  return {
    charge(order, amount) {
      if (!order || amount <= 0) {
        throw new InvalidOrderError(
          "charge needs an order ID and a positive amount",
        );
      }
      const previous = charges.get(order);
      if (previous !== undefined) {
        return repeatedCharge(previous, order, amount);
      }
      if (amount > balance) {
        throw new PaymentDeclinedError(order);
      }
      next += 1;
      const payment = `p-${String(next)}`;
      balance -= amount;
      charges.set(order, { payment, amount, refunded: false });
      return payment;
    },
    refund(payment) {
      for (const [order, charge] of charges) {
        if (charge.payment !== payment) {
          continue;
        }
        if (!charge.refunded) {
          balance += charge.amount;
          charges.set(order, { ...charge, refunded: true });
        }
        return;
      }
      throw new PaymentNotFoundError(payment);
    },
    balance() {
      return balance;
    },
  };
}

/** Return the payment of an identical retry, or throw why the key cannot be charged. */
function repeatedCharge(
  previous: Charge,
  order: OrderId,
  amount: Money,
): PaymentId {
  if (previous.amount !== amount) {
    throw new PaymentConflictError(order);
  }
  if (previous.refunded) {
    throw new PaymentRefundedError(order);
  }
  return previous.payment;
}
