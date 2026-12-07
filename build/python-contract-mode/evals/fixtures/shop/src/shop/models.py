"""Identifiers, money, and the order records that the shop modules share."""

from dataclasses import dataclass
from enum import StrEnum
from typing import NewType

SKU = NewType("SKU", str)
"""Identifies a product in the catalog."""

Money = NewType("Money", int)
"""An amount in euro cents."""

OrderID = NewType("OrderID", str)
"""Chosen by the caller; it also identifies the payment request of the order."""

ReservationID = NewType("ReservationID", str)
"""Identifies stock held for an order."""

PaymentID = NewType("PaymentID", str)
"""Identifies one accepted charge."""


@dataclass(frozen=True)
class Item:
    """A requested quantity of one product."""

    sku: SKU
    quantity: int  # units requested; must be positive


class OrderStatus(StrEnum):
    """The recorded lifecycle state of an order."""

    PAID = "paid"


@dataclass(frozen=True)
class Order:
    """A paid order with the references that reconcile its stock and payment."""

    id: OrderID
    items: tuple[Item, ...]
    total: Money  # the quoted amount
    status: OrderStatus
    reservation: ReservationID  # the stock that the order holds
    payment: PaymentID  # the accepted charge of the order
