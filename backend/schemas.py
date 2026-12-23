"""
Pydantic schemas for request/response validation.
"""
from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator
from typing import Optional, List, Literal
from datetime import date, datetime
from enum import Enum
import re
import math


def normalize_phone_number(value):
    if value is None:
        return None
    phone = str(value).strip()
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 11 and digits.startswith("1"):
        digits = digits[1:]
    if len(digits) == 10:
        return f"({digits[:3]}){digits[3:6]}-{digits[6:]}"
    return phone or None


class CustomerType(str, Enum):
    INDIVIDUAL = "INDIVIDUAL"
    BUSINESS = "BUSINESS"
    SHOP = "SHOP"


class EngineType(str, Enum):
    INBOARD = "INBOARD"
    OUTBOARD = "OUTBOARD"
    STERNDRIVE = "STERNDRIVE"
    PWC = "PWC"


class RepairStatus(str, Enum):
    OPEN = "OPEN"
    IN_PROGRESS = "IN_PROGRESS"
    AWAITING_PARTS = "AWAITING_PARTS"
    AWAITING_CUSTOMER = "AWAITING_CUSTOMER"
    AWAITING_WELDER = "AWAITING_WELDER"
    AWAITING_PAYMENT = "AWAITING_PAYMENT"
    AWAITING_PICKUP = "AWAITING_PICKUP"
    COMPLETE = "COMPLETE"
    CANCELLED = "CANCELLED"


# Customer Schemas
class CustomerBase(BaseModel):
    name: str
    type: CustomerType = CustomerType.INDIVIDUAL
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    zip_code: Optional[str] = None
    tax_id_number: Optional[str] = None

    @field_validator('phone', mode='before')
    @classmethod
    def format_phone(cls, value):
        return normalize_phone_number(value)


class CustomerCreate(CustomerBase):
    pass


class CustomerUpdate(BaseModel):
    name: Optional[str] = None
    type: Optional[CustomerType] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    zip_code: Optional[str] = None
    tax_id_number: Optional[str] = None

    @field_validator('phone', mode='before')
    @classmethod
    def format_phone(cls, value):
        return normalize_phone_number(value)


