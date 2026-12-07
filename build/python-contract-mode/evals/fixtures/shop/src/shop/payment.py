"""Local charge, decline, and refund state."""

import threading
from dataclasses import dataclass, replace

from shop.errors import (
    InvalidOrderError,
    PaymentConflictError,
    PaymentDeclinedError,
    PaymentNotFoundError,
    PaymentRefundedError,
)
from shop.models import Money, OrderID, PaymentID


@dataclass(frozen=True)
class _Charge:
    payment: PaymentID
    amount: Money
    refunded: bool


class MemoryGateway:
    """Simulates the funded payment account of one customer.

    It makes no network calls and keeps charge and refund state in memory.
    """

    def __init__(self, balance: Money) -> None:
        if balance < 0:
            raise InvalidOrderError("balance must not be negative")
        self._lock = threading.Lock()
        self._balance = balance
        self._charges: dict[OrderID, _Charge] = {}
        self._next = 0

    def charge(self, order: OrderID, amount: Money) -> PaymentID:
        """Debit the amount, with the order ID as the idempotency key.

        An identical retry returns the first payment ID.

        Raises:
            InvalidOrderError: the order ID is empty or the amount is not positive.
            PaymentConflictError: the key was charged with another amount.
            PaymentRefundedError: the charge of the key was refunded.
            PaymentDeclinedError: the balance cannot cover the amount.
        """
        with self._lock:
            if not order or amount <= 0:
                raise InvalidOrderError("charge needs an order ID and a positive amount")
            previous = self._charges.get(order)
            if previous is not None:
                if previous.amount != amount:
                    raise PaymentConflictError(order)
                if previous.refunded:
                    raise PaymentRefundedError(order)
                return previous.payment
            if amount > self._balance:
                raise PaymentDeclinedError(order)
            self._next += 1
            payment = PaymentID(f"p-{self._next}")
            self._balance = Money(self._balance - amount)
            self._charges[order] = _Charge(payment=payment, amount=amount, refunded=False)
            return payment

    def refund(self, payment: PaymentID) -> None:
        """Restore the full charge once. A repeated refund succeeds and changes nothing.

        Raises:
            PaymentNotFoundError: no charge has this payment ID.
        """
        with self._lock:
            for order, charge in self._charges.items():
                if charge.payment != payment:
                    continue
                if not charge.refunded:
                    self._balance = Money(self._balance + charge.amount)
                    self._charges[order] = replace(charge, refunded=True)
                return
            raise PaymentNotFoundError(payment)

    def balance(self) -> Money:
        """Return the remaining account balance."""
        with self._lock:
            return self._balance
