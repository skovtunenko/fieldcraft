"""Storage of paid orders in memory."""

import threading

from shop.errors import OrderExistsError, OrderNotFoundError
from shop.models import Order, OrderID


class MemoryOrders:
    """Stores orders in memory. It creates records and never updates them."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._orders: dict[OrderID, Order] = {}

    def save(self, order: Order) -> None:
        """Create the order record.

        Raises:
            OrderExistsError: an order with this ID is already saved.
        """
        with self._lock:
            if order.id in self._orders:
                raise OrderExistsError(order.id)
            self._orders[order.id] = order

    def get(self, order_id: OrderID) -> Order:
        """Return the saved order.

        Raises:
            OrderNotFoundError: no order with this ID is saved.
        """
        with self._lock:
            order = self._orders.get(order_id)
            if order is None:
                raise OrderNotFoundError(order_id)
            return order
