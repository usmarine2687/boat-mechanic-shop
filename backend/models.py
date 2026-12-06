"""
Database models for the Boat Mechanic Shop management system.
"""
from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Text, Boolean, Enum, Table
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import relationship
from datetime import datetime
import enum

Base = declarative_base()

# Association tables for many-to-many relationships
repair_parts = Table(
    'repair_parts',
    Base.metadata,
    Column('repair_id', Integer, ForeignKey('repairs.id', ondelete='CASCADE')),
    Column('part_id', Integer, ForeignKey('parts.id', ondelete='CASCADE'))
)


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
    
    id = Column(Integer, primary_key=True, index=True)
    serial_number = Column(String, index=True, unique=True, nullable=False)
    engine_type = Column(Enum(EngineType), nullable=False)
    make = Column(String, nullable=True)  # e.g., Volvo, Mercruiser, Yamaha
    model = Column(String, nullable=True)
    hours = Column(Float, nullable=True)  # Operating hours
    horsepower = Column(String, nullable=True)
    current_boat_id = Column(Integer, ForeignKey('boats.id'), nullable=True)
    status = Column(String, default="installed")  # installed, removed, storage, sold
    created_at = Column(DateTime, default=datetime.utcnow)
    
    current_boat = relationship("Boat", back_populates="engines", foreign_keys=[current_boat_id])
    repair_history = relationship("Repair", back_populates="engine")
    movements = relationship("EngineMovement", back_populates="engine", cascade="all, delete-orphan")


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
    created_at = Column(DateTime, default=datetime.utcnow)
    
    repairs = relationship("Repair", secondary=repair_parts, back_populates="parts")
    inventory_movements = relationship("InventoryMovement", back_populates="part", cascade="all, delete-orphan")


class InventoryMovement(Base):
    __tablename__ = "inventory_movements"
    
    id = Column(Integer, primary_key=True, index=True)
    part_id = Column(Integer, ForeignKey('parts.id', ondelete='CASCADE'), nullable=False)
    movement_type = Column(String, nullable=False)  # in (stock received), out (sold/used), adjustment
    quantity = Column(Integer, nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    part = relationship("Part", back_populates="inventory_movements")


class Mechanic(Base):
    __tablename__ = "mechanics"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, nullable=False)
    pay_rate = Column(Float, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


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
    parts = relationship("Part", secondary=repair_parts, back_populates="repairs")
