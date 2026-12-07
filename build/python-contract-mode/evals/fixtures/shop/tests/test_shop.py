"""Executed checks of the existing shop behavior."""

from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

import pytest

from shop.catalog import Catalog
from shop.checkout import Checkout, Inventory, Orders, Payments, PlaceRequest
from shop.errors import (
    InvalidOrderError,
    OrderExistsError,
    OrderNotFoundError,
    OutOfStockError,
    PaymentConflictError,
    PaymentDeclinedError,
    PaymentRefundedError,
    UnknownSKUError,
)
from shop.inventory import MemoryInventory
from shop.models import SKU, Item, Money, Order, OrderID, OrderStatus, PaymentID, ReservationID
from shop.orders import MemoryOrders
from shop.payment import MemoryGateway

BOOK = SKU("book")
PEN = SKU("pen")


@dataclass(frozen=True)
class Shop:
    inventory: MemoryInventory
    payments: MemoryGateway
    orders: MemoryOrders
    checkout: Checkout


def new_shop(balance: int) -> Shop:
    inventory = MemoryInventory({BOOK: 4, PEN: 10})
    payments = MemoryGateway(Money(balance))
    orders = MemoryOrders()
    catalog = Catalog({BOOK: Money(1200), PEN: Money(200)})
    return Shop(inventory, payments, orders, Checkout(catalog, inventory, payments, orders))


def one_book(order_id: str) -> PlaceRequest:
    return PlaceRequest(id=OrderID(order_id), items=(Item(sku=BOOK, quantity=1),))


def test_place_saves_the_quoted_order_and_its_references() -> None:
    shop = new_shop(10000)
    request = PlaceRequest(
        id=OrderID("order-1"),
        items=(Item(sku=BOOK, quantity=1), Item(sku=PEN, quantity=2), Item(sku=BOOK, quantity=1)),
    )

    order = shop.checkout.place(request)

    assert order.total == 2800
    assert order.status is OrderStatus.PAID
    assert order.payment and order.reservation
    assert shop.orders.get(OrderID("order-1")) == order
    assert (shop.inventory.available(BOOK), shop.inventory.available(PEN)) == (2, 8)
    assert shop.payments.balance() == 7200


@pytest.mark.parametrize(
    ("request_", "expected"),
    [
        pytest.param(
            PlaceRequest(id=OrderID(""), items=(Item(sku=BOOK, quantity=1),)), InvalidOrderError, id="missing ID"
        ),
        pytest.param(PlaceRequest(id=OrderID("x"), items=()), InvalidOrderError, id="empty items"),
        pytest.param(
            PlaceRequest(id=OrderID("x"), items=(Item(sku=BOOK, quantity=0),)), InvalidOrderError, id="zero quantity"
        ),
        pytest.param(
            PlaceRequest(id=OrderID("x"), items=(Item(sku=BOOK, quantity=-1),)),
            InvalidOrderError,
            id="negative quantity",
        ),
        pytest.param(
            PlaceRequest(id=OrderID("x"), items=(Item(sku=SKU("missing"), quantity=1),)),
            UnknownSKUError,
            id="unknown product",
        ),
        pytest.param(
            PlaceRequest(id=OrderID("x"), items=(Item(sku=BOOK, quantity=5),)), OutOfStockError, id="no stock"
        ),
        pytest.param(
            PlaceRequest(id=OrderID("x"), items=(Item(sku=BOOK, quantity=3), Item(sku=BOOK, quantity=2))),
            OutOfStockError,
            id="repeated lines exceed stock",
        ),
        pytest.param(
            PlaceRequest(id=OrderID("x"), items=(Item(sku=PEN, quantity=1), Item(sku=BOOK, quantity=5))),
            OutOfStockError,
            id="later product has no stock",
        ),
    ],
)
def test_rejected_orders_leave_stock_balance_and_orders_untouched(
    request_: PlaceRequest, expected: type[Exception]
) -> None:
    shop = new_shop(10000)

    with pytest.raises(expected):
        shop.checkout.place(request_)

    assert (shop.inventory.available(BOOK), shop.inventory.available(PEN)) == (4, 10)
    assert shop.payments.balance() == 10000
    with pytest.raises(OrderNotFoundError):
        shop.orders.get(request_.id)


def test_declined_payment_releases_stock() -> None:
    shop = new_shop(100)

    with pytest.raises(PaymentDeclinedError):
        shop.checkout.place(one_book("declined"))

    assert shop.inventory.available(BOOK) == 4
    assert shop.payments.balance() == 100
    with pytest.raises(OrderNotFoundError):
        shop.orders.get(OrderID("declined"))


