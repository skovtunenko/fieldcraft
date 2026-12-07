"""Exceptions of the shop. Every domain failure derives from ShopError."""


class ShopError(Exception):
    """Base class of the domain failures of the shop."""


class InvalidOrderError(ShopError):
    """The request breaks an order rule: empty order, missing ID, or a non-positive quantity."""


class UnknownSKUError(ShopError):
    """The catalog has no price for the requested product."""


class OutOfStockError(ShopError):
    """The available stock cannot cover the total quantity of a product."""


class PaymentDeclinedError(ShopError):
    """The account balance cannot cover the charge."""


class PaymentConflictError(ShopError):
    """A payment key was reused with another amount."""


class PaymentNotFoundError(ShopError):
    """No accepted charge has the payment ID."""


class PaymentRefundedError(ShopError):
    """The charge of this payment key was refunded; the key cannot be charged again."""


class OrderExistsError(ShopError):
    """An order with this ID is already saved."""


class OrderNotFoundError(ShopError):
    """No order with this ID is saved."""
