"""
Database models for the Boat Mechanic Shop management system.
"""
from sqlalchemy import Column, Integer, String, Float, Date, DateTime, ForeignKey, Text, Boolean, Enum, Table, CheckConstraint, Index, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import relationship
from datetime import datetime
import enum

Base = declarative_base()

class EngineType(enum.Enum):
    INBOARD = "INBOARD"
    OUTBOARD = "OUTBOARD"
    STERNDRIVE = "STERNDRIVE"
    PWC = "PWC"


class CustomerType(enum.Enum):
    INDIVIDUAL = "INDIVIDUAL"
    BUSINESS = "BUSINESS"
    SHOP = "SHOP"


class RepairStatus(enum.Enum):
    OPEN = "OPEN"
    IN_PROGRESS = "IN_PROGRESS"
    AWAITING_PARTS = "AWAITING_PARTS"
    AWAITING_CUSTOMER = "AWAITING_CUSTOMER"
    AWAITING_WELDER = "AWAITING_WELDER"
    AWAITING_PAYMENT = "AWAITING_PAYMENT"
    AWAITING_PICKUP = "AWAITING_PICKUP"
    COMPLETE = "COMPLETE"
    CANCELLED = "CANCELLED"


class Customer(Base):
    __tablename__ = "customers"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True, nullable=False)
    type = Column(Enum(CustomerType), default=CustomerType.INDIVIDUAL)
    email = Column(String, index=True, unique=True, nullable=True)
    phone = Column(String, nullable=True)
    address = Column(String, nullable=True)
    city = Column(String, nullable=True)
    state = Column(String, nullable=True)
    zip_code = Column(String, nullable=True)
    tax_id_number = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    boats = relationship("Boat", back_populates="owner", foreign_keys="Boat.owner_id")
    repairs = relationship("Repair", back_populates="customer")


class Boat(Base):
    __tablename__ = "boats"
    
    id = Column(Integer, primary_key=True, index=True)
    registration_number = Column(String, index=True, unique=True, nullable=False)
    name = Column(String, nullable=True)
    boat_type = Column(String, nullable=True)
    make = Column(String, nullable=True)
    model = Column(String, nullable=True)
    primary_color = Column(String, nullable=True)
    secondary_color = Column(String, nullable=True)
    year = Column(Integer, nullable=True)
    owner_id = Column(Integer, ForeignKey('customers.id'), nullable=True)
    purchase_date = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    owner = relationship("Customer", back_populates="boats", foreign_keys=[owner_id])
    engines = relationship("Engine", back_populates="current_boat", cascade="all, delete-orphan")
    repairs = relationship("Repair", back_populates="boat")


class Engine(Base):
    __tablename__ = "engines"
    __table_args__ = (
        Index(
            "ix_engines_unique_serial_number", "serial_number", unique=True,
            sqlite_where=text("lower(trim(serial_number)) NOT IN ('n/a', 'unreadable')"),
            postgresql_where=text("lower(trim(serial_number)) NOT IN ('n/a', 'unreadable')"),
        ),
    )
    
    id = Column(Integer, primary_key=True, index=True)
    serial_number = Column(String, nullable=True)
    engine_type = Column(Enum(EngineType), nullable=False)
    make = Column(String, nullable=True)  # e.g., Volvo, Mercruiser, Yamaha
    model = Column(String, nullable=True)
    hours = Column(Float, nullable=True)  # Operating hours
    horsepower = Column(String, nullable=True)
    condition = Column(String, nullable=True)
    year = Column(Integer, nullable=True)
    selling_price = Column(Float, nullable=True)
    current_boat_id = Column(Integer, ForeignKey('boats.id'), nullable=True)
    status = Column(String, default="installed")  # installed, removed, storage, sold
    order_line_id = Column(Integer, ForeignKey('engine_order_lines.id'), nullable=True)
    stock_managed = Column(Boolean, nullable=False, default=False, server_default="0")
    created_at = Column(DateTime, default=datetime.utcnow)
    
    current_boat = relationship("Boat", back_populates="engines", foreign_keys=[current_boat_id])
    repair_history = relationship("Repair", back_populates="engine")
    movements = relationship("EngineMovement", back_populates="engine", cascade="all, delete-orphan")
    order_line = relationship("EngineOrderLine", back_populates="engines")
    sale_history = relationship("RepairEngineSale", back_populates="engine", foreign_keys="RepairEngineSale.engine_id",
                                order_by="RepairEngineSale.id")

    @property
    def sold_customer_id(self):
        if self.status != "sold":
            return None
        sold = next((sale for sale in reversed(self.sale_history) if sale.sold and sale.active), None)
        return sold.repair.customer_id if sold else None

    @property
    def sold_customer_name(self):
        if self.status != "sold":
            return None
        sold = next((sale for sale in reversed(self.sale_history) if sale.sold and sale.active), None)
        return sold.repair.customer.name if sold and sold.repair.customer else None


