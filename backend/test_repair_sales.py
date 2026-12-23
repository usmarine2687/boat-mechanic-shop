import os
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker

with patch.dict(os.environ, {"DATABASE_URL": "sqlite://"}):
    import main
import models
from schemas import EngineStockCreate, RepairCreate, RepairUpdate, RepairPaymentCreate, RepairPaymentVoid


class RepairSalesTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        models.Base.metadata.create_all(self.engine)
        self.db = sessionmaker(bind=self.engine, autoflush=False)()
        customer = models.Customer(name="Customer")
        boat = models.Boat(registration_number="B1", owner=customer)
        self.db.add_all([customer, boat])
        self.db.commit()
        self.customer_id = customer.id
        self.boat_id = boat.id
        self.stock_id = main.create_engine_stock(EngineStockCreate(
            serial_numbers=["SERIAL"], model="M1", condition="Used", year=2020, selling_price=1000,
        ), self.db)[0].id

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def ticket(self):
        return main.create_repair(RepairCreate(
            boat_id=self.boat_id, customer_id=self.customer_id, description="Sale", tax_rate=10,
            engine_sales=[{"engine_id": self.stock_id, "price_cents": 100000}],
        ), self.db)

    def payment(self, repair_id, kind, amount, key, day="2026-01-01"):
        return main.create_repair_payment(repair_id, RepairPaymentCreate(
            kind=kind, amount_cents=amount, payment_date=day, idempotency_key=key,
        ), self.db)

    def test_reserve_pay_complete_refund_and_repay(self):
        ticket = self.ticket()
        self.assertEqual((ticket.engine_subtotal, ticket.tax_amount, ticket.total), (1000, 100, 1100))
        self.assertEqual(self.db.get(models.Engine, self.stock_id).status, "reserved")
        with self.assertRaises(HTTPException):
            main.update_repair(ticket.id, RepairUpdate(status="COMPLETE"), self.db)
        self.db.rollback()
        ticket = self.payment(ticket.id, "payment", 20000, "deposit-1")
        self.assertEqual((ticket.payment_status, ticket.balance_cents), ("partial", 90000))
        self.assertEqual(ticket.payments[0].recognition_engine_cents, 0)
        ticket = self.payment(ticket.id, "payment", 90000, "balance-1", "2026-01-02")
        self.assertEqual(ticket.payment_status, "paid")
        self.assertEqual(ticket.payments[-1].recognition_engine_cents, 100000)
        self.assertEqual(ticket.payments[-1].recognition_tax_cents, 10000)
        self.assertEqual(ticket.engine_sales[0].engine.status, "sold")
        self.assertEqual(ticket.status.value, "OPEN")
        ticket = main.update_repair(ticket.id, RepairUpdate(status="COMPLETE"), self.db)
        with self.assertRaises(HTTPException):
            self.payment(ticket.id, "refund", 11000, "refund-1", "2026-01-03")
        self.db.rollback()
        ticket = main.update_repair(ticket.id, RepairUpdate(status="AWAITING_PAYMENT"), self.db)
        ticket = self.payment(ticket.id, "refund", 11000, "refund-1", "2026-01-03")
        self.assertEqual((ticket.balance_cents, ticket.engine_sales[0].engine.status), (11000, "sold"))
        self.assertEqual(ticket.payments[-1].recognition_engine_cents, -10000)
        ticket = self.payment(ticket.id, "payment", 11000, "repayment-1", "2026-01-04")
        self.assertEqual(ticket.payments[-1].recognition_engine_cents, 10000)
        self.assertEqual(ticket.payment_status, "paid")

    def test_release_reservation_and_prevent_double_sale(self):
        first = self.ticket()
        with self.assertRaises(HTTPException):
            self.ticket()
        self.db.rollback()
        first = main.update_repair(first.id, RepairUpdate(status="CANCELLED"), self.db)
        self.assertEqual(first.engine_sales[0].engine.status, "in_stock")
        second = self.ticket()
        self.assertEqual(second.engine_sales[0].engine.status, "reserved")
        with self.assertRaises(HTTPException):
            main.update_repair(first.id, RepairUpdate(status="OPEN"), self.db)

    def test_payment_retries_and_voids_are_auditable(self):
        ticket = self.ticket()
        ticket = self.payment(ticket.id, "payment", 20000, "deposit-1")
        ticket = self.payment(ticket.id, "payment", 20000, "deposit-1")
        self.assertEqual(len(ticket.payments), 1)
        ticket = main.void_repair_payment(ticket.id, ticket.payments[0].id, RepairPaymentVoid(
            payment_date="2026-01-02", notes="Entry correction", idempotency_key="void-entry-1",
        ), self.db)
        self.assertEqual(ticket.paid_cents, 0)
        self.assertEqual(ticket.payments[-1].reversal_of_id, ticket.payments[0].id)

    def test_receipt_response_and_invoice_include_sale_and_balance(self):
        ticket = self.ticket()
        ticket = self.payment(ticket.id, "payment", 20000, "deposit-1")
        serialized = main.RepairResponse.model_validate(ticket)
        self.assertEqual(serialized.engine_sales[0].engine.serial_number, "SERIAL")
        self.assertEqual(serialized.balance_cents, 90000)
        response = main.generate_invoice(ticket.id, db=self.db)
        import asyncio
        import pymupdf
        async def collect():
            return b"".join([chunk async for chunk in response.body_iterator])
        content = asyncio.run(collect())
        with pymupdf.open(stream=content, filetype="pdf") as document:
            text = "".join(page.get_text() for page in document)
        self.assertIn("Engine Sale", text)
        self.assertIn("SERIAL", text)
        self.assertIn("$900.00", text)

    def test_partial_repayment_after_refund_stays_unearned_until_paid(self):
        ticket = self.ticket()
        ticket = self.payment(ticket.id, "payment", 110000, "payment-full", "2026-01-01")
        ticket = self.payment(ticket.id, "refund", 11000, "refund-full", "2026-02-01")
        ticket = self.payment(ticket.id, "payment", 5000, "repayment-first", "2026-03-01")
        self.assertEqual(ticket.payments[-1].recognition_engine_cents, 0)
        ticket = self.payment(ticket.id, "payment", 6000, "repayment-last", "2026-04-01")
        self.assertEqual(ticket.payments[-1].recognition_engine_cents, 10000)
        self.assertEqual(ticket.payments[-1].recognition_tax_cents, 1000)

    def old_engine(self):
        old = models.Engine(engine_type=models.EngineType.OUTBOARD, serial_number="OLD",
                            current_boat_id=self.boat_id, status="installed")
        self.db.add(old)
        self.db.commit()
        return old

    def test_trade_in_applies_only_when_paid_and_reduces_tax(self):
        old = self.old_engine()
        ticket = main.create_repair(RepairCreate(
            boat_id=self.boat_id, customer_id=self.customer_id, description="Sale", tax_rate=10,
            engine_sales=[{"engine_id": self.stock_id, "price_cents": 100000,
                           "old_engine_id": old.id, "old_engine_disposition": "trade", "trade_in_cents": 20000}],
        ), self.db)
        self.assertEqual((ticket.engine_subtotal, ticket.tax_amount, ticket.total), (800, 80, 880))
        self.assertEqual((old.current_boat_id, old.status), (self.boat_id, "installed"))
        ticket = self.payment(ticket.id, "payment", 88000, "trade-payment")
        self.assertEqual((old.current_boat_id, old.status, old.stock_managed, old.condition), (None, "in_stock", True, "Used"))
        self.assertEqual(ticket.engine_sales[0].engine.current_boat_id, self.boat_id)
        self.assertTrue(ticket.engine_sales[0].disposition_applied)
        serialized = main.RepairResponse.model_validate(ticket)
        self.assertEqual((serialized.trade_in_total, serialized.engine_sales[0].old_engine.serial_number), (200, "OLD"))
        import asyncio
        import pymupdf
        response = main.generate_invoice(ticket.id, db=self.db)
        async def collect():
            return b"".join([chunk async for chunk in response.body_iterator])
        with pymupdf.open(stream=asyncio.run(collect()), filetype="pdf") as document:
            invoice_text = "".join(page.get_text() for page in document)
        self.assertIn("Engine Trade-In", invoice_text)
        self.assertIn("-$200.00", invoice_text)
        self.assertIn("$880.00", invoice_text)

    def test_zero_price_sale_attaches_on_creation(self):
        ticket = main.create_repair(RepairCreate(
            boat_id=self.boat_id, customer_id=self.customer_id, description="Sale",
            engine_sales=[{"engine_id": self.stock_id, "price_cents": 0}],
        ), self.db)
        self.assertTrue(ticket.engine_sales[0].sold)
        self.assertEqual(self.db.get(models.Engine, self.stock_id).current_boat_id, self.boat_id)

    def test_previously_sold_engine_can_be_traded_and_resold(self):
        first = self.ticket()
        self.payment(first.id, "payment", 110000, "first-sale-payment")
        replacement = main.create_engine_stock(EngineStockCreate(
            serial_numbers=["NEW"], model="M2",
        ), self.db)[0]
        second = main.create_repair(RepairCreate(
            boat_id=self.boat_id, customer_id=self.customer_id, description="Replacement",
            engine_sales=[{"engine_id": replacement.id, "price_cents": 100000,
                           "old_engine_id": self.stock_id, "old_engine_disposition": "trade", "trade_in_cents": 20000}],
        ), self.db)
        self.payment(second.id, "payment", 80000, "replacement-payment")
        first_sale = self.db.get(models.RepairEngineSale, first.engine_sales[0].id)
        self.assertFalse(first_sale.active)
        first_sale.disposition_applied = False
        first_sale.old_engine_disposition = None
        self.db.commit()
        with self.assertRaises(HTTPException):
            main.update_repair(first.id, RepairUpdate(engine_sales=[{
                "engine_id": self.stock_id, "price_cents": 100000, "old_engine_disposition": "none",
            }]), self.db)
        self.db.rollback()
        self.assertEqual(self.db.get(models.Engine, self.stock_id).status, "in_stock")
        third = main.create_repair(RepairCreate(
            boat_id=self.boat_id, customer_id=self.customer_id, description="Resale",
            engine_sales=[{"engine_id": self.stock_id, "price_cents": 30000,
                           "old_engine_disposition": "none"}],
        ), self.db)
        self.payment(third.id, "payment", 30000, "resale-payment")
        self.assertEqual(self.db.get(models.Engine, self.stock_id).status, "sold")

    def test_cancelled_trade_leaves_engine_attached(self):
        old = self.old_engine()
        ticket = main.create_repair(RepairCreate(
            boat_id=self.boat_id, customer_id=self.customer_id, description="Sale",
            engine_sales=[{"engine_id": self.stock_id, "price_cents": 100000,
                           "old_engine_id": old.id, "old_engine_disposition": "trade", "trade_in_cents": 20000}],
        ), self.db)
        main.update_repair(ticket.id, RepairUpdate(status="CANCELLED"), self.db)
        self.assertEqual((old.current_boat_id, old.status), (self.boat_id, "installed"))
        self.assertEqual(self.db.get(models.Engine, self.stock_id).status, "in_stock")

    def test_sale_rejects_an_old_engine_on_another_boat(self):
        other_boat = models.Boat(registration_number="B2")
        old = models.Engine(engine_type=models.EngineType.OUTBOARD, serial_number="OTHER", current_boat=other_boat)
        self.db.add_all([other_boat, old])
        self.db.commit()
        ticket = main.create_repair(RepairCreate(
            boat_id=self.boat_id, customer_id=self.customer_id, description="Sale",
            engine_sales=[{"engine_id": self.stock_id, "price_cents": 100000,
                           "old_engine_id": old.id, "old_engine_disposition": "scrap"}],
        ), self.db)
        with self.assertRaises(HTTPException):
            self.payment(ticket.id, "payment", 100000, "wrong-boat-payment")
        self.db.rollback()
        self.assertEqual(old.current_boat_id, other_boat.id)
        self.assertEqual(self.db.get(models.Engine, self.stock_id).status, "reserved")

    def check_disposition(self, disposition, expected):
        old = self.old_engine()
        ticket = self.ticket()
        with self.assertRaises(HTTPException):
            self.payment(ticket.id, "payment", 110000, "unselected-payment")
        self.db.rollback()
        ticket = main.update_repair(ticket.id, RepairUpdate(engine_sales=[{
            "engine_id": self.stock_id, "price_cents": 100000,
            "old_engine_id": old.id, "old_engine_disposition": disposition,
        }]), self.db)
        self.payment(ticket.id, "payment", 110000, "selected-payment")
        self.assertEqual((old.current_boat_id, old.status, old.stock_managed), (None, expected, False))

    def test_customer_keeps_old_engine(self):
        self.check_disposition("customer", "removed")

    def test_old_engine_sent_to_scrap(self):
        self.check_disposition("scrap", "scrapped")

    def test_existing_sale_requires_refund_before_trade_credit_and_reconciles_income(self):
        ticket = main.create_repair(RepairCreate(
            boat_id=self.boat_id, customer_id=self.customer_id, description="Sale", tax_rate=10,
            labor_hours=1, labor_rate=100,
            engine_sales=[{"engine_id": self.stock_id, "price_cents": 100000}],
        ), self.db)
        ticket = self.payment(ticket.id, "payment", 121000, "historical-payment")
        sale = ticket.engine_sales[0]
        sale.disposition_applied = False
        sale.old_engine_disposition = None
        sale.engine.current_boat_id = None
        self.db.commit()
        old = self.old_engine()
        update = RepairUpdate(engine_sales=[{
            "engine_id": self.stock_id, "price_cents": 100000,
            "old_engine_id": old.id, "old_engine_disposition": "trade", "trade_in_cents": 20000,
        }])
        with self.assertRaises(HTTPException):
            main.update_repair(ticket.id, update, self.db)
        self.db.rollback()
        ticket = self.payment(ticket.id, "refund", 22000, "historical-refund")
        ticket = main.update_repair(ticket.id, update, self.db)
        self.assertEqual((ticket.total, ticket.balance_cents), (990, 0))
        self.assertEqual((old.status, old.current_boat_id), ("in_stock", None))
        entries = list(ticket.payments) + list(ticket.financial_adjustments)
        self.assertEqual(sum(e.recognition_labor_cents for e in entries), 10000)
        self.assertEqual(sum(e.recognition_engine_cents for e in entries), 80000)
        self.assertEqual(sum(e.recognition_tax_cents for e in entries), 9000)
        with self.assertRaises(HTTPException):
            main.update_repair(ticket.id, RepairUpdate(engine_sales=[{
                "engine_id": self.stock_id, "price_cents": 100000,
                "old_engine_id": old.id, "old_engine_disposition": "scrap",
            }]), self.db)
        self.db.rollback()


