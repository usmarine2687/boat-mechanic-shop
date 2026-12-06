"""
Pydantic schemas for request/response validation.
"""
from pydantic import BaseModel, EmailStr, Field, field_validator
from typing import Optional, List
from datetime import datetime
from enum import Enum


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
    serial_number: str
    engine_type: EngineType
    make: Optional[str] = None
    model: Optional[str] = None
    hours: Optional[float] = None
    horsepower: Optional[str] = None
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


class EngineCreate(EngineBase):
    pass


class EngineUpdate(BaseModel):
    serial_number: Optional[str] = None
    engine_type: Optional[EngineType] = None
    make: Optional[str] = None
    model: Optional[str] = None
    hours: Optional[float] = None
    horsepower: Optional[str] = None
    current_boat_id: Optional[int] = None
    status: Optional[str] = None


class EngineResponse(EngineBase):
    id: int
    created_at: datetime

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


class PartResponse(PartBase):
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


# Repair Schemas
class RepairPartItem(BaseModel):
    part_id: int
    quantity: int
    unit_price: float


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
    tax_rate: float = 0.0
    notes: Optional[str] = None


class RepairCreate(RepairBase):
    parts: List[RepairPartItem] = []


class RepairUpdate(BaseModel):
    job_number: Optional[str] = None
    boat_id: Optional[int] = None
    customer_id: Optional[int] = None
    engine_id: Optional[int] = None
    description: Optional[str] = None
    repair_type: Optional[str] = None
    status: Optional[str] = None
    mechanic_name: Optional[str] = None
    labor_hours: Optional[float] = None
    labor_rate: Optional[float] = None
    tax_rate: Optional[float] = None
    notes: Optional[str] = None
    parts: Optional[List[RepairPartItem]] = None


class RepairResponse(RepairBase):
    id: int
    mechanic_pay_rate: Optional[float]
    parts: List[PartResponse] = []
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