class CustomerResponse(CustomerBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


# Boat Schemas
class BoatBase(BaseModel):
    registration_number: str
    name: Optional[str] = None
    boat_type: Optional[str] = None
    make: Optional[str] = None
    model: Optional[str] = None
    primary_color: Optional[str] = None
    secondary_color: Optional[str] = None
    year: Optional[int] = None
    owner_id: Optional[int] = None


class BoatCreate(BoatBase):
    pass


class BoatUpdate(BaseModel):
    registration_number: Optional[str] = None
    name: Optional[str] = None
    boat_type: Optional[str] = None
    make: Optional[str] = None
    model: Optional[str] = None
    primary_color: Optional[str] = None
    secondary_color: Optional[str] = None
    year: Optional[int] = None
    owner_id: Optional[int] = None


class BoatResponse(BoatBase):
    id: int
    purchase_date: Optional[datetime]
    created_at: datetime

    class Config:
        from_attributes = True


# Engine Schemas
class EngineBase(BaseModel):
    serial_number: Optional[str] = None
    engine_type: EngineType
    make: Optional[str] = None
    model: Optional[str] = None
    hours: Optional[float] = None
    horsepower: Optional[str] = None
    condition: Optional[Literal["New", "Used"]] = None
    year: Optional[int] = Field(default=None, ge=1800, le=9999)
    selling_price: Optional[float] = Field(default=None, ge=0, allow_inf_nan=False)
    current_boat_id: Optional[int] = None
    status: str = "installed"

    @field_validator('horsepower', mode='before')
    @classmethod
    def normalize_horsepower(cls, value):
        if value is None or value == '':
            return None
        if isinstance(value, (int, float)):
            return str(value)
        return str(value).strip()

    @field_validator('serial_number', mode='before')
    @classmethod
    def normalize_serial_number(cls, value):
        if value is None:
            return None
        normalized = str(value).strip()
        return normalized or None


class EngineCreate(EngineBase):
    pass


class EngineUpdate(BaseModel):
    serial_number: Optional[str] = None
    engine_type: Optional[EngineType] = None
    make: Optional[str] = None
    model: Optional[str] = None
    hours: Optional[float] = None
    horsepower: Optional[str] = None
    condition: Optional[Literal["New", "Used"]] = None
    year: Optional[int] = Field(default=None, ge=1800, le=9999)
    selling_price: Optional[float] = Field(default=None, ge=0, allow_inf_nan=False)
    current_boat_id: Optional[int] = None
    status: Optional[str] = None

    @field_validator('serial_number', mode='before')
    @classmethod
    def normalize_serial_number(cls, value):
        if value is None:
            return None
        normalized = str(value).strip()
        return normalized or None


class EngineResponse(EngineBase):
    id: int
    created_at: datetime
    order_line_id: Optional[int] = None
    sold_customer_id: Optional[int] = None
    sold_customer_name: Optional[str] = None
    stock_managed: bool = False

    class Config:
        from_attributes = True


class EngineStockCreate(BaseModel):
    serial_numbers: List[str] = Field(min_length=1, max_length=100)
    engine_type: EngineType = EngineType.OUTBOARD
    make: str = "Tohatsu"
    model: str
    horsepower: Optional[str] = None
    condition: Optional[Literal["New", "Used"]] = None
    year: Optional[int] = Field(default=None, ge=1800, le=9999)
    selling_price: Optional[float] = Field(default=None, ge=0, allow_inf_nan=False)

    @field_validator("serial_numbers", mode="before")
    @classmethod
    def normalize_serial_numbers(cls, value):
        if not isinstance(value, list):
            raise ValueError("Serial numbers must be a list")
        return [str(serial).strip() for serial in value if str(serial).strip()]

    @field_validator("make", "model")
    @classmethod
    def normalize_required_text(cls, value):
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field is required")
        return normalized


class EngineOrderLineCreate(BaseModel):
    item_number: Optional[str] = None
    model: str
    description: Optional[str] = None
    horsepower: Optional[str] = None
    quantity_ordered: int = Field(ge=1, le=500)
    unit_cost: float = Field(ge=0)
    serial_numbers: List[str] = Field(default_factory=list, max_length=500)

    @field_validator("model")
    @classmethod
    def normalize_model(cls, value):
        normalized = value.strip()
        if not normalized:
            raise ValueError("Engine model is required")
        return normalized

    @field_validator("serial_numbers", mode="before")
    @classmethod
    def normalize_serial_numbers(cls, value):
        if not isinstance(value, list):
            raise ValueError("Serial numbers must be a list")
        return [str(serial).strip() for serial in value if str(serial).strip()]

    @field_validator("unit_cost")
    @classmethod
    def validate_unit_cost(cls, value):
        if not math.isfinite(value):
            raise ValueError("Unit cost must be a finite amount")
        return value


class EngineOrderCreate(BaseModel):
    supplier: str = "Tohatsu"
    engine_make: Optional[str] = None
    invoice_number: Optional[str] = None
    invoice_date: Optional[date] = None
    work_order: Optional[str] = None
    purchase_order: Optional[str] = None
    terms: Optional[str] = None
    invoice_total: Optional[float] = Field(default=None, ge=0)
    line_items: List[EngineOrderLineCreate] = Field(min_length=1, max_length=100)

    @field_validator("invoice_total")
    @classmethod
    def validate_invoice_total(cls, value):
        if value is not None and not math.isfinite(value):
            raise ValueError("Invoice total must be a finite amount")
        return value


class EngineOrderLineResponse(BaseModel):
    id: int
    order_id: int
    item_number: Optional[str]
    model: str
    description: Optional[str]
    horsepower: Optional[str]
    quantity_ordered: int
    unit_cost: float
    engines: List[EngineResponse] = []

    class Config:
        from_attributes = True


class EngineOrderResponse(BaseModel):
    id: int
    supplier: str
    invoice_number: Optional[str]
    invoice_date: Optional[date]
    work_order: Optional[str]
    purchase_order: Optional[str]
    terms: Optional[str]
    invoice_total: Optional[float]
    created_at: datetime
    line_items: List[EngineOrderLineResponse] = []

    class Config:
        from_attributes = True


class EngineMovementCreate(BaseModel):
    engine_id: int
    from_boat_id: Optional[int] = None
    to_boat_id: Optional[int] = None
    movement_type: str
    notes: Optional[str] = None


class EngineMovementResponse(BaseModel):
    id: int
    engine_id: int
    from_boat_id: Optional[int]
    to_boat_id: Optional[int]
    movement_type: str
    notes: Optional[str]
    moved_at: datetime

    class Config:
        from_attributes = True


# Part Schemas
class PartBase(BaseModel):
    part_number: str
    name: str
    description: Optional[str] = None
    category: Optional[str] = None
    unit_cost: float
    selling_price: float
    quantity_in_stock: int = 0
    reorder_level: int = 5
    is_taxable: bool = True
    is_stockable: bool = True
    distributor_id: Optional[int] = None


class PartCreate(PartBase):
    pass


class PartUpdate(BaseModel):
    part_number: Optional[str] = None
    name: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    unit_cost: Optional[float] = None
    selling_price: Optional[float] = None
    quantity_in_stock: Optional[int] = None
    reorder_level: Optional[int] = None
    is_taxable: Optional[bool] = None
    distributor_id: Optional[int] = None


class PartResponse(PartBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class PartReceiptLineImport(BaseModel):
    part_number: str
    name: str = Field(min_length=1)
    description: Optional[str] = None
    category: Optional[str] = None
    quantity: int = Field(ge=1)
    unit_cost: float = Field(ge=0)
    selling_price: float = Field(ge=0)
    is_taxable: bool = True
    is_stockable: bool = True
    repair_id: Optional[int] = None


class PartReceiptImport(BaseModel):
    distributor_name: str = Field(min_length=1)
    invoice_number: Optional[str] = None
    invoice_date: Optional[date] = None
    shipping_amount: float = Field(default=0, ge=0)
    handling_amount: float = Field(default=0, ge=0)
    lcd_amount: float = Field(default=0, ge=0)
    tax_amount: float = Field(default=0, ge=0)
    line_items: List[PartReceiptLineImport] = Field(min_length=1, max_length=500)


class ExpenseImportItem(BaseModel):
    expense_date: date
    category: str = Field(min_length=1)
    description: str = Field(min_length=1)
    vendor: Optional[str] = None
    amount: float = Field(gt=0)
    notes: Optional[str] = None
    distributor_name: Optional[str] = None
    employee_number: Optional[str] = None
    employee_name: Optional[str] = None

    @field_validator("category", "description")
    @classmethod
    def normalize_required_text(cls, value):
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field is required")
        return normalized

    @field_validator("vendor", "notes", "distributor_name", "employee_number", "employee_name")
    @classmethod
    def normalize_optional_text(cls, value):
        return value.strip() or None if value is not None else None

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value):
        if not math.isfinite(value):
            raise ValueError("Expense amount must be a finite amount")
        return value


class ExpenseImport(BaseModel):
    items: List[ExpenseImportItem] = Field(min_length=1, max_length=100)


class ShopEmployeeResponse(BaseModel):
    id: int
    employee_number: Optional[str]
    name: str
    created_at: datetime

    class Config:
        from_attributes = True


class DistributorBase(BaseModel):
    name: str
    contact_name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    website: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None


class DistributorCreate(DistributorBase):
    pass


class DistributorUpdate(BaseModel):
    name: Optional[str] = None
    contact_name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    website: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None


class DistributorResponse(DistributorBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class MechanicCreate(BaseModel):
    name: str
    pay_rate: float = Field(ge=0)


class MechanicUpdate(BaseModel):
    pay_rate: float = Field(ge=0)


class MechanicResponse(BaseModel):
    id: int
    name: str
    pay_rate: float
    created_at: datetime

    class Config:
        from_attributes = True


class StaffCreate(BaseModel):
    name: str = Field(min_length=1)
    emp_number: Optional[str] = None
    is_mechanic: bool = False
    pay_type: Literal["owner_draw", "weekly_salary", "billable_hour", "hourly_clock"] = "owner_draw"
    pay_rate: float = Field(default=0, ge=0, allow_inf_nan=False)

    @field_validator("name")
    @classmethod
    def valid_name(cls, value):
        if not value.strip():
            raise ValueError("Staff name is required")
        return value.strip()

    @field_validator("emp_number")
    @classmethod
    def valid_number(cls, value):
        return value.strip() or None if value is not None else None

    @model_validator(mode="after")
    def validate_owner_rate(self):
        if self.pay_type == "owner_draw" and self.pay_rate != 0:
            raise ValueError("Owner draw rate must be zero")
        return self


class StaffResponse(StaffCreate):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class TimeEntryCreate(BaseModel):
    staff_id: int
    notes: Optional[str] = None


class TimeEntryResponse(BaseModel):
    id: int
    staff_id: int
    clock_in: datetime
    clock_out: Optional[datetime]
    notes: Optional[str]

    class Config:
        from_attributes = True


class ExpenseCreate(BaseModel):
    expense_date: date
    category: str
    description: str
    vendor: Optional[str] = None
    amount: float = Field(gt=0)
    notes: Optional[str] = None
    distributor_id: Optional[int] = None
    employee_id: Optional[int] = None
    staff_id: Optional[int] = None

    @field_validator("category", "description")
    @classmethod
    def normalize_required_text(cls, value):
        normalized = value.strip()
        if not normalized:
            raise ValueError("This field is required")
        return normalized

    @field_validator("vendor", "notes")
    @classmethod
    def normalize_optional_text(cls, value):
        return value.strip() or None if value is not None else None

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value):
        if not math.isfinite(value):
            raise ValueError("Expense amount must be a finite amount")
        return value


class ExpenseResponse(ExpenseCreate):
    id: int
    created_at: datetime
    distributor_name: Optional[str] = None
    employee_name: Optional[str] = None
    employee_number: Optional[str] = None

    class Config:
        from_attributes = True


# Repair Schemas
class RepairPartItem(BaseModel):
    part_id: int
    quantity: int = Field(ge=1)
    unit_price: float = Field(ge=0)


class RepairPartResponse(BaseModel):
    part_id: int
    quantity: int
    unit_price: float
    part: PartResponse

    class Config:
        from_attributes = True


class RepairEngineSaleItem(BaseModel):
    engine_id: int
    price_cents: int = Field(ge=0, le=2_000_000_000)
    old_engine_id: Optional[int] = None
    old_engine_disposition: Optional[Literal["none", "customer", "trade", "scrap"]] = None
    trade_in_cents: int = Field(default=0, ge=0, le=2_000_000_000)


class RepairEngineSaleResponse(RepairEngineSaleItem):
    id: int
    active: bool
    sold: bool
    disposition_applied: bool
    engine: EngineResponse
    old_engine: Optional[EngineResponse] = None

    class Config:
        from_attributes = True


class RepairPaymentCreate(BaseModel):
    kind: Literal["payment", "refund"]
    amount_cents: int = Field(gt=0, le=2_000_000_000)
    payment_date: date
    notes: Optional[str] = None
    idempotency_key: str = Field(min_length=8, max_length=128)


class RepairPaymentResponse(RepairPaymentCreate):
    id: int
    reversal_of_id: Optional[int]
    settlement: bool
    recognition_labor_cents: int
    recognition_parts_cents: int
    recognition_engine_cents: int
    recognition_tax_cents: int

    class Config:
        from_attributes = True


class RepairFinancialAdjustmentResponse(BaseModel):
    id: int
    adjustment_date: date
    recognition_labor_cents: int
    recognition_parts_cents: int
    recognition_engine_cents: int
    recognition_tax_cents: int

    class Config:
        from_attributes = True


class RepairPaymentVoid(BaseModel):
    payment_date: date
    notes: str = Field(min_length=1, max_length=1000)
    idempotency_key: str = Field(min_length=8, max_length=128)


class RepairBase(BaseModel):
    job_number: Optional[str] = None
    boat_id: int
    customer_id: int
    engine_id: Optional[int] = None
    description: str
    status: RepairStatus = RepairStatus.OPEN
    mechanic_name: Optional[str] = None
    labor_hours: Optional[float] = None
    labor_rate: Optional[float] = None
    labor_description: Optional[str] = None
    tax_rate: float = 0.0
    notes: Optional[str] = None


class RepairCreate(RepairBase):
    parts: List[RepairPartItem] = []
    engine_sales: List[RepairEngineSaleItem] = []


class RepairUpdate(BaseModel):
    job_number: Optional[str] = None
    boat_id: Optional[int] = None
    customer_id: Optional[int] = None
    engine_id: Optional[int] = None
    description: Optional[str] = None
    repair_type: Optional[str] = None
    status: Optional[RepairStatus] = None
    mechanic_name: Optional[str] = None
    labor_hours: Optional[float] = None
    labor_rate: Optional[float] = None
    labor_description: Optional[str] = None
    tax_rate: Optional[float] = None
    notes: Optional[str] = None
    parts: Optional[List[RepairPartItem]] = None
    engine_sales: Optional[List[RepairEngineSaleItem]] = None


class RepairResponse(RepairBase):
    id: int
    mechanic_pay_rate: Optional[float]
    parts: List[PartResponse] = []
    part_items: List[RepairPartResponse] = []
    engine_sales: List[RepairEngineSaleResponse] = []
    payments: List[RepairPaymentResponse] = []
    financial_adjustments: List[RepairFinancialAdjustmentResponse] = []
    engine_subtotal: float
    trade_in_total: float
    paid_cents: int
    balance_cents: int
    payment_status: Literal["unpaid", "partial", "paid"]
    parts_subtotal: float
    labor_subtotal: float
    tax_amount: float
    total: float
    created_at: datetime
    payment_ready_at: Optional[datetime]
    completed_at: Optional[datetime]
    invoiced_at: Optional[datetime]

    class Config:
        from_attributes = True


class RepairInvoiceResponse(RepairResponse):
    boat: BoatResponse
    customer: CustomerResponse
    engine: Optional[EngineResponse]
    parts: List[PartResponse]