class EngineSaleMigrationTests(unittest.TestCase):
    def test_existing_stock_is_preserved_and_migration_is_idempotent(self):
        engine = create_engine("sqlite://")
        try:
            with engine.begin() as connection:
                connection.exec_driver_sql("CREATE TABLE engines (id INTEGER PRIMARY KEY, serial_number VARCHAR)")
                connection.exec_driver_sql("INSERT INTO engines (id, serial_number) VALUES (1, 'LEGACY')")
            main.migrate_engine_sale_fields(engine)
            main.migrate_engine_sale_fields(engine)
            self.assertTrue({"condition", "year", "selling_price"} <= {
                column["name"] for column in inspect(engine).get_columns("engines")
            })
            with engine.connect() as connection:
                self.assertEqual(
                    connection.exec_driver_sql("SELECT serial_number, condition, year, selling_price FROM engines").one(),
                    ("LEGACY", None, None, None),
                )
        finally:
            engine.dispose()

    def test_existing_sales_are_preserved_by_disposition_migration(self):
        engine = create_engine("sqlite://")
        try:
            with engine.begin() as connection:
                connection.exec_driver_sql("CREATE TABLE repair_engine_sales (id INTEGER PRIMARY KEY, engine_id INTEGER, price_cents INTEGER)")
                connection.exec_driver_sql("INSERT INTO repair_engine_sales VALUES (1, 5, 120000)")
            main.migrate_engine_dispositions(engine)
            main.migrate_engine_dispositions(engine)
            with engine.connect() as connection:
                self.assertEqual(connection.exec_driver_sql(
                    "SELECT engine_id, price_cents, old_engine_id, old_engine_disposition, trade_in_cents, disposition_applied "
                    "FROM repair_engine_sales"
                ).one(), (5, 120000, None, None, 0, False))
        finally:
            engine.dispose()


if __name__ == "__main__":
    unittest.main()