def test_repeated_order_id_is_rejected_before_any_effect() -> None:
    shop = new_shop(10000)
    shop.checkout.place(one_book("same"))

    with pytest.raises(OrderExistsError):
        shop.checkout.place(one_book("same"))

    assert shop.inventory.available(BOOK) == 3
    assert shop.payments.balance() == 8800


class FailingSave:
    """Orders whose save always fails; reads go to the wrapped store."""

    def __init__(self, orders: Orders, failure: Exception) -> None:
        self._orders = orders
        self._failure = failure

    def save(self, order: Order) -> None:
        raise self._failure

    def get(self, order_id: OrderID) -> Order:
        return self._orders.get(order_id)


class FailingRefund:
    """Payments whose refund always fails; charges go to the wrapped gateway."""

    def __init__(self, payments: Payments, failure: Exception) -> None:
        self._payments = payments
        self._failure = failure

    def charge(self, order: OrderID, amount: Money) -> PaymentID:
        return self._payments.charge(order, amount)

    def refund(self, payment: PaymentID) -> None:
        raise self._failure


class FailingRelease:
    """Inventory whose release always fails; reservations go to the wrapped inventory."""

    def __init__(self, inventory: Inventory, failure: Exception) -> None:
        self._inventory = inventory
        self._failure = failure

    def reserve(self, items: Sequence[Item]) -> ReservationID:
        return self._inventory.reserve(items)

    def release(self, reservation: ReservationID) -> None:
        raise self._failure


def test_save_failure_refunds_and_releases() -> None:
    shop = new_shop(10000)
    save_failure = OSError("storage unavailable")
    catalog = Catalog({BOOK: Money(1200)})
    checkout = Checkout(catalog, shop.inventory, shop.payments, FailingSave(shop.orders, save_failure))

    with pytest.raises(OSError) as raised:
        checkout.place(one_book("failed-save"))

    assert raised.value is save_failure
    assert shop.payments.balance() == 10000
    assert shop.inventory.available(BOOK) == 4
    with pytest.raises(PaymentRefundedError):
        shop.payments.charge(OrderID("failed-save"), Money(1200))
    with pytest.raises(OrderNotFoundError):
        shop.orders.get(OrderID("failed-save"))


def test_every_compensation_runs_and_its_failure_stays_visible() -> None:
    shop = new_shop(10000)
    save, refund, release = OSError("save"), OSError("refund"), OSError("release")
    checkout = Checkout(
        Catalog({BOOK: Money(1200)}),
        FailingRelease(shop.inventory, release),
        FailingRefund(shop.payments, refund),
        FailingSave(shop.orders, save),
    )

    with pytest.raises(ExceptionGroup) as raised:
        checkout.place(one_book("cleanup-failed"))

    assert raised.value.exceptions == (save, refund, release)
    assert shop.payments.balance() == 8800
    assert shop.inventory.available(BOOK) == 3


def test_concurrent_repeated_request_is_rejected_without_extra_effects() -> None:
    shop = new_shop(10000)

    def attempt() -> Exception | None:
        try:
            shop.checkout.place(one_book("same-order"))
        except OrderExistsError as error:
            return error
        return None

    with ThreadPoolExecutor(max_workers=12) as pool:
        results = list(pool.map(lambda _: attempt(), range(12)))

    assert results.count(None) == 1
    assert shop.inventory.available(BOOK) == 3
    assert shop.payments.balance() == 8800


def test_catalog_owns_its_prices() -> None:
    prices = {BOOK: Money(1200)}
    catalog = Catalog(prices)
    prices[BOOK] = Money(1)

    assert catalog.quote([Item(sku=BOOK, quantity=1)]) == 1200


def test_release_and_refund_are_idempotent() -> None:
    shop = new_shop(10000)
    reservation = shop.inventory.reserve([Item(sku=BOOK, quantity=1)])
    payment = shop.payments.charge(OrderID("x"), Money(1200))

    assert shop.payments.charge(OrderID("x"), Money(1200)) == payment
    assert shop.payments.balance() == 8800
    with pytest.raises(PaymentConflictError):
        shop.payments.charge(OrderID("x"), Money(1300))
    for _ in range(2):
        shop.inventory.release(reservation)
        shop.payments.refund(payment)

    assert shop.inventory.available(BOOK) == 4
    assert shop.payments.balance() == 10000
    with pytest.raises(PaymentRefundedError):
        shop.payments.charge(OrderID("x"), Money(1200))
