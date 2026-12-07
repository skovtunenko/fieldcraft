"""Catalog prices and checked quotes."""

from collections.abc import Mapping, Sequence

from shop.errors import InvalidOrderError, UnknownSKUError
from shop.models import SKU, Item, Money


class Catalog:
    """Owns the current prices. Checkout takes prices from this catalog only."""

    def __init__(self, prices: Mapping[SKU, Money]) -> None:
        for sku, price in prices.items():
            if not sku or price <= 0:
                raise InvalidOrderError(f"catalog price for {sku!r} must be positive")
        self._prices = dict(prices)

    def quote(self, items: Sequence[Item]) -> Money:
        """Return the total price without changing stock or taking payment.

        Raises:
            InvalidOrderError: the order is empty or a quantity is not positive.
            UnknownSKUError: a product has no price.
        """
        if not items:
            raise InvalidOrderError("order has no items")
        total = 0
        for item in items:
            if item.quantity <= 0:
                raise InvalidOrderError(f"quantity of {item.sku} must be positive")
            price = self._prices.get(item.sku)
            if price is None:
                raise UnknownSKUError(item.sku)
            total += price * item.quantity
        return Money(total)
