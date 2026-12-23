import os
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

with patch.dict(os.environ, {"DATABASE_URL": "sqlite://"}):
    import main
import models
from schemas import StaffCreate, TimeEntryCreate
from staff_migration import migrate_staff


class StaffPayrollTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        models.Base.metadata.create_all(self.engine)
        self.db = sessionmaker(bind=self.engine)()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_staff_validation_mechanic_filter_and_rename(self):
        mechanic = main.create_staff(StaffCreate(name="Mechanic", is_mechanic=True,
                                                pay_type="billable_hour", pay_rate=30), self.db)
        main.create_staff(StaffCreate(name="Owner"), self.db)
        self.db.add(models.Repair(job_number="J1", boat_id=1, customer_id=1,
                                  description="Repair", mechanic_name="Mechanic", mechanic_pay_rate=20))
        self.db.commit()
        self.assertEqual([item.name for item in main.list_mechanics(0, 100, self.db)], ["Mechanic"])
        main.update_staff(mechanic.id, StaffCreate(name="Renamed", is_mechanic=True,
                                                  pay_type="billable_hour", pay_rate=35), self.db)
        repair = self.db.query(models.Repair).one()
        self.assertEqual((repair.mechanic_name, repair.mechanic_pay_rate), ("Renamed", 20))
        with self.assertRaises(ValueError):
            StaffCreate(name="Owner", pay_type="owner_draw", pay_rate=1)
        with self.assertRaises(HTTPException):
            main.create_staff(StaffCreate(name="renamed"), self.db)

    def test_clock_guards_and_hours_clip_to_period(self):
        member = main.create_staff(StaffCreate(name="Hourly", pay_type="hourly_clock", pay_rate=25), self.db)
        owner = main.create_staff(StaffCreate(name="Owner"), self.db)
        with self.assertRaises(HTTPException):
            main.clock_in(TimeEntryCreate(staff_id=owner.id), self.db)
        opened = main.clock_in(TimeEntryCreate(staff_id=member.id), self.db)
        with self.assertRaises(HTTPException):
            main.clock_in(TimeEntryCreate(staff_id=member.id), self.db)
        with self.assertRaises(HTTPException):
            main.update_staff(member.id, StaffCreate(name="Hourly"), self.db)
        closed = main.clock_out(TimeEntryCreate(staff_id=member.id), self.db)
        self.assertIsNotNone(closed.clock_out)
        with self.assertRaises(HTTPException):
            main.clock_out(TimeEntryCreate(staff_id=member.id), self.db)
        self.db.delete(opened)
        self.db.add(models.TimeEntry(staff_id=member.id, clock_in=datetime(2025, 1, 31, 23),
                                    clock_out=datetime(2025, 2, 1, 3)))
        self.db.commit()
        result = main.time_entry_hours(member.id, datetime(2025, 2, 1, tzinfo=timezone.utc),
                                       datetime(2025, 2, 1, 2, tzinfo=timezone.utc), self.db)
        self.assertEqual(result["hours"], 2)

    def test_ambiguous_legacy_name_cannot_reassign_repairs_on_rename(self):
        first = models.Staff(name="Same Name", is_mechanic=True)
        self.db.add_all([first, models.Staff(name="same name")])
        self.db.add(models.Repair(job_number="J2", boat_id=1, customer_id=1,
                                  description="Repair", mechanic_name="Same Name"))
        self.db.commit()
        with self.assertRaises(HTTPException) as error:
            main.update_staff(first.id, StaffCreate(name="New Name", is_mechanic=True), self.db)
        self.assertEqual(error.exception.status_code, 409)
        self.assertEqual(self.db.query(models.Repair).one().mechanic_name, "Same Name")

    def test_existing_employee_and_mechanic_migrate_idempotently(self):
        employee = models.ShopEmployee(name="Same Person", employee_number="0001")
        self.db.add_all([employee, models.Mechanic(name="same person", pay_rate=45)])
        self.db.flush()
        self.db.add(models.Expense(expense_date=datetime(2025, 1, 1).date(), category="Uniform Cleaning",
                                   description="Uniform", amount=10, employee_id=employee.id))
        self.db.commit()
        migrate_staff(self.engine)
        migrate_staff(self.engine)
        self.db.expire_all()
        member = self.db.query(models.Staff).one()
        expense = self.db.query(models.Expense).one()
        self.assertEqual((member.emp_number, member.is_mechanic, member.pay_type, member.pay_rate),
                         ("0001", True, "billable_hour", 45))
        self.assertEqual((expense.staff_id, expense.employee_id), (member.id, employee.id))
        self.assertEqual(self.db.query(models.ShopEmployee).count(), 1)
        self.assertEqual(self.db.query(models.Mechanic).count(), 1)

    def test_legacy_expenses_table_gets_new_column(self):
        other = create_engine("sqlite://")
        with other.begin() as connection:
            connection.execute(text("CREATE TABLE expenses (id INTEGER PRIMARY KEY, expense_date DATE NOT NULL, category VARCHAR NOT NULL, description TEXT NOT NULL, vendor VARCHAR, amount FLOAT NOT NULL, notes TEXT, distributor_id INTEGER, employee_id INTEGER, created_at DATETIME)"))
        models.Base.metadata.create_all(other)
        migrate_staff(other)
        with other.connect() as connection:
            columns = {row[1] for row in connection.execute(text("PRAGMA table_info(expenses)"))}
        self.assertIn("staff_id", columns)
        other.dispose()

    def test_ambiguous_migration_preserves_separate_records(self):
        self.db.add_all([models.ShopEmployee(name="Same"), models.ShopEmployee(name="same"),
                         models.Mechanic(name="SAME", pay_rate=35)])
        self.db.commit()
        migrate_staff(self.engine)
        migrate_staff(self.engine)
        members = self.db.query(models.Staff).all()
        self.assertEqual(len(members), 3)
        self.assertEqual(sum(member.is_mechanic for member in members), 1)


if __name__ == "__main__":
    unittest.main()
