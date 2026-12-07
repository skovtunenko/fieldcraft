"""Atomic stock reservation and release in memory."""

import threading
from collections.abc import Mapping, Sequence

from shop.errors import InvalidOrderError, OutOfStockError
from shop.models import SKU, Item, ReservationID


class MemoryInventory:
    """Holds available stock and active reservations in memory."""

    def __init__(self, stock: Mapping[SKU, int]) -> None:
        for sku, quantity in stock.items():
            if not sku or quantity < 0:
                raise InvalidOrderError(f"stock of {sku!r} must not be negative")
        self._lock = threading.Lock()
        self._stock = dict(stock)
        self._reservations: dict[ReservationID, dict[SKU, int]] = {}
        self._next = 0

    def reserve(self, items: Sequence[Item]) -> ReservationID:
        """Take all requested units or none, repeated products included.

        Raises:
            InvalidOrderError: the order is empty or a quantity is not positive.
            OutOfStockError: the total quantity of a product is not available.
        """
        with self._lock:
            if not items:
                raise InvalidOrderError("order has no items")
            requested: dict[SKU, int] = {}
            for item in items:
                if not item.sku or item.quantity <= 0:
                    raise InvalidOrderError(f"quantity of {item.sku} must be positive")
                already = requested.get(item.sku, 0)
                # Compare before adding so that repeated products cannot oversell.
                if item.quantity > self._stock.get(item.sku, 0) - already:
                    raise OutOfStockError(item.sku)
                requested[item.sku] = already + item.quantity
            self._next += 1
            reservation = ReservationID(f"r-{self._next}")
            for sku, quantity in requested.items():
                self._stock[sku] -= quantity
            self._reservations[reservation] = requested
            return reservation

    def release(self, reservation: ReservationID) -> None:
        """Restore the held stock. Releasing an unknown reservation does nothing."""
        with self._lock:
            for sku, quantity in self._reservations.pop(reservation, {}).items():
                self._stock[sku] += quantity

    def available(self, sku: SKU) -> int:
        """Return the number of units that no reservation holds."""
        with self._lock:
            return self._stock.get(sku, 0)
