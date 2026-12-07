"""Consumer protocols and the order placement flow."""

import threading
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from functools import partial
from typing import NoReturn, Protocol

from shop.catalog import Catalog
from shop.errors import InvalidOrderError, OrderExistsError, OrderNotFoundError
from shop.models import Item, Money, Order, OrderID, OrderStatus, PaymentID, ReservationID


class Inventory(Protocol):
    """Owns the stock that checkout reserves."""

    def reserve(self, items: Sequence[Item]) -> ReservationID: ...

    def release(self, reservation: ReservationID) -> None: ...


class Payments(Protocol):
    """Accepts and compensates payments."""

    def charge(self, order: OrderID, amount: Money) -> PaymentID: ...

    def refund(self, payment: PaymentID) -> None: ...


class Orders(Protocol):
    """Stores and reads the paid orders that checkout produces."""

    def save(self, order: Order) -> None: ...

    def get(self, order_id: OrderID) -> Order: ...


@dataclass(frozen=True)
class PlaceRequest:
    """Identifies an order and the products to buy."""

    id: OrderID  # chosen by the caller; a saved ID raises OrderExistsError
    items: tuple[Item, ...]  # positive quantities; the catalog owns the prices


class Checkout:
    """Coordinates quoting, stock reservation, payment, and order storage.

    One Checkout serializes placement, so that a repeated order ID cannot
    reserve stock twice.
    """

    def __init__(self, catalog: Catalog, inventory: Inventory, payments: Payments, orders: Orders) -> None:
        self._lock = threading.Lock()
        self._catalog = catalog
        self._inventory = inventory
        self._payments = payments
        self._orders = orders

    def place(self, request: PlaceRequest) -> Order:
        """Quote, reserve, charge, and save a paid order, in this order.

        The quote happens before any effect. A failed charge releases the
        reservation. A failed save refunds the charge and releases the
        reservation. Every compensation runs, also when an earlier one fails.

        Raises:
            InvalidOrderError: the ID is empty, the order is empty, or a quantity is not positive.
            OrderExistsError: an order with this ID is already saved; nothing changed.
            UnknownSKUError: a product has no price; nothing changed.
            OutOfStockError: stock cannot cover the order; nothing changed.
            PaymentDeclinedError: the charge failed; the reservation was released.
            ExceptionGroup: a step failed and at least one compensation failed too. The
                group holds the step failure first, then each compensation failure, and
                the state of each failed compensation remains.
        """
        with self._lock:
            if not request.id:
                raise InvalidOrderError("order ID is empty")
            try:
                self._orders.get(request.id)
            except OrderNotFoundError:
                pass
            else:
                raise OrderExistsError(request.id)
            total = self._catalog.quote(request.items)
            reservation = self._inventory.reserve(request.items)
            try:
                payment = self._payments.charge(request.id, total)
            except Exception as failure:
                _compensate(failure, [partial(self._inventory.release, reservation)])
            order = Order(
                id=request.id,
                items=request.items,
                total=total,
                status=OrderStatus.PAID,
                reservation=reservation,
                payment=payment,
            )
            try:
                self._orders.save(order)
            except Exception as failure:
                _compensate(
                    failure,
                    [
                        partial(self._payments.refund, payment),
                        partial(self._inventory.release, reservation),
                    ],
                )
            return order


def _compensate(failure: Exception, steps: Sequence[Callable[[], None]]) -> NoReturn:
    """Run every compensation step, then raise the failure.

    When a step fails, the failure and each step failure leave together as one
    ExceptionGroup.
    """
    step_failures: list[Exception] = []
    for step in steps:
        try:
            step()
        except Exception as step_failure:
            step_failures.append(step_failure)
    if step_failures:
        raise ExceptionGroup("compensation failed", [failure, *step_failures])
    raise failure