class EngineMovement(Base):
    __tablename__ = "engine_movements"
    
    id = Column(Integer, primary_key=True, index=True)
    engine_id = Column(Integer, ForeignKey('engines.id', ondelete='CASCADE'), nullable=False)
    from_boat_id = Column(Integer, ForeignKey('boats.id'), nullable=True)
    to_boat_id = Column(Integer, ForeignKey('boats.id'), nullable=True)
    movement_type = Column(String, nullable=False)  # installed, removed, transferred
    notes = Column(Text, nullable=True)
    moved_at = Column(DateTime, default=datetime.utcnow)
    
    engine = relationship("Engine", back_populates="movements")


class EngineOrder(Base):
    __tablename__ = "engine_orders"

    id = Column(Integer, primary_key=True, index=True)
    supplier = Column(String, nullable=False, default="Tohatsu")
    invoice_number = Column(String, nullable=True)
    invoice_date = Column(Date, nullable=True)
    work_order = Column(String, nullable=True)
    purchase_order = Column(String, nullable=True)
    terms = Column(String, nullable=True)
    invoice_total = Column(Float, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    line_items = relationship(
        "EngineOrderLine",
        back_populates="order",
        cascade="all, delete-orphan",
        order_by="EngineOrderLine.id",
    )


class EngineOrderLine(Base):
    __tablename__ = "engine_order_lines"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("engine_orders.id", ondelete="CASCADE"), nullable=False)
    item_number = Column(String, nullable=True)
    model = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    horsepower = Column(String, nullable=True)
    quantity_ordered = Column(Integer, nullable=False)
    unit_cost = Column(Float, nullable=False)

    order = relationship("EngineOrder", back_populates="line_items")
    engines = relationship("Engine", back_populates="order_line", order_by="Engine.id")


