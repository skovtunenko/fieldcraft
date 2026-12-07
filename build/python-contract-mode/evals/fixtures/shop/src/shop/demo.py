"""Composition root of the demo: one complete purchase with the memory adapters."""

from shop.catalog import Catalog
from shop.checkout import Checkout, PlaceRequest
from shop.inventory import MemoryInventory
from shop.models import SKU, Item, Money, OrderID
from shop.orders import MemoryOrders
from shop.payment import MemoryGateway


def main() -> None:
    """Buy two books and print the order, the stock, and the balance."""
    book = SKU("book")
    catalog = Catalog({book: Money(1200)})
    inventory = MemoryInventory({book: 5})
    payments = MemoryGateway(Money(10000))
    checkout = Checkout(catalog, inventory, payments, MemoryOrders())
    order = checkout.place(PlaceRequest(id=OrderID("demo-order"), items=(Item(sku=book, quantity=2),)))
    print(
        f"order={order.id} status={order.status} total_cents={order.total} "
        f"stock={inventory.available(book)} balance_cents={payments.balance()}"
    )
