import os
import unittest
from datetime import date
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

with patch.dict(os.environ, {"DATABASE_URL": "sqlite://"}):
    import main
import models
from schemas import EngineStockCreate, EngineUpdate, ExpenseImport, PartReceiptImport


class ExpenseImportTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        models.Base.metadata.create_all(self.engine)
        self.db = sessionmaker(bind=self.engine)()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def item(self, **values):
        return {"expense_date": "2026-11-04", "category": "Uniform Cleaning",
                "description": "Uniform", "amount": 12.50, **values}

    def test_engine_stock_sale_details_can_be_saved_and_updated(self):
        created = main.create_engine_stock(EngineStockCreate(
            serial_numbers=["S1"], make="Example", model="M1",
            condition="Used", year=2020, selling_price=2500,
        ), self.db)[0]
        self.assertEqual((created.condition, created.year, created.selling_price), ("Used", 2020, 2500))
        updated = main.update_engine(created.id, EngineUpdate(condition="New", selling_price=3000), self.db)
        self.assertEqual((updated.condition, updated.year, updated.selling_price), ("New", 2020, 3000))

    def test_staff_match_by_id_or_name_and_create_missing(self):
        self.db.add_all([
            models.Staff(emp_number="0001", name="Existing One"),
            models.Staff(name="Existing Two"),
        ])
        self.db.commit()
        result = main.import_expenses(ExpenseImport(items=[
            self.item(employee_number="0001"),
            self.item(employee_number="0002", employee_name="existing two"),
            self.item(employee_number="0003", employee_name="New Three"),
            self.item(category="Shop Cost", description="Service charge", amount=7.60),
        ]), self.db)
        self.assertEqual(len(result), 4)
        self.assertEqual(result[0].staff.name, "Existing One")
        self.assertEqual(result[1].staff.name, "Existing Two")
        self.assertEqual(result[1].staff.emp_number, "0002")
        self.assertEqual(result[2].staff.emp_number, "0003")
        self.assertEqual(result[2].staff.pay_type, "owner_draw")
        self.assertIsNone(result[3].staff_id)
        self.assertEqual(self.db.query(models.Staff).count(), 3)

    def test_conflicting_or_ambiguous_names_fail_without_import(self):
        self.db.add(models.Staff(emp_number="0001", name="Existing"))
        self.db.commit()
        with self.assertRaises(HTTPException):
            main.import_expenses(ExpenseImport(items=[
                self.item(employee_number="0002", employee_name="Existing"),
            ]), self.db)
        self.db.rollback()
        self.assertEqual(self.db.query(models.Expense).count(), 0)
        self.assertEqual(self.db.query(models.Staff).one().emp_number, "0001")

    def test_sublet_without_part_number_links_repair_and_records_expense(self):
        repair = models.Repair(job_number="J1", boat_id=1, customer_id=1, description="Repair")
        self.db.add(repair)
        self.db.commit()
        line = {"part_number": "", "name": "Fuel Injector Cleaning Service", "quantity": 8,
                "unit_cost": 24, "selling_price": 32.4, "is_stockable": False,
                "is_taxable": False, "repair_id": repair.id}
        receipt = PartReceiptImport(distributor_name="Rosch", shipping_amount=12, line_items=[line])
        result = main.import_parts_receipt(receipt, self.db)
        part = self.db.get(models.Part, result["imported_part_ids"][0])
        self.assertTrue(part.part_number.startswith("SUBLET-"))
        self.assertEqual(part.quantity_in_stock, 0)
        self.assertEqual(repair.part_items[0].unit_price, 32.4)
        self.assertAlmostEqual(repair.parts_subtotal, 259.2)
        expense = self.db.query(models.Expense).one()
        self.assertEqual((expense.category, expense.amount), ("Outsourced Service", 204))
        self.assertEqual(self.db.query(models.InventoryMovement).count(), 0)

    def test_sublet_rejects_completed_or_paid_tickets_without_importing(self):
        for status, settled, message in (
            (models.RepairStatus.COMPLETE, False, "Reopen"),
            (models.RepairStatus.OPEN, True, "paid"),
        ):
            with self.subTest(status=status, settled=settled):
                repair = models.Repair(job_number=f"J-{status.value}", boat_id=1, customer_id=1,
                                       description="Repair", status=status)
                if settled:
                    repair.payments.append(models.RepairPayment(
                        kind="payment", amount_cents=100, payment_date=date(2026, 1, 1),
                        idempotency_key="settled-ticket", settlement=True,
                    ))
                self.db.add(repair)
                self.db.commit()
                receipt = PartReceiptImport(distributor_name="Vendor", line_items=[{
                    "part_number": "", "name": "Sublet", "quantity": 1,
                    "unit_cost": 10, "selling_price": 15, "is_stockable": False, "repair_id": repair.id,
                }])
                with self.assertRaises(HTTPException) as raised:
                    main.import_parts_receipt(receipt, self.db)
                self.assertEqual(raised.exception.status_code, 409)
                self.assertIn(message, raised.exception.detail)
                self.db.rollback()
                self.assertEqual(self.db.query(models.Part).count(), 0)
                self.assertEqual(self.db.query(models.Expense).count(), 0)
                self.assertEqual(self.db.query(models.Distributor).count(), 0)

    def test_existing_part_import_updates_suggested_selling_price(self):
        self.db.add(models.Part(part_number="P1", name="Part", unit_cost=10, selling_price=15))
        self.db.commit()
        main.import_parts_receipt(PartReceiptImport(distributor_name="Vendor", line_items=[
            {"part_number": "P1", "name": "Part", "quantity": 1, "unit_cost": 12,
             "selling_price": 20, "is_stockable": True},
        ]), self.db)
        self.assertEqual(self.db.query(models.Part).one().selling_price, 20)

    def test_blank_part_number_rejected_for_stock_and_unlinked_sublet(self):
        line = {"part_number": "", "name": "Service", "quantity": 1,
                "unit_cost": 24, "selling_price": 32.4}
        for values in ({"is_stockable": True}, {"is_stockable": False}):
            with self.subTest(values=values), self.assertRaises(HTTPException):
                main.import_parts_receipt(PartReceiptImport(distributor_name="Vendor", line_items=[{**line, **values}]), self.db)
            self.db.rollback()
        self.assertEqual(self.db.query(models.Part).count(), 0)


if __name__ == "__main__":
    unittest.main()