class Part(Base):
    __tablename__ = "parts"
    
    id = Column(Integer, primary_key=True, index=True)
    part_number = Column(String, index=True, unique=True, nullable=False)
    name = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String, nullable=True)  # e.g., Engine, Electrical, Steering
    unit_cost = Column(Float, nullable=False)
    selling_price = Column(Float, nullable=False)
    quantity_in_stock = Column(Integer, default=0)
    reorder_level = Column(Integer, default=5)
    is_taxable = Column(Boolean, nullable=False, default=True, server_default="1")
    is_stockable = Column(Boolean, nullable=False, default=True, server_default="1")
    distributor_id = Column(Integer, ForeignKey("distributors.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    inventory_movements = relationship("InventoryMovement", back_populates="part", cascade="all, delete-orphan")
    distributor = relationship("Distributor")


class Distributor(Base):
    __tablename__ = "distributors"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False, index=True)
    contact_name = Column(String, nullable=True)
    phone = Column(String, nullable=True)
    email = Column(String, nullable=True)
    website = Column(String, nullable=True)
    address = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


part_links = Table(
    "part_links",
    Base.metadata,
    Column("part_id", Integer, ForeignKey("parts.id", ondelete="CASCADE"), primary_key=True),
    Column("linked_part_id", Integer, ForeignKey("parts.id", ondelete="CASCADE"), primary_key=True),
    CheckConstraint("part_id < linked_part_id", name="ck_part_links_ordered"),
)


class RepairPart(Base):
    __tablename__ = "repair_parts"

    repair_id = Column(Integer, ForeignKey("repairs.id", ondelete="CASCADE"), primary_key=True)
    part_id = Column(Integer, ForeignKey("parts.id", ondelete="CASCADE"), primary_key=True)
    quantity = Column(Integer, nullable=False, default=1, server_default="1")
    unit_price = Column(Float, nullable=False)

    repair = relationship("Repair", back_populates="part_items")
    part = relationship("Part")


class InventoryMovement(Base):
    __tablename__ = "inventory_movements"
    
    id = Column(Integer, primary_key=True, index=True)
    part_id = Column(Integer, ForeignKey('parts.id', ondelete='CASCADE'), nullable=False)
    movement_type = Column(String, nullable=False)  # in (stock received), out (sold/used), adjustment
    quantity = Column(Integer, nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    part = relationship("Part", back_populates="inventory_movements")


class Expense(Base):
    __tablename__ = "expenses"
    __table_args__ = (CheckConstraint("amount > 0", name="ck_expenses_amount_positive"),)

    id = Column(Integer, primary_key=True, index=True)
    expense_date = Column(Date, nullable=False)
    category = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    vendor = Column(String, nullable=True)
    amount = Column(Float, nullable=False)
    notes = Column(Text, nullable=True)
    distributor_id = Column(Integer, ForeignKey("distributors.id", ondelete="SET NULL"), nullable=True)
    employee_id = Column(Integer, ForeignKey("shop_employees.id", ondelete="SET NULL"), nullable=True)
    staff_id = Column(Integer, ForeignKey("staff.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    distributor = relationship("Distributor")
    employee = relationship("ShopEmployee")
    staff = relationship("Staff")

    @property
    def distributor_name(self):
        return self.distributor.name if self.distributor else None

    @property
    def employee_name(self):
        return self.staff.name if self.staff else self.employee.name if self.employee else None

    @property
    def employee_number(self):
        return self.staff.emp_number if self.staff else self.employee.employee_number if self.employee else None


class ShopEmployee(Base):
    __tablename__ = "shop_employees"

    id = Column(Integer, primary_key=True, index=True)
    employee_number = Column(String, nullable=True, unique=True, index=True)
    name = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class Mechanic(Base):
    __tablename__ = "mechanics"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, nullable=False)
    pay_rate = Column(Float, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class Staff(Base):
    __tablename__ = "staff"
    __table_args__ = (
        CheckConstraint("pay_type IN ('owner_draw', 'weekly_salary', 'billable_hour', 'hourly_clock')", name="ck_staff_pay_type"),
        CheckConstraint("pay_rate >= 0 AND (pay_type != 'owner_draw' OR pay_rate = 0)", name="ck_staff_pay_rate"),
    )

    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False, index=True)
    emp_number = Column(String, nullable=True, unique=True, index=True)
    is_mechanic = Column(Boolean, nullable=False, default=False, server_default="0")
    pay_type = Column(String, nullable=False, default="owner_draw", server_default="owner_draw")
    pay_rate = Column(Float, nullable=False, default=0, server_default="0")
    legacy_employee_id = Column(Integer, nullable=True, unique=True)
    legacy_mechanic_id = Column(Integer, nullable=True, unique=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class TimeEntry(Base):
    __tablename__ = "time_entries"
    __table_args__ = (
        CheckConstraint("clock_out IS NULL OR clock_out >= clock_in", name="ck_time_entry_order"),
        Index("ix_time_entries_one_open_per_staff", "staff_id", unique=True,
              sqlite_where=text("clock_out IS NULL"), postgresql_where=text("clock_out IS NULL")),
    )

    id = Column(Integer, primary_key=True)
    staff_id = Column(Integer, ForeignKey("staff.id", ondelete="RESTRICT"), nullable=False, index=True)
    clock_in = Column(DateTime, nullable=False)
    clock_out = Column(DateTime, nullable=True)
    notes = Column(Text, nullable=True)


class Repair(Base):
    __tablename__ = "repairs"
    
    id = Column(Integer, primary_key=True, index=True)
    job_number = Column(String, index=True, unique=True, nullable=False)
    boat_id = Column(Integer, ForeignKey('boats.id'), nullable=False)
    engine_id = Column(Integer, ForeignKey('engines.id'), nullable=True)
    customer_id = Column(Integer, ForeignKey('customers.id'), nullable=False)
    description = Column(Text, nullable=False)
    status = Column(Enum(RepairStatus), default=RepairStatus.OPEN)
    mechanic_name = Column(String, nullable=True)
    mechanic_pay_rate = Column(Float, nullable=True)
    labor_description = Column(Text, nullable=True)
    labor_hours = Column(Float, nullable=True)
    labor_rate = Column(Float, nullable=True)  # Hourly rate
    parts_subtotal = Column(Float, default=0.0)
    labor_subtotal = Column(Float, default=0.0)
    tax_rate = Column(Float, default=0.0)
    tax_amount = Column(Float, default=0.0)
    total = Column(Float, default=0.0)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    payment_ready_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    invoiced_at = Column(DateTime, nullable=True)
    
    boat = relationship("Boat", back_populates="repairs")
    engine = relationship("Engine", back_populates="repair_history")
    customer = relationship("Customer", back_populates="repairs")
    part_items = relationship("RepairPart", back_populates="repair", cascade="all, delete-orphan")
    engine_sales = relationship("RepairEngineSale", back_populates="repair", cascade="all, delete-orphan")
    payments = relationship("RepairPayment", back_populates="repair", cascade="all, delete-orphan", order_by="RepairPayment.id")
    financial_adjustments = relationship("RepairFinancialAdjustment", back_populates="repair", cascade="all, delete-orphan")

    @property
    def parts(self):
        return [part_item.part for part_item in self.part_items]

    @property
    def engine_subtotal(self):
        return sum(item.price_cents - item.trade_in_cents for item in self.engine_sales) / 100

    @property
    def trade_in_total(self):
        return sum(item.trade_in_cents for item in self.engine_sales) / 100

    @property
    def paid_cents(self):
        return sum(item.amount_cents if item.kind == "payment" else -item.amount_cents for item in self.payments)

    @property
    def balance_cents(self):
        from decimal import Decimal, ROUND_HALF_UP
        total = int((Decimal(str(self.total or 0)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        return max(0, total - self.paid_cents)

    @property
    def payment_status(self):
        if self.balance_cents == 0:
            return "paid"
        return "partial" if self.paid_cents > 0 else "unpaid"


class RepairEngineSale(Base):
    __tablename__ = "repair_engine_sales"

    id = Column(Integer, primary_key=True)
    repair_id = Column(Integer, ForeignKey("repairs.id", ondelete="CASCADE"), nullable=False)
    engine_id = Column(Integer, ForeignKey("engines.id", ondelete="RESTRICT"), nullable=False)
    price_cents = Column(Integer, nullable=False)
    old_engine_id = Column(Integer, ForeignKey("engines.id", ondelete="RESTRICT"), nullable=True)
    old_engine_disposition = Column(String, nullable=True)
    trade_in_cents = Column(Integer, nullable=False, default=0, server_default="0")
    disposition_applied = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    active = Column(Boolean, nullable=False, default=True, server_default=text("true"))
    sold = Column(Boolean, nullable=False, default=False, server_default=text("false"))
    repair = relationship("Repair", back_populates="engine_sales")
    engine = relationship("Engine", back_populates="sale_history", foreign_keys=[engine_id])
    old_engine = relationship("Engine", foreign_keys=[old_engine_id])

    __table_args__ = (
        CheckConstraint("price_cents >= 0", name="ck_repair_engine_sale_price"),
        Index("uq_active_repair_engine_sale", "engine_id", unique=True,
              sqlite_where=text("active = 1"), postgresql_where=text("active = true")),
    )


class RepairFinancialAdjustment(Base):
    __tablename__ = "repair_financial_adjustments"

    id = Column(Integer, primary_key=True)
    repair_id = Column(Integer, ForeignKey("repairs.id", ondelete="RESTRICT"), nullable=False)
    adjustment_date = Column(Date, nullable=False)
    recognition_labor_cents = Column(Integer, nullable=False)
    recognition_parts_cents = Column(Integer, nullable=False)
    recognition_engine_cents = Column(Integer, nullable=False)
    recognition_tax_cents = Column(Integer, nullable=False)
    repair = relationship("Repair", back_populates="financial_adjustments")


class RepairPayment(Base):
    __tablename__ = "repair_payments"

    id = Column(Integer, primary_key=True)
    repair_id = Column(Integer, ForeignKey("repairs.id", ondelete="RESTRICT"), nullable=False, index=True)
    kind = Column(String, nullable=False)
    amount_cents = Column(Integer, nullable=False)
    payment_date = Column(Date, nullable=False)
    notes = Column(Text, nullable=True)
    idempotency_key = Column(String, nullable=False, unique=True)
    reversal_of_id = Column(Integer, ForeignKey("repair_payments.id", ondelete="RESTRICT"), nullable=True, unique=True)
    settlement = Column(Boolean, nullable=False, default=False)
    recognition_labor_cents = Column(Integer, nullable=False, default=0)
    recognition_parts_cents = Column(Integer, nullable=False, default=0)
    recognition_engine_cents = Column(Integer, nullable=False, default=0)
    recognition_tax_cents = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    repair = relationship("Repair", back_populates="payments")

    __table_args__ = (
        CheckConstraint("amount_cents > 0", name="ck_repair_payment_amount"),
        CheckConstraint("kind IN ('payment', 'refund')", name="ck_repair_payment_kind"),
    )
