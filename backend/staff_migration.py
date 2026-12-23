"""Migrate legacy employees and mechanics without removing their original records."""

from sqlalchemy import inspect, text, func
from sqlalchemy.orm import Session

import models


def migrate_staff(engine):
    with engine.begin() as connection:
        columns = {column["name"] for column in inspect(connection).get_columns("expenses")}
        if "staff_id" not in columns:
            connection.execute(text("ALTER TABLE expenses ADD COLUMN staff_id INTEGER REFERENCES staff(id) ON DELETE SET NULL"))

    with Session(engine) as db, db.begin():
        for employee in db.query(models.ShopEmployee).order_by(models.ShopEmployee.id):
            staff = db.query(models.Staff).filter_by(legacy_employee_id=employee.id).one_or_none()
            if staff is None:
                staff = models.Staff(
                    name=employee.name, emp_number=employee.employee_number,
                    legacy_employee_id=employee.id, pay_type="owner_draw", pay_rate=0,
                    created_at=employee.created_at,
                )
                db.add(staff)
                db.flush()
            db.query(models.Expense).filter(
                models.Expense.employee_id == employee.id, models.Expense.staff_id.is_(None)
            ).update({models.Expense.staff_id: staff.id}, synchronize_session=False)

        for mechanic in db.query(models.Mechanic).order_by(models.Mechanic.id):
            if db.query(models.Staff).filter_by(legacy_mechanic_id=mechanic.id).first():
                continue
            matches = db.query(models.Staff).filter(
                func.lower(func.trim(models.Staff.name)) == mechanic.name.strip().lower(),
                models.Staff.legacy_mechanic_id.is_(None),
            ).all()
            if len(matches) == 1:
                staff = matches[0]
                staff.legacy_mechanic_id = mechanic.id
                staff.is_mechanic = True
                staff.pay_type = "billable_hour"
                staff.pay_rate = mechanic.pay_rate
            else:
                db.add(models.Staff(
                    name=mechanic.name, is_mechanic=True, pay_type="billable_hour",
                    pay_rate=mechanic.pay_rate, legacy_mechanic_id=mechanic.id,
                    created_at=mechanic.created_at,
                ))
