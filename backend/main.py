"""
FastAPI application for Boat Mechanic Shop management system.
"""
from fastapi import FastAPI, Depends, HTTPException, Request, status
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool
from sqlalchemy import MetaData, func, inspect, or_, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.schema import CreateIndex, CreateTable
from sqlalchemy.orm import Session
from datetime import date, datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
import io
import os
import secrets
import sqlite3
import tempfile
from uuid import uuid4
from contextlib import closing
import uvicorn
from starlette.background import BackgroundTask

from database import get_db, engine
from models import Base
from schemas import (
    CustomerCreate, CustomerResponse, CustomerUpdate,
    BoatCreate, BoatResponse, BoatUpdate,
    EngineCreate, EngineResponse, EngineUpdate, EngineMovementCreate, EngineMovementResponse,
    EngineOrderCreate, EngineOrderResponse, EngineStockCreate,
    PartCreate, PartResponse, PartUpdate,
    PartReceiptImport,
    DistributorCreate, DistributorResponse, DistributorUpdate,
    MechanicCreate, MechanicResponse, MechanicUpdate,
    StaffCreate, StaffResponse, TimeEntryCreate, TimeEntryResponse,
    ExpenseCreate, ExpenseResponse, ExpenseImport, ShopEmployeeResponse,
    RepairCreate, RepairResponse, RepairUpdate, RepairInvoiceResponse, RepairPaymentCreate, RepairPaymentVoid
)
from invoice_generator import generate_repair_invoice_pdf
import models
from staff_migration import migrate_staff
from invoice_vision import MAX_BYTES, LineAmounts, VisionError, extract_invoice, line_status

# Create tables
Base.metadata.create_all(bind=engine)

if engine.dialect.name == "sqlite":
    with engine.connect() as connection:
        connection.exec_driver_sql("PRAGMA foreign_keys=OFF")
        connection.commit()
        try:
            connection.exec_driver_sql("BEGIN IMMEDIATE")
            column_names = connection.execute(text("PRAGMA table_info('repairs')")).fetchall()
            repair_columns = {row[1] for row in column_names}
            if 'mechanic_name' not in repair_columns:
                connection.execute(text("ALTER TABLE repairs ADD COLUMN mechanic_name VARCHAR"))
            if 'mechanic_pay_rate' not in repair_columns:
                connection.execute(text("ALTER TABLE repairs ADD COLUMN mechanic_pay_rate FLOAT"))
            if 'payment_ready_at' not in repair_columns:
                connection.execute(text("ALTER TABLE repairs ADD COLUMN payment_ready_at DATETIME"))
            if 'labor_description' not in repair_columns:
                connection.execute(text("ALTER TABLE repairs ADD COLUMN labor_description TEXT"))
            if 'completed_at' not in repair_columns:
                connection.execute(text("ALTER TABLE repairs ADD COLUMN completed_at DATETIME"))

            customer_columns = {row[1] for row in connection.execute(text("PRAGMA table_info('customers')")).fetchall()}
            if 'tax_id_number' not in customer_columns:
                connection.execute(text("ALTER TABLE customers ADD COLUMN tax_id_number VARCHAR"))

            engine_columns = {row[1] for row in connection.execute(text("PRAGMA table_info('engines')")).fetchall()}
            if 'horsepower' not in engine_columns:
                connection.execute(text("ALTER TABLE engines ADD COLUMN horsepower VARCHAR"))
            engine_info = connection.execute(text("PRAGMA table_info('engines')")).fetchall()
            serial_column = next(row for row in engine_info if row[1] == 'serial_number')
            serial_constraints = [
                constraint for constraint in inspect(connection).get_unique_constraints("engines")
                if constraint["column_names"] == ["serial_number"]
            ]
            if serial_column[3] or serial_constraints:
                replacement_metadata = MetaData()
                models.Boat.__table__.to_metadata(replacement_metadata)
                models.EngineOrder.__table__.to_metadata(replacement_metadata)
                models.EngineOrderLine.__table__.to_metadata(replacement_metadata)
                replacement_table = models.Engine.__table__.to_metadata(
                    replacement_metadata,
                    name="engines_replacement",
                )
                connection.execute(CreateTable(replacement_table))
                replacement_columns = [column.name for column in replacement_table.columns]
                engine_columns = {row[1] for row in engine_info}
                source_columns = [column for column in replacement_columns if column in engine_columns]
                quoted_columns = ", ".join(f'"{column}"' for column in source_columns)
                connection.execute(text(
                    f"INSERT INTO engines_replacement ({quoted_columns}) "
                    f"SELECT {quoted_columns} FROM engines"
                ))
                connection.execute(text("DROP TABLE engines"))
                connection.execute(text("ALTER TABLE engines_replacement RENAME TO engines"))
                for index in models.Engine.__table__.indexes:
                    connection.execute(CreateIndex(index))

            engine_columns = {row[1] for row in connection.execute(text("PRAGMA table_info('engines')")).fetchall()}
            if 'order_line_id' not in engine_columns:
                connection.execute(text(
                    "ALTER TABLE engines ADD COLUMN order_line_id INTEGER "
                    "REFERENCES engine_order_lines(id)"
                ))
            if 'stock_managed' not in engine_columns:
                connection.execute(text(
                    "ALTER TABLE engines ADD COLUMN stock_managed BOOLEAN NOT NULL DEFAULT 0"
                ))

            part_columns = {row[1] for row in connection.execute(text("PRAGMA table_info('parts')")).fetchall()}
            if 'is_taxable' not in part_columns:
                connection.execute(text("ALTER TABLE parts ADD COLUMN is_taxable BOOLEAN NOT NULL DEFAULT 1"))
            if 'is_stockable' not in part_columns:
                connection.execute(text("ALTER TABLE parts ADD COLUMN is_stockable BOOLEAN NOT NULL DEFAULT 1"))
            if 'distributor_id' not in part_columns:
                connection.execute(text(
                    "ALTER TABLE parts ADD COLUMN distributor_id INTEGER "
                    "REFERENCES distributors(id) ON DELETE SET NULL"
                ))

            expense_columns = {row[1] for row in connection.execute(text("PRAGMA table_info('expenses')")).fetchall()}
            if 'distributor_id' not in expense_columns:
                connection.execute(text(
                    "ALTER TABLE expenses ADD COLUMN distributor_id INTEGER "
                    "REFERENCES distributors(id) ON DELETE SET NULL"
                ))
            if 'employee_id' not in expense_columns:
                connection.execute(text(
                    "ALTER TABLE expenses ADD COLUMN employee_id INTEGER "
                    "REFERENCES shop_employees(id) ON DELETE SET NULL"
                ))

            association_info = connection.execute(text("PRAGMA table_info('repair_parts')")).fetchall()
            association_columns = {row[1] for row in association_info}
            association_primary_key = {row[1] for row in association_info if row[5]}
            if association_primary_key != {"repair_id", "part_id"} or not {"quantity", "unit_price"}.issubset(association_columns):
                replacement_metadata = MetaData()
                models.Repair.__table__.to_metadata(replacement_metadata)
                models.Part.__table__.to_metadata(replacement_metadata)
                replacement_table = models.RepairPart.__table__.to_metadata(
                    replacement_metadata,
                    name="repair_parts_replacement",
                )
                connection.execute(CreateTable(replacement_table))
                quantity_expression = "COALESCE(rp.quantity, 1)" if "quantity" in association_columns else "1"
                price_expression = "COALESCE(rp.unit_price, p.selling_price)" if "unit_price" in association_columns else "p.selling_price"
                connection.execute(text(
                    "INSERT INTO repair_parts_replacement (repair_id, part_id, quantity, unit_price) "
                    f"SELECT rp.repair_id, rp.part_id, {quantity_expression}, {price_expression} "
                    "FROM repair_parts rp JOIN parts p ON p.id = rp.part_id"
                ))
                connection.execute(text("DROP TABLE repair_parts"))
                connection.execute(text("ALTER TABLE repair_parts_replacement RENAME TO repair_parts"))

            boat_info = connection.execute(text("PRAGMA table_info('boats')")).fetchall()
            boat_columns = {row[1] for row in boat_info}
            if 'boat_type' not in boat_columns:
                connection.execute(text("ALTER TABLE boats ADD COLUMN boat_type VARCHAR"))
            if 'primary_color' not in boat_columns:
                connection.execute(text("ALTER TABLE boats ADD COLUMN primary_color VARCHAR"))
            if 'secondary_color' not in boat_columns:
                connection.execute(text("ALTER TABLE boats ADD COLUMN secondary_color VARCHAR"))

            owner_column = next(row for row in boat_info if row[1] == 'owner_id')
            if owner_column[3]:
                replacement_metadata = MetaData()
                models.Customer.__table__.to_metadata(replacement_metadata)
                replacement_table = models.Boat.__table__.to_metadata(
                    replacement_metadata,
                    name="boats_replacement",
                )
                connection.execute(CreateTable(replacement_table))
                replacement_columns = [column.name for column in replacement_table.columns]
                boat_columns = {
                    row[1] for row in connection.execute(text("PRAGMA table_info('boats')")).fetchall()
                }
                source_columns = [column for column in replacement_columns if column in boat_columns]
                quoted_columns = ", ".join(f'"{column}"' for column in source_columns)
                connection.execute(text(
                    f"INSERT INTO boats_replacement ({quoted_columns}) "
                    f"SELECT {quoted_columns} FROM boats"
                ))
                connection.execute(text("DROP TABLE boats"))
                connection.execute(text("ALTER TABLE boats_replacement RENAME TO boats"))
                for index in models.Boat.__table__.indexes:
                    connection.execute(CreateIndex(index))
            connection.commit()
        finally:
            if connection.in_transaction():
                connection.rollback()
            connection.exec_driver_sql("PRAGMA foreign_keys=ON")
            connection.commit()

def migrate_engine_serial_index(database_engine):
    with database_engine.begin() as connection:
        if database_engine.dialect.name == "sqlite":
            connection.exec_driver_sql("BEGIN IMMEDIATE")
        inspector = inspect(connection)
        constraints = [
            item for item in inspector.get_unique_constraints("engines")
            if item["column_names"] == ["serial_number"]
        ]
        indexes = [
            item for item in inspector.get_indexes("engines")
            if item["unique"] and item["column_names"] == ["serial_number"]
            and item["name"] != "ix_engines_unique_serial_number"
            and not item.get("duplicates_constraint")
        ]
        serial_index = next(
            index for index in models.Engine.__table__.indexes
            if index.name == "ix_engines_unique_serial_number"
        )
        serial_index.create(connection, checkfirst=True)
        quote = connection.dialect.identifier_preparer.quote
        for constraint in constraints:
            if database_engine.dialect.name != "postgresql" or not constraint["name"]:
                raise RuntimeError("Cannot migrate the engine serial number unique constraint")
            connection.exec_driver_sql(
                f"ALTER TABLE engines DROP CONSTRAINT {quote(constraint['name'])}"
            )
        for index in indexes:
            connection.exec_driver_sql(f"DROP INDEX {quote(index['name'])}")


def migrate_engine_sale_fields(database_engine):
    with database_engine.begin() as connection:
        if database_engine.dialect.name == "sqlite":
            connection.exec_driver_sql("BEGIN IMMEDIATE")
        engine_columns = {column["name"] for column in inspect(connection).get_columns("engines")}
        for column, column_type in (("condition", "VARCHAR"), ("year", "INTEGER"), ("selling_price", "FLOAT")):
            if column not in engine_columns:
                guard = " IF NOT EXISTS" if database_engine.dialect.name == "postgresql" else ""
                connection.execute(text(f'ALTER TABLE engines ADD COLUMN{guard} "{column}" {column_type}'))


def migrate_engine_dispositions(database_engine):
    with database_engine.begin() as connection:
        if database_engine.dialect.name == "sqlite":
            connection.exec_driver_sql("BEGIN IMMEDIATE")
        columns = {column["name"] for column in inspect(connection).get_columns("repair_engine_sales")}
        for column, definition in (
            ("old_engine_id", "INTEGER REFERENCES engines(id)"),
            ("old_engine_disposition", "VARCHAR"),
            ("trade_in_cents", "INTEGER NOT NULL DEFAULT 0"),
            ("disposition_applied", "BOOLEAN NOT NULL DEFAULT false"),
        ):
            if column not in columns:
                guard = " IF NOT EXISTS" if database_engine.dialect.name == "postgresql" else ""
                connection.execute(text(f'ALTER TABLE repair_engine_sales ADD COLUMN{guard} "{column}" {definition}'))


migrate_engine_serial_index(engine)
migrate_engine_sale_fields(engine)
migrate_engine_dispositions(engine)

migrate_staff(engine)

app = FastAPI(title="Boat Mechanic Shop API", version="1.0.0")
MAX_ENGINES_PER_BOAT = 8


def is_real_engine_serial(serial):
    return bool(serial and serial.strip() and serial.strip().lower() not in {"n/a", "unreadable"})

# Enable CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins for Electron app
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup_event():
    print("Application startup complete")


@app.post("/api/invoice-vision/extract", tags=["Invoice Vision"])
async def extract_supplier_invoice(request: Request):
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > MAX_BYTES:
            raise HTTPException(status_code=413, detail="Choose a document no larger than 25 MB.")
    try:
        return await run_in_threadpool(extract_invoice, bytes(data))
    except VisionError as exc:
        raise HTTPException(status_code=exc.status, detail=str(exc)) from exc


@app.post("/api/invoice-vision/validate", tags=["Invoice Vision"])
def validate_invoice_lines(lines: list[LineAmounts]):
    return [line_status(line) for line in lines]


def generate_job_number(db: Session) -> str:
    """Generate a unique job number in format MMYYXXX (Month, Year, Sequential)."""
    from datetime import datetime

    today = datetime.utcnow()
    month = str(today.month).zfill(2)
    year = str(today.year)[2:]
    prefix = f"{month}{year}"

    sequence = 1
    while True:
        candidate = f"{prefix}{str(sequence).zfill(3)}"
        existing = db.query(models.Repair).filter(models.Repair.job_number == candidate).first()
        if not existing:
            return candidate
        sequence += 1


# ============================================================================
# CUSTOMERS
# ============================================================================

@app.post("/api/customers", response_model=CustomerResponse, tags=["Customers"])
def create_customer(customer: CustomerCreate, db: Session = Depends(get_db)):
    """Create a new customer"""
    # Check if email already exists
    if customer.email:
        existing = db.query(models.Customer).filter(
            models.Customer.email == customer.email
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="Email already registered")
    
    db_customer = models.Customer(**customer.dict())
    db.add(db_customer)
    db.commit()
    db.refresh(db_customer)
    return db_customer


@app.get("/api/customers/{customer_id}", response_model=CustomerResponse, tags=["Customers"])
def get_customer(customer_id: int, db: Session = Depends(get_db)):
    """Get customer by ID"""
    customer = db.query(models.Customer).filter(
        models.Customer.id == customer_id
    ).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    return customer


@app.get("/api/customers", response_model=list[CustomerResponse], tags=["Customers"])
def list_customers(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    """List all customers"""
    customers = db.query(models.Customer).offset(skip).limit(limit).all()
    return customers


@app.put("/api/customers/{customer_id}", response_model=CustomerResponse, tags=["Customers"])
def update_customer(customer_id: int, customer: CustomerUpdate, db: Session = Depends(get_db)):
    """Update a customer"""
    db_customer = db.query(models.Customer).filter(
        models.Customer.id == customer_id
    ).first()
    if not db_customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    
    update_data = customer.dict(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_customer, key, value)
    
    db.add(db_customer)
    db.commit()
    db.refresh(db_customer)
    return db_customer


# ============================================================================
# BOATS
# ============================================================================

@app.post("/api/boats", response_model=BoatResponse, tags=["Boats"])
def create_boat(boat: BoatCreate, db: Session = Depends(get_db)):
    """Create a new boat"""
    if boat.owner_id is not None:
        customer = db.query(models.Customer).filter(
            models.Customer.id == boat.owner_id
        ).first()
        if not customer:
            raise HTTPException(status_code=404, detail="Customer not found")
    
    # Check if registration number already exists
    existing = db.query(models.Boat).filter(
        models.Boat.registration_number == boat.registration_number
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Boat registration number already exists")
    
    db_boat = models.Boat(**boat.dict())
    db.add(db_boat)
    db.commit()
    db.refresh(db_boat)
    return db_boat


@app.get("/api/boats/{boat_id}", response_model=BoatResponse, tags=["Boats"])
def get_boat(boat_id: int, db: Session = Depends(get_db)):
    """Get boat by ID"""
    boat = db.query(models.Boat).filter(models.Boat.id == boat_id).first()
    if not boat:
        raise HTTPException(status_code=404, detail="Boat not found")
    return boat


@app.get("/api/boats", response_model=list[BoatResponse], tags=["Boats"])
def list_boats(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    """List all boats"""
    boats = db.query(models.Boat).offset(skip).limit(limit).all()
    return boats


@app.put("/api/boats/{boat_id}", response_model=BoatResponse, tags=["Boats"])
def update_boat(boat_id: int, boat: BoatUpdate, db: Session = Depends(get_db)):
    """Update a boat"""
    db_boat = db.query(models.Boat).filter(models.Boat.id == boat_id).first()
    if not db_boat:
        raise HTTPException(status_code=404, detail="Boat not found")
    
    update_data = boat.dict(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_boat, key, value)
    
    db.add(db_boat)
    db.commit()
    db.refresh(db_boat)
    return db_boat


# ============================================================================
# ENGINES
# ============================================================================

@app.post("/api/engines", response_model=EngineResponse, tags=["Engines"])
def create_engine(engine: EngineCreate, db: Session = Depends(get_db)):
    """Create a new engine"""
    # Check if serial number already exists
    if is_real_engine_serial(engine.serial_number):
        existing = db.query(models.Engine).filter(
            models.Engine.serial_number == engine.serial_number
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="Engine serial number already exists")
    
    # Verify boat exists if provided
    if engine.current_boat_id is not None:
        boat = db.query(models.Boat).filter(
            models.Boat.id == engine.current_boat_id
        ).first()
        if not boat:
            raise HTTPException(status_code=404, detail="Boat not found")
        attached_engine_count = db.query(models.Engine).filter(
            models.Engine.current_boat_id == engine.current_boat_id
        ).count()
        if attached_engine_count >= MAX_ENGINES_PER_BOAT:
            raise HTTPException(status_code=400, detail="A boat cannot have more than 8 attached engines")
    
    db_engine = models.Engine(**engine.dict())
    db.add(db_engine)
    db.commit()
    db.refresh(db_engine)
    return db_engine


@app.get("/api/engines/{engine_id}", response_model=EngineResponse, tags=["Engines"])
def get_engine(engine_id: int, db: Session = Depends(get_db)):
    """Get engine by ID"""
    engine = db.query(models.Engine).filter(models.Engine.id == engine_id).first()
    if not engine:
        raise HTTPException(status_code=404, detail="Engine not found")
    return engine


@app.get("/api/engines", response_model=list[EngineResponse], tags=["Engines"])
def list_engines(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    """List all engines"""
    engines = db.query(models.Engine).offset(skip).limit(limit).all()
    return engines


@app.put("/api/engines/{engine_id}", response_model=EngineResponse, tags=["Engines"])
def update_engine(engine_id: int, engine: EngineUpdate, db: Session = Depends(get_db)):
    """Update an engine"""
    if db.get_bind().dialect.name == "sqlite":
        db.execute(update(models.Engine).where(models.Engine.id == engine_id).values(id=engine_id))
    db_engine = db.query(models.Engine).filter(models.Engine.id == engine_id).with_for_update().first()
    if not db_engine:
        raise HTTPException(status_code=404, detail="Engine not found")
    
    update_data = engine.dict(exclude_unset=True)
    if (db_engine.status or "").lower() == "sold" and any(
        getattr(db_engine, field) != value for field, value in update_data.items()
    ):
        raise HTTPException(status_code=409, detail="A sold engine's details cannot be changed.")
    if (db_engine.status or "").lower() in {"reserved", "sold"} and (
        ("status" in update_data and update_data["status"] != db_engine.status)
        or ("current_boat_id" in update_data and update_data["current_boat_id"] != db_engine.current_boat_id)
    ):
        raise HTTPException(status_code=409, detail="This engine is reserved or sold on a repair ticket.")
    if (update_data.get("status") or "").lower() in {"reserved", "sold"} and update_data.get("status") != db_engine.status:
        raise HTTPException(status_code=409, detail="Reserve or sell engines through a repair ticket.")
    if is_real_engine_serial(update_data.get("serial_number")):
        existing = db.query(models.Engine).filter(
            models.Engine.serial_number == update_data["serial_number"],
            models.Engine.id != engine_id,
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="Engine serial number already exists")
    target_boat_id = update_data.get("current_boat_id", db_engine.current_boat_id)
    if target_boat_id is not None and (db_engine.status or "").lower() == "ordered":
        raise HTTPException(status_code=409, detail="An ordered engine must be received before it can be attached")
    if target_boat_id is not None and target_boat_id != db_engine.current_boat_id:
        boat = db.query(models.Boat).filter(models.Boat.id == target_boat_id).first()
        if not boat:
            raise HTTPException(status_code=404, detail="Boat not found")
        attached_engine_count = db.query(models.Engine).filter(
            models.Engine.current_boat_id == target_boat_id,
            models.Engine.id != db_engine.id,
        ).count()
        if attached_engine_count >= MAX_ENGINES_PER_BOAT:
            raise HTTPException(status_code=400, detail="A boat cannot have more than 8 attached engines")

    for key, value in update_data.items():
        setattr(db_engine, key, value)

    engine_status = (db_engine.status or "").lower()
    if "current_boat_id" in update_data:
        if target_boat_id is not None and engine_status == "in_stock":
            db_engine.status = "installed"
        elif (
            target_boat_id is None
            and engine_status == "installed"
            and db_engine.stock_managed
        ):
            db_engine.status = "in_stock"
    
    db.add(db_engine)
    db.commit()
    db.refresh(db_engine)
    return db_engine


@app.post("/api/engine-movements", response_model=EngineMovementResponse, tags=["Engines"])
def create_engine_movement(movement: EngineMovementCreate, db: Session = Depends(get_db)):
    """Record an engine movement"""
    # Verify engine exists
    engine = db.query(models.Engine).filter(
        models.Engine.id == movement.engine_id
    ).first()
    if not engine:
        raise HTTPException(status_code=404, detail="Engine not found")
    
    db_movement = models.EngineMovement(**movement.dict())
    db.add(db_movement)
    db.commit()
    db.refresh(db_movement)
    return db_movement


@app.post("/api/engine-stock", response_model=list[EngineResponse], tags=["Engine Stock"])
def create_engine_stock(stock: EngineStockCreate, db: Session = Depends(get_db)):
    """Add one or more already-owned engines to in-stock inventory."""
    serials = [serial.strip() for serial in stock.serial_numbers]
    normalized_serials = [serial.lower() for serial in serials if is_real_engine_serial(serial)]
    if len(set(normalized_serials)) != len(normalized_serials):
        raise HTTPException(status_code=409, detail="Serial numbers must be unique")

    existing_serials = db.query(models.Engine.serial_number).filter(
        func.lower(models.Engine.serial_number).in_(normalized_serials)
    ).all()
    if existing_serials:
        raise HTTPException(status_code=409, detail="One or more engine serial numbers already exist")

    engines = [
        models.Engine(
            serial_number=serial,
            engine_type=models.EngineType[stock.engine_type.value],
            make=stock.make,
            model=stock.model,
            horsepower=stock.horsepower,
            condition=stock.condition,
            year=stock.year,
            selling_price=stock.selling_price,
            status="in_stock",
            stock_managed=True,
        )
        for serial in serials
    ]
    db.add_all(engines)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=409, detail="One or more engine serial numbers already exist") from error
    for engine in engines:
        db.refresh(engine)
    return engines


@app.post("/api/engine-stock/{engine_id}/receive", response_model=EngineResponse, tags=["Engine Stock"])
def receive_engine_stock(engine_id: int, db: Session = Depends(get_db)):
    """Mark one ordered engine as received into stock."""
    engine = db.query(models.Engine).filter(models.Engine.id == engine_id).first()
    if not engine:
        raise HTTPException(status_code=404, detail="Engine not found")
    if engine.order_line_id is None or engine.status.lower() != "ordered":
        raise HTTPException(status_code=409, detail="Only ordered engines can be received")

    engine.status = "in_stock"
    db.commit()
    db.refresh(engine)
    return engine


@app.post("/api/engine-orders", response_model=EngineOrderResponse, tags=["Engine Stock"])
def create_engine_order(order: EngineOrderCreate, db: Session = Depends(get_db)):
    """Save a reviewed supplier order and create one ordered engine record per unit."""
    supplier = order.supplier.strip()
    if not supplier:
        raise HTTPException(status_code=422, detail="Supplier is required")

    serials = [
        serial
        for line in order.line_items
        for serial in line.serial_numbers
    ]
    normalized_serials = [serial.lower() for serial in serials if is_real_engine_serial(serial)]
    if sum(line.quantity_ordered for line in order.line_items) > 500:
        raise HTTPException(status_code=422, detail="A single order cannot contain more than 500 engine units")
    if len(set(normalized_serials)) != len(normalized_serials):
        raise HTTPException(status_code=409, detail="Serial numbers must be unique across the order")
    if any(len(line.serial_numbers) > line.quantity_ordered for line in order.line_items):
        raise HTTPException(status_code=422, detail="A line cannot have more serial numbers than ordered units")
    if normalized_serials:
        existing_serials = db.query(models.Engine.serial_number).filter(
            func.lower(models.Engine.serial_number).in_(normalized_serials)
        ).all()
        if existing_serials:
            raise HTTPException(status_code=409, detail="One or more engine serial numbers already exist")

    distributor = db.query(models.Distributor).filter(
        func.lower(models.Distributor.name) == supplier.lower()
    ).first()
    if not distributor:
        distributor = models.Distributor(name=supplier)
        db.add(distributor)
        db.flush()

    db_order = models.EngineOrder(
        supplier=supplier,
        invoice_number=order.invoice_number,
        invoice_date=order.invoice_date,
        work_order=order.work_order,
        purchase_order=order.purchase_order,
        terms=order.terms,
        invoice_total=order.invoice_total,
    )
    for line in order.line_items:
        db_line = models.EngineOrderLine(
            item_number=line.item_number,
            model=line.model,
            description=line.description,
            horsepower=line.horsepower,
            quantity_ordered=line.quantity_ordered,
            unit_cost=line.unit_cost,
        )
        db_order.line_items.append(db_line)
        for index in range(line.quantity_ordered):
            db_line.engines.append(models.Engine(
                serial_number=line.serial_numbers[index] if index < len(line.serial_numbers) else None,
                engine_type=models.EngineType.OUTBOARD,
                make=(order.engine_make or supplier).strip(),
                model=line.model,
                horsepower=line.horsepower,
                status="ordered",
                stock_managed=True,
            ))

    db.add(db_order)
    purchase_cost = order.invoice_total
    if purchase_cost is None:
        purchase_cost = sum(line.unit_cost * line.quantity_ordered for line in order.line_items)
    if purchase_cost > 0:
        db.add(models.Expense(
            expense_date=order.invoice_date or datetime.utcnow().date(),
            category="New Motors",
            description=f"New motor purchase{f' - invoice {order.invoice_number}' if order.invoice_number else ''}",
            vendor=supplier,
            amount=purchase_cost,
            notes="Engine and accessory purchase costs from scanned supplier order.",
            distributor_id=distributor.id,
        ))
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=409, detail="The order contains an engine serial number already in the system") from error
    db.refresh(db_order)
    return db_order


@app.get("/api/engine-orders", response_model=list[EngineOrderResponse], tags=["Engine Stock"])
def list_engine_orders(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return (
        db.query(models.EngineOrder)
        .order_by(models.EngineOrder.created_at.desc(), models.EngineOrder.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


# ============================================================================
# PARTS
# ============================================================================

@app.post("/api/parts", response_model=PartResponse, tags=["Parts"])
def create_part(part: PartCreate, db: Session = Depends(get_db)):
    """Create a new part"""
    # Check if part number already exists
    existing = db.query(models.Part).filter(
        models.Part.part_number == part.part_number
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Part number already exists")
    
    db_part = models.Part(**part.dict())
    db.add(db_part)
    db.commit()
    db.refresh(db_part)
    return db_part


@app.get("/api/parts/{part_id}/links", response_model=list[PartResponse], tags=["Parts"])
def list_linked_parts(part_id: int, db: Session = Depends(get_db)):
    part = db.query(models.Part).filter(models.Part.id == part_id).first()
    if not part:
        raise HTTPException(status_code=404, detail="Part not found")

    links = db.execute(
        select(models.part_links.c.part_id, models.part_links.c.linked_part_id).where(
            or_(
                models.part_links.c.part_id == part_id,
                models.part_links.c.linked_part_id == part_id,
            )
        )
    ).all()
    linked_ids = [
        row.linked_part_id if row.part_id == part_id else row.part_id
        for row in links
    ]
    return db.query(models.Part).filter(models.Part.id.in_(linked_ids)).order_by(models.Part.name).all()


@app.post("/api/parts/{part_id}/links/{linked_part_id}", status_code=204, tags=["Parts"])
def link_parts(part_id: int, linked_part_id: int, db: Session = Depends(get_db)):
    if part_id == linked_part_id:
        raise HTTPException(status_code=400, detail="A part cannot be linked to itself")

    parts = db.query(models.Part).filter(models.Part.id.in_([part_id, linked_part_id])).all()
    if len(parts) != 2:
        raise HTTPException(status_code=404, detail="Part not found")

    first_id, second_id = sorted((part_id, linked_part_id))
    exists = db.execute(
        select(models.part_links.c.part_id).where(
            models.part_links.c.part_id == first_id,
            models.part_links.c.linked_part_id == second_id,
        )
    ).first()
    if exists:
        raise HTTPException(status_code=409, detail="These parts are already linked")

    db.execute(models.part_links.insert().values(part_id=first_id, linked_part_id=second_id))
    db.commit()


@app.delete("/api/parts/{part_id}/links/{linked_part_id}", status_code=204, tags=["Parts"])
def unlink_parts(part_id: int, linked_part_id: int, db: Session = Depends(get_db)):
    first_id, second_id = sorted((part_id, linked_part_id))
    result = db.execute(
        models.part_links.delete().where(
            models.part_links.c.part_id == first_id,
            models.part_links.c.linked_part_id == second_id,
        )
    )
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Part link not found")
    db.commit()


@app.get("/api/parts/{part_id}", response_model=PartResponse, tags=["Parts"])
def get_part(part_id: int, db: Session = Depends(get_db)):
    """Get part by ID"""
    part = db.query(models.Part).filter(models.Part.id == part_id).first()
    if not part:
        raise HTTPException(status_code=404, detail="Part not found")
    return part


@app.get("/api/parts", response_model=list[PartResponse], tags=["Parts"])
def list_parts(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    """List all parts"""
    parts = db.query(models.Part).offset(skip).limit(limit).all()
    return parts


@app.post("/api/parts/import", tags=["Parts"])
def import_parts_receipt(receipt: PartReceiptImport, db: Session = Depends(get_db)):
    """Create or update parts from a distributor receipt and optionally apply them to repairs."""
    distributor_name = receipt.distributor_name.strip()
    if not distributor_name:
        raise HTTPException(status_code=422, detail="Distributor name is required")

    distributor = db.query(models.Distributor).filter(
        func.lower(models.Distributor.name) == distributor_name.lower()
    ).first()
    if not distributor:
        distributor = models.Distributor(name=distributor_name)
        db.add(distributor)
        db.flush()

    imported = []
    touched_repairs = set()

    for line in receipt.line_items:
        part_number = line.part_number.strip()
        name = line.name.strip()
        if not name or (line.is_stockable and not part_number):
            raise HTTPException(status_code=422, detail="Each stockable part needs a part number and every line needs a name")
        if not part_number:
            if line.repair_id is None:
                raise HTTPException(status_code=422, detail="Assign each sublet service to a repair ticket")
            part_number = f"SUBLET-{uuid4().hex}"

        part = db.query(models.Part).filter(models.Part.part_number == part_number).first()
        if part:
            part.name = name
            part.description = line.description or part.description
            part.category = line.category or part.category
            part.unit_cost = line.unit_cost
            part.selling_price = line.selling_price
            part.is_stockable = line.is_stockable
            if line.is_stockable:
                part.quantity_in_stock = (part.quantity_in_stock or 0) + line.quantity
            part.is_taxable = line.is_taxable
            part.distributor_id = distributor.id
        else:
            part = models.Part(
                part_number=part_number,
                name=name,
                description=line.description,
                category=line.category,
                unit_cost=line.unit_cost,
                selling_price=line.selling_price,
                quantity_in_stock=line.quantity if line.is_stockable else 0,
                reorder_level=5,
                is_taxable=line.is_taxable,
                is_stockable=line.is_stockable,
                distributor_id=distributor.id,
            )
            db.add(part)
            db.flush()

        if line.is_stockable:
            db.add(models.InventoryMovement(
                part_id=part.id,
                movement_type="in",
                quantity=line.quantity,
                notes=f"Imported from {distributor_name}" + (f" invoice {receipt.invoice_number}" if receipt.invoice_number else ""),
            ))

        if line.repair_id is not None:
            repair = lock_repair(db, line.repair_id)
            if any(payment.settlement for payment in repair.payments):
                raise HTTPException(status_code=409, detail="This ticket has been paid and its charges are locked. Use an unpaid repair ticket.")
            if normalize_repair_status(repair.status) == "COMPLETE":
                raise HTTPException(status_code=409, detail="This ticket is complete. Reopen it before adding charges.")

            existing = next((item for item in repair.part_items if item.part_id == part.id), None)
            if existing:
                existing.quantity += line.quantity
                existing.unit_price = line.selling_price
            else:
                repair.part_items.append(models.RepairPart(
                    part=part,
                    quantity=line.quantity,
                    unit_price=line.selling_price,
                ))
            touched_repairs.add(repair.id)

        imported.append(part.id)

    db.flush()
    for repair_id in touched_repairs:
        repair = db.query(models.Repair).filter(models.Repair.id == repair_id).first()
        if repair:
            calculate_repair_totals(db, repair)

    receipt_cost = sum(line.unit_cost * line.quantity for line in receipt.line_items)
    receipt_cost += receipt.shipping_amount + receipt.handling_amount + receipt.lcd_amount + receipt.tax_amount
    if receipt_cost > 0:
        fee_notes = [
            f"Shipping ${receipt.shipping_amount:.2f}" if receipt.shipping_amount else "",
            f"Handling ${receipt.handling_amount:.2f}" if receipt.handling_amount else "",
            f"LCD ${receipt.lcd_amount:.2f}" if receipt.lcd_amount else "",
            f"Supplier tax ${receipt.tax_amount:.2f}" if receipt.tax_amount else "",
        ]
        db.add(models.Expense(
            expense_date=receipt.invoice_date or datetime.utcnow().date(),
            category="Outsourced Service" if all(not line.is_stockable for line in receipt.line_items) else "Parts Purchase",
            description=f"Supplier purchase{f' - invoice {receipt.invoice_number}' if receipt.invoice_number else ''}",
            vendor=distributor_name,
            amount=receipt_cost,
            notes="; ".join(note for note in fee_notes if note) or None,
            distributor_id=distributor.id,
        ))

    db.commit()
    return {
        "distributor": {"id": distributor.id, "name": distributor.name},
        "imported_part_ids": imported,
    }


@app.put("/api/parts/{part_id}", response_model=PartResponse, tags=["Parts"])
def update_part(part_id: int, part: PartUpdate, db: Session = Depends(get_db)):
    """Update a part"""
    db_part = db.query(models.Part).filter(models.Part.id == part_id).first()
    if not db_part:
        raise HTTPException(status_code=404, detail="Part not found")
    
    update_data = part.dict(exclude_unset=True)
    if "part_number" in update_data:
        existing = db.query(models.Part).filter(
            models.Part.part_number == update_data["part_number"],
            models.Part.id != part_id,
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail="Part number already exists")
    for key, value in update_data.items():
        setattr(db_part, key, value)
    
    db.add(db_part)
    db.commit()
    db.refresh(db_part)
    return db_part


# ============================================================================
# DISTRIBUTORS
# ============================================================================

@app.post("/api/distributors", response_model=DistributorResponse, tags=["Distributors"])
def create_distributor(distributor: DistributorCreate, db: Session = Depends(get_db)):
    name = distributor.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Distributor name is required")
    db_distributor = models.Distributor(**distributor.dict(exclude={"name"}), name=name)
    db.add(db_distributor)
    db.commit()
    db.refresh(db_distributor)
    return db_distributor


@app.get("/api/distributors", response_model=list[DistributorResponse], tags=["Distributors"])
def list_distributors(db: Session = Depends(get_db)):
    return db.query(models.Distributor).order_by(models.Distributor.name).all()


@app.put("/api/distributors/{distributor_id}", response_model=DistributorResponse, tags=["Distributors"])
def update_distributor(distributor_id: int, distributor: DistributorUpdate, db: Session = Depends(get_db)):
    db_distributor = db.query(models.Distributor).filter(
        models.Distributor.id == distributor_id
    ).first()
    if not db_distributor:
        raise HTTPException(status_code=404, detail="Distributor not found")

    update_data = distributor.dict(exclude_unset=True)
    if "name" in update_data:
        update_data["name"] = update_data["name"].strip()
        if not update_data["name"]:
            raise HTTPException(status_code=400, detail="Distributor name is required")
    for key, value in update_data.items():
        setattr(db_distributor, key, value)
    db.commit()
    db.refresh(db_distributor)
    return db_distributor


# ============================================================================
# MECHANICS
# ============================================================================

@app.post("/api/mechanics", response_model=MechanicResponse, tags=["Mechanics"])
def create_mechanic(mechanic: MechanicCreate, db: Session = Depends(get_db)):
    return create_staff(StaffCreate(name=mechanic.name, is_mechanic=True,
                                    pay_type="billable_hour", pay_rate=mechanic.pay_rate), db)


@app.get("/api/mechanics", response_model=list[MechanicResponse], tags=["Mechanics"])
def list_mechanics(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return db.query(models.Staff).filter(models.Staff.is_mechanic.is_(True)).order_by(
        models.Staff.name
    ).offset(skip).limit(limit).all()


@app.put("/api/mechanics/{mechanic_id}", response_model=MechanicResponse, tags=["Mechanics"])
def update_mechanic(mechanic_id: int, mechanic: MechanicUpdate, db: Session = Depends(get_db)):
    db_mechanic = db.query(models.Staff).filter(models.Staff.id == mechanic_id, models.Staff.is_mechanic.is_(True)).first()
    if not db_mechanic:
        raise HTTPException(status_code=404, detail="Mechanic not found")

    if db_mechanic.pay_type == "owner_draw" and mechanic.pay_rate != 0:
        raise HTTPException(status_code=422, detail="Owner draw rate must be zero")
    db_mechanic.pay_rate = mechanic.pay_rate
    db.query(models.Repair).filter(
        func.lower(models.Repair.mechanic_name) == db_mechanic.name.lower(),
        models.Repair.mechanic_pay_rate.is_(None),
    ).update(
        {models.Repair.mechanic_pay_rate: mechanic.pay_rate},
        synchronize_session=False,
    )
    db.commit()
    db.refresh(db_mechanic)
    return db_mechanic


@app.get("/api/staff", response_model=list[StaffResponse], tags=["Staff"])
def list_staff(db: Session = Depends(get_db)):
    return db.query(models.Staff).order_by(models.Staff.name, models.Staff.id).all()


@app.post("/api/staff", response_model=StaffResponse, tags=["Staff"])
def create_staff(staff: StaffCreate, db: Session = Depends(get_db)):
    if db.query(models.Staff).filter(func.lower(func.trim(models.Staff.name)) == staff.name.lower()).first():
        raise HTTPException(status_code=409, detail="A staff member with this name already exists")
    if staff.emp_number and db.query(models.Staff).filter(func.lower(models.Staff.emp_number) == staff.emp_number.lower()).first():
        raise HTTPException(status_code=409, detail="Employee number is already in use")
    member = models.Staff(**staff.model_dump())
    db.add(member)
    db.commit()
    db.refresh(member)
    return member


@app.put("/api/staff/{staff_id}", response_model=StaffResponse, tags=["Staff"])
def update_staff(staff_id: int, staff: StaffCreate, db: Session = Depends(get_db)):
    member = db.get(models.Staff, staff_id)
    if not member:
        raise HTTPException(status_code=404, detail="Staff member not found")
    if db.query(models.Staff).filter(models.Staff.id != staff_id, func.lower(func.trim(models.Staff.name)) == staff.name.lower()).first():
        raise HTTPException(status_code=409, detail="A staff member with this name already exists")
    if staff.emp_number and db.query(models.Staff).filter(models.Staff.id != staff_id, func.lower(models.Staff.emp_number) == staff.emp_number.lower()).first():
        raise HTTPException(status_code=409, detail="Employee number is already in use")
    if staff.pay_type != "hourly_clock" and db.query(models.TimeEntry).filter_by(staff_id=staff_id, clock_out=None).first():
        raise HTTPException(status_code=409, detail="Clock out before changing this staff member's pay type")
    old_name = member.name
    if old_name != staff.name:
        repairs = db.query(models.Repair).filter(func.lower(func.trim(models.Repair.mechanic_name)) == old_name.strip().lower())
        duplicate = db.query(models.Staff).filter(
            models.Staff.id != staff_id,
            func.lower(func.trim(models.Staff.name)) == old_name.strip().lower(),
        ).first()
        if duplicate and repairs.first():
            raise HTTPException(status_code=409, detail="Multiple staff members share this name. Reassign their repair tickets before renaming.")
        repairs.update(
            {models.Repair.mechanic_name: staff.name}, synchronize_session=False,
        )
    for field, value in staff.model_dump().items():
        setattr(member, field, value)
    db.commit()
    db.refresh(member)
    return member


@app.post("/api/time-entries/clock-in", response_model=TimeEntryResponse, tags=["Staff"])
def clock_in(entry: TimeEntryCreate, db: Session = Depends(get_db)):
    member = db.get(models.Staff, entry.staff_id)
    if not member:
        raise HTTPException(status_code=404, detail="Staff member not found")
    if member.pay_type != "hourly_clock":
        raise HTTPException(status_code=422, detail="Only hourly clock staff may clock in")
    if db.query(models.TimeEntry).filter_by(staff_id=entry.staff_id, clock_out=None).first():
        raise HTTPException(status_code=409, detail="Staff member is already clocked in")
    time_entry = models.TimeEntry(staff_id=entry.staff_id, clock_in=datetime.now(timezone.utc).replace(tzinfo=None), notes=entry.notes)
    db.add(time_entry)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Staff member is already clocked in") from exc
    db.refresh(time_entry)
    return time_entry


@app.post("/api/time-entries/clock-out", response_model=TimeEntryResponse, tags=["Staff"])
def clock_out(entry: TimeEntryCreate, db: Session = Depends(get_db)):
    open_entry = db.query(models.TimeEntry).filter_by(staff_id=entry.staff_id, clock_out=None).first()
    if not open_entry:
        raise HTTPException(status_code=409, detail="Staff member is not clocked in")
    values = {models.TimeEntry.clock_out: datetime.now(timezone.utc).replace(tzinfo=None)}
    if entry.notes is not None:
        values[models.TimeEntry.notes] = entry.notes
    updated = db.query(models.TimeEntry).filter_by(id=open_entry.id, clock_out=None).update(
        values, synchronize_session=False,
    )
    if not updated:
        raise HTTPException(status_code=409, detail="Staff member is not clocked in")
    db.commit()
    db.refresh(open_entry)
    return open_entry


@app.get("/api/time-entries", response_model=list[TimeEntryResponse], tags=["Staff"])
def list_time_entries(start: datetime | None = None, end: datetime | None = None, db: Session = Depends(get_db)):
    def as_utc(value):
        return value.astimezone(timezone.utc).replace(tzinfo=None) if value and value.tzinfo else value
    start, end = as_utc(start), as_utc(end)
    if start and end and start >= end:
        raise HTTPException(status_code=422, detail="Start must be before end")
    query = db.query(models.TimeEntry)
    if start:
        query = query.filter(or_(models.TimeEntry.clock_out.is_(None), models.TimeEntry.clock_out > start))
    if end:
        query = query.filter(models.TimeEntry.clock_in < end)
    return query.order_by(models.TimeEntry.clock_in).all()


@app.get("/api/time-entries/hours", tags=["Staff"])
def time_entry_hours(staff_id: int, start: datetime, end: datetime, db: Session = Depends(get_db)):
    if not db.get(models.Staff, staff_id):
        raise HTTPException(status_code=404, detail="Staff member not found")
    entries = list_time_entries(start, end, db)
    start = start.astimezone(timezone.utc).replace(tzinfo=None) if start.tzinfo else start
    end = end.astimezone(timezone.utc).replace(tzinfo=None) if end.tzinfo else end
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    seconds = sum(
        max(0, (min(entry.clock_out or now, end, now) - max(entry.clock_in, start)).total_seconds())
        for entry in entries if entry.staff_id == staff_id
    )
    return {"staff_id": staff_id, "hours": seconds / 3600}


# ============================================================================
# FINANCIALS
# ============================================================================

@app.post("/api/expenses", response_model=ExpenseResponse, tags=["Financials"])
def create_expense(expense: ExpenseCreate, db: Session = Depends(get_db)):
    if expense.distributor_id is not None and not db.query(models.Distributor).filter(
        models.Distributor.id == expense.distributor_id
    ).first():
        raise HTTPException(status_code=404, detail="Distributor not found")
    if expense.employee_id is not None and not db.query(models.ShopEmployee).filter(
        models.ShopEmployee.id == expense.employee_id
    ).first():
        raise HTTPException(status_code=404, detail="Employee not found")
    if expense.staff_id is not None and not db.get(models.Staff, expense.staff_id):
        raise HTTPException(status_code=404, detail="Staff member not found")
    values = expense.model_dump()
    if expense.employee_id is not None:
        legacy_staff = db.query(models.Staff).filter_by(legacy_employee_id=expense.employee_id).first()
        if not legacy_staff or (expense.staff_id is not None and expense.staff_id != legacy_staff.id):
            raise HTTPException(status_code=422, detail="Employee and staff references do not match")
        values["staff_id"] = legacy_staff.id
    db_expense = models.Expense(**values)
    db.add(db_expense)
    db.commit()
    db.refresh(db_expense)
    return db_expense


@app.post("/api/expenses/import", response_model=list[ExpenseResponse], tags=["Financials"])
def import_expenses(expense_import: ExpenseImport, db: Session = Depends(get_db)):
    imported = []
    for item in expense_import.items:
        distributor = None
        distributor_name = (item.distributor_name or "").strip()
        if distributor_name:
            distributor = db.query(models.Distributor).filter(
                func.lower(models.Distributor.name) == distributor_name.lower()
            ).first()
            if not distributor:
                distributor = models.Distributor(name=distributor_name)
                db.add(distributor)
                db.flush()

        employee = None
        employee_number = (item.employee_number or "").strip()
        employee_name = (item.employee_name or "").strip()
        if employee_number or employee_name:
            if employee_number:
                employee = db.query(models.Staff).filter(
                    func.lower(models.Staff.emp_number) == employee_number.lower()
                ).first()
            if not employee and employee_name:
                matches = db.query(models.Staff).filter(
                    func.lower(func.trim(models.Staff.name)) == employee_name.lower()
                ).all()
                if len(matches) > 1:
                    raise HTTPException(status_code=422, detail=f"Multiple staff members match {employee_name}; review the employee number.")
                if matches:
                    employee = matches[0]
                    if employee_number and employee.emp_number and employee.emp_number.lower() != employee_number.lower():
                        raise HTTPException(status_code=422, detail=f"Employee number conflicts with existing staff member {employee_name}.")
                    if employee_number and not employee.emp_number:
                        employee.emp_number = employee_number
            if not employee:
                if not employee_name:
                    raise HTTPException(
                        status_code=422,
                        detail=f"Employee name is required for employee number {employee_number}",
                    )
                employee = models.Staff(
                    emp_number=employee_number or None,
                    name=employee_name,
                    pay_type="owner_draw", pay_rate=0, is_mechanic=False,
                )
                db.add(employee)
                db.flush()

        expense = models.Expense(
            expense_date=item.expense_date,
            category=item.category.strip(),
            description=item.description.strip(),
            vendor=(item.vendor or "").strip() or None,
            amount=item.amount,
            notes=(item.notes or "").strip() or None,
            distributor_id=distributor.id if distributor else None,
            staff_id=employee.id if employee else None,
        )
        db.add(expense)
        imported.append(expense)

    db.commit()
    for expense in imported:
        db.refresh(expense)
    return imported


@app.get("/api/expenses", response_model=list[ExpenseResponse], tags=["Financials"])
def list_expenses(skip: int = 0, limit: int = 1000, db: Session = Depends(get_db)):
    return (
        db.query(models.Expense)
        .order_by(models.Expense.expense_date.desc(), models.Expense.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )


@app.get("/api/employees", response_model=list[ShopEmployeeResponse], tags=["Financials"])
def list_shop_employees(db: Session = Depends(get_db)):
    return db.query(models.ShopEmployee).order_by(
        models.ShopEmployee.name, models.ShopEmployee.employee_number
    ).all()


# ============================================================================
# REPAIRS
# ============================================================================

PAYMENT_READY_STATUSES = {"AWAITING_PAYMENT", "AWAITING_PICKUP", "COMPLETE"}


def normalize_repair_status(value) -> str:
    return str(getattr(value, "value", value)).upper()


def find_mechanic_by_name(db: Session, name: str | None):
    normalized_name = (name or "").strip().lower()
    if not normalized_name:
        return None
    return db.query(models.Staff).filter(
        models.Staff.is_mechanic.is_(True), func.lower(models.Staff.name) == normalized_name
    ).first()


def cents(value) -> int:
    return int((Decimal(str(value or 0)) * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def lock_repair(db: Session, repair_id: int):
    if db.get_bind().dialect.name == "sqlite":
        db.execute(update(models.Repair).where(models.Repair.id == repair_id).values(id=repair_id))
    repair = db.query(models.Repair).filter(models.Repair.id == repair_id).with_for_update().first()
    if not repair:
        raise HTTPException(status_code=404, detail="Repair not found")
    return repair


def reserve_engine(db: Session, sale):
    changed = db.query(models.Engine).filter(
        models.Engine.id == sale.engine_id, models.Engine.status == "in_stock",
        models.Engine.stock_managed.is_(True), models.Engine.current_boat_id.is_(None),
    ).update({models.Engine.status: "reserved"}, synchronize_session="fetch")
    if changed != 1:
        raise HTTPException(status_code=409, detail=f"Engine {sale.engine_id} is no longer available.")
    sale.active = True


def sync_engine_sales(db: Session, repair, items, status: str):
    if items is not None:
        requested = {item["engine_id"]: item for item in items}
        if len(requested) != len(items):
            raise HTTPException(status_code=422, detail="An engine cannot be added twice.")
        old_ids = [item["old_engine_id"] for item in items if item.get("old_engine_id") is not None]
        if len(old_ids) != len(set(old_ids)):
            raise HTTPException(status_code=422, detail="An old engine cannot be used for more than one sale.")
        if set(old_ids) & set(requested):
            raise HTTPException(status_code=422, detail="An engine being sold cannot also be an old engine on this ticket.")
        for item in items:
            item.setdefault("old_engine_id", None)
            item.setdefault("old_engine_disposition", None)
            item.setdefault("trade_in_cents", 0)
            disposition = item.get("old_engine_disposition")
            old_id = item.get("old_engine_id")
            credit = item.get("trade_in_cents", 0)
            if (disposition in {"customer", "trade", "scrap"}) != (old_id is not None):
                raise HTTPException(status_code=422, detail="Select the old engine and what will happen to it.")
            if credit and disposition != "trade":
                raise HTTPException(status_code=422, detail="A trade-in value requires a traded-in engine.")
            if credit > item["price_cents"]:
                raise HTTPException(status_code=422, detail="Trade-in value cannot exceed the engine selling price.")
            if old_id == item["engine_id"]:
                raise HTTPException(status_code=422, detail="The old and new engines must be different.")
        for sale in list(repair.engine_sales):
            item = requested.pop(sale.engine_id, None)
            if item is None:
                if sale.sold:
                    raise HTTPException(status_code=409, detail="A sold engine cannot be removed from its ticket.")
                if sale.active:
                    sale.engine.status = "in_stock"
                repair.engine_sales.remove(sale)
            else:
                if sale.sold and sale.price_cents != item["price_cents"]:
                    raise HTTPException(status_code=409, detail="A sold engine's price cannot be changed.")
                if sale.disposition_applied and any(
                    getattr(sale, field) != item.get(field)
                    for field in ("old_engine_id", "old_engine_disposition", "trade_in_cents")
                ):
                    raise HTTPException(status_code=409, detail="An applied old-engine disposition cannot be changed.")
                sale.price_cents = item["price_cents"]
                for field in ("old_engine_id", "old_engine_disposition", "trade_in_cents"):
                    setattr(sale, field, item.get(field))
        for item in requested.values():
            sale = models.RepairEngineSale(**item, active=False, sold=False)
            repair.engine_sales.append(sale)

    for sale in repair.engine_sales:
        if status == "CANCELLED":
            if sale.sold:
                raise HTTPException(status_code=409, detail="A ticket with a sold engine cannot be cancelled.")
            if sale.active:
                sale.engine.status = "in_stock"
                sale.active = False
        elif not sale.active and not sale.sold:
            reserve_engine(db, sale)


def finalize_engine_sales(db: Session, repair):
    pending = [sale for sale in repair.engine_sales if not sale.disposition_applied and (not sale.sold or sale.old_engine_disposition)]
    if not pending:
        return
    if db.get_bind().dialect.name == "sqlite":
        db.execute(update(models.Boat).where(models.Boat.id == repair.boat_id).values(id=repair.boat_id))
    db.query(models.Boat).filter_by(id=repair.boat_id).with_for_update().one()
    attached = db.query(models.Engine).filter_by(current_boat_id=repair.boat_id).with_for_update().all()
    attached_ids = {engine.id for engine in attached}
    for sale in pending:
        if sale.sold:
            if not sale.active or sale.engine.status != "sold":
                raise HTTPException(status_code=409, detail="The previously sold engine is no longer owned by this sale.")
            if sale.engine.current_boat_id not in (None, repair.boat_id):
                raise HTTPException(status_code=409, detail="The sold engine is already attached to another boat.")
        if sale.old_engine_disposition is None:
            if attached_ids:
                raise HTTPException(status_code=409, detail="Choose what happens to the boat's old engine before completing the sale.")
            sale.old_engine_disposition = "none"
        if sale.old_engine_id is not None and sale.old_engine_id not in attached_ids:
            raise HTTPException(status_code=409, detail="The selected old engine is no longer attached to this boat.")
    removed_ids = {sale.old_engine_id for sale in pending if sale.old_engine_id is not None}
    added_ids = {sale.engine_id for sale in pending}
    if len((attached_ids - removed_ids) | added_ids) > MAX_ENGINES_PER_BOAT:
        raise HTTPException(status_code=409, detail="The boat cannot have more than 8 attached engines.")
    for sale in repair.engine_sales:
        if sale in pending:
            new_engine = db.query(models.Engine).filter_by(id=sale.engine_id).with_for_update().one()
        if sale.active and not sale.sold:
            changed = db.query(models.Engine).filter(
                models.Engine.id == sale.engine_id, models.Engine.status == "reserved",
            ).update({models.Engine.status: "sold"}, synchronize_session="fetch")
            if changed != 1:
                raise HTTPException(status_code=409, detail=f"Reserved engine {sale.engine_id} is unavailable.")
            sale.sold = True
        if sale not in pending:
            continue
        if sale.old_engine_id is not None:
            old = db.query(models.Engine).filter_by(id=sale.old_engine_id).with_for_update().one()
            if old.status in {"reserved", "ordered"}:
                raise HTTPException(status_code=409, detail="The old engine is reserved or on order.")
            old.current_boat_id = None
            old.status = {"customer": "removed", "trade": "in_stock", "scrap": "scrapped"}[sale.old_engine_disposition]
            old.stock_managed = sale.old_engine_disposition == "trade"
            if old.stock_managed:
                old.condition = "Used"
                for previous_sale in old.sale_history:
                    if previous_sale.active:
                        previous_sale.active = False
            db.add(models.EngineMovement(engine_id=old.id, from_boat_id=repair.boat_id,
                                         movement_type=sale.old_engine_disposition, notes=f"Ticket {repair.job_number}"))
        new_engine.current_boat_id = repair.boat_id
        db.add(models.EngineMovement(engine_id=sale.engine_id, to_boat_id=repair.boat_id,
                                     movement_type="installed", notes=f"Ticket {repair.job_number}"))
        sale.disposition_applied = True


def calculate_repair_totals(db: Session, repair: models.Repair):
    """Calculate and update repair totals"""
    parts_subtotal = cents(sum(
        part_item.unit_price * part_item.quantity
        for part_item in repair.part_items
    )) / 100
    taxable_parts_subtotal = cents(sum(
        part_item.unit_price * part_item.quantity
        for part_item in repair.part_items
        if part_item.part.is_taxable
    )) / 100
    labor_subtotal = cents(Decimal(str(repair.labor_hours or 0)) * Decimal(str(repair.labor_rate or 0))) / 100

    engine_subtotal = sum(item.price_cents - item.trade_in_cents for item in repair.engine_sales) / 100
    subtotal = parts_subtotal + labor_subtotal + engine_subtotal
    tax_amount = cents((Decimal(str(taxable_parts_subtotal)) + Decimal(str(labor_subtotal))
                        + Decimal(str(engine_subtotal))) * Decimal(str(repair.tax_rate or 0)) / 100) / 100
    total = cents(Decimal(str(subtotal)) + Decimal(str(tax_amount))) / 100
    
    repair.parts_subtotal = parts_subtotal
    repair.labor_subtotal = labor_subtotal
    repair.tax_amount = tax_amount
    repair.total = total
    
    return repair


def validate_ticket_payment(repair):
    if repair.paid_cents > cents(repair.total):
        refund = (repair.paid_cents - cents(repair.total)) / 100
        raise HTTPException(status_code=409, detail=f"Record a refund of at least ${refund:.2f} before saving this ticket.")
    if normalize_repair_status(repair.status) == "COMPLETE" and repair.balance_cents:
        raise HTTPException(status_code=409, detail="The ticket must be fully paid before it can be completed.")
    if normalize_repair_status(repair.status) == "CANCELLED" and repair.paid_cents:
        raise HTTPException(status_code=409, detail="Refund payments before cancelling this ticket.")


def validate_settled_changes(repair, values, parts, sales):
    if any(sale.sold for sale in repair.engine_sales) and "customer_id" in values and values["customer_id"] != repair.customer_id:
        raise HTTPException(status_code=409, detail="A sold engine cannot be reassigned to another customer.")
    if any(sale.sold for sale in repair.engine_sales) and "boat_id" in values and values["boat_id"] != repair.boat_id:
        raise HTTPException(status_code=409, detail="A sold engine cannot be reassigned to another boat.")
    if not any(payment.settlement for payment in repair.payments):
        return
    for field in ("customer_id", "labor_hours", "labor_rate", "tax_rate"):
        if field in values and values[field] != getattr(repair, field):
            raise HTTPException(status_code=409, detail="Financial details cannot be changed after a ticket has been paid.")
    if parts is not None:
        old = sorted((item.part_id, item.quantity, cents(item.unit_price)) for item in repair.part_items)
        new = sorted((item["part_id"], item["quantity"], cents(item["unit_price"])) for item in parts)
        if old != new:
            raise HTTPException(status_code=409, detail="Parts cannot be changed after a ticket has been paid.")
    if sales is not None:
        old = sorted((item.engine_id, item.price_cents) for item in repair.engine_sales)
        new = sorted((item["engine_id"], item["price_cents"]) for item in sales)
        if old != new:
            raise HTTPException(status_code=409, detail="Engine sales cannot be changed after a ticket has been paid.")


def reconcile_repair_recognition(repair):
    if repair.balance_cents or not any(payment.settlement for payment in repair.payments):
        return
    fields = ("recognition_labor_cents", "recognition_parts_cents", "recognition_engine_cents", "recognition_tax_cents")
    target = [cents(repair.labor_subtotal), cents(repair.parts_subtotal), cents(repair.engine_subtotal)]
    target.append(cents(repair.total) - sum(target))
    entries = list(repair.payments) + list(repair.financial_adjustments)
    differences = [value - sum(getattr(entry, field) for entry in entries) for field, value in zip(fields, target)]
    if any(differences):
        repair.financial_adjustments.append(models.RepairFinancialAdjustment(
            adjustment_date=date.today(), **dict(zip(fields, differences)),
        ))


@app.post("/api/repairs", response_model=RepairResponse, tags=["Repairs"])
def create_repair(repair: RepairCreate, db: Session = Depends(get_db)):
    """Create a new repair job"""
    # Verify references
    customer = db.query(models.Customer).filter(
        models.Customer.id == repair.customer_id
    ).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    
    boat = db.query(models.Boat).filter(
        models.Boat.id == repair.boat_id
    ).first()
    if not boat:
        raise HTTPException(status_code=404, detail="Boat not found")
    
    if repair.engine_id:
        engine = db.query(models.Engine).filter(
            models.Engine.id == repair.engine_id
        ).first()
        if not engine:
            raise HTTPException(status_code=404, detail="Engine not found")
    
    # Auto-generate job number
    job_number = generate_job_number(db)
    
    repair_data = repair.dict(exclude={"parts", "engine_sales"})
    repair_data["job_number"] = job_number
    mechanic = find_mechanic_by_name(db, repair_data.get("mechanic_name"))
    repair_data["mechanic_name"] = repair_data.get("mechanic_name") or None
    repair_data["mechanic_pay_rate"] = mechanic.pay_rate if mechanic else None
    if normalize_repair_status(repair.status) == "COMPLETE":
        repair_data["completed_at"] = datetime.utcnow()
    if normalize_repair_status(repair.status) in PAYMENT_READY_STATUSES:
        repair_data["payment_ready_at"] = datetime.utcnow()
    db_repair = models.Repair(**repair_data)
    
    # Add parts
    for part_item in repair.parts:
        part = db.query(models.Part).filter(
            models.Part.id == part_item.part_id
        ).first()
        if not part:
            raise HTTPException(status_code=404, detail=f"Part {part_item.part_id} not found")
        db_repair.part_items.append(models.RepairPart(
            part=part,
            quantity=part_item.quantity,
            unit_price=part_item.unit_price,
        ))
    
    sync_engine_sales(db, db_repair, [item.dict() for item in repair.engine_sales], normalize_repair_status(repair.status))
    db_repair = calculate_repair_totals(db, db_repair)
    validate_ticket_payment(db_repair)
    if db_repair.balance_cents == 0 and normalize_repair_status(db_repair.status) != "CANCELLED":
        finalize_engine_sales(db, db_repair)
    db.add(db_repair)
    db.commit()
    db.refresh(db_repair)
    return db_repair


@app.get("/api/repairs/{repair_id}", response_model=RepairResponse, tags=["Repairs"])
def get_repair(repair_id: int, db: Session = Depends(get_db)):
    """Get repair by ID"""
    repair = db.query(models.Repair).filter(
        models.Repair.id == repair_id
    ).first()
    if not repair:
        raise HTTPException(status_code=404, detail="Repair not found")
    return repair


@app.get("/api/repairs", response_model=list[RepairInvoiceResponse], tags=["Repairs"])
def list_repairs(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    """List all repairs with related boat and customer info"""
    repairs = db.query(models.Repair).offset(skip).limit(limit).all()
    return repairs


@app.put("/api/repairs/{repair_id}", response_model=RepairResponse, tags=["Repairs"])
def update_repair(repair_id: int, repair: RepairUpdate, db: Session = Depends(get_db)):
    """Update a repair"""
    db_repair = lock_repair(db, repair_id)
    
    update_data = repair.dict(exclude_unset=True)
    parts_data = update_data.pop("parts", None)
    sales_data = update_data.pop("engine_sales", None)
    validate_settled_changes(db_repair, update_data, parts_data, sales_data)
    previous_status = normalize_repair_status(db_repair.status)
    previous_mechanic_name = (db_repair.mechanic_name or "").strip().lower()

    if "mechanic_name" in update_data:
        next_mechanic_name = (update_data["mechanic_name"] or "").strip()
        update_data["mechanic_name"] = next_mechanic_name or None
        if next_mechanic_name.lower() != previous_mechanic_name:
            mechanic = find_mechanic_by_name(db, next_mechanic_name)
            db_repair.mechanic_pay_rate = mechanic.pay_rate if mechanic else None
        elif db_repair.mechanic_pay_rate is None:
            mechanic = find_mechanic_by_name(db, next_mechanic_name)
            if mechanic:
                db_repair.mechanic_pay_rate = mechanic.pay_rate

    for key, value in update_data.items():
        setattr(db_repair, key, value)

    next_status = normalize_repair_status(db_repair.status)
    if next_status == "COMPLETE":
        if previous_status != "COMPLETE" or db_repair.completed_at is None:
            db_repair.completed_at = datetime.utcnow()
    else:
        db_repair.completed_at = None

    if next_status in PAYMENT_READY_STATUSES:
        if previous_status not in PAYMENT_READY_STATUSES or db_repair.payment_ready_at is None:
            db_repair.payment_ready_at = datetime.utcnow()
    else:
        db_repair.payment_ready_at = None

    if parts_data is not None:
        db_repair.part_items.clear()
        db.flush()
        for part_item in parts_data:
            part_id = part_item.get("part_id") if isinstance(part_item, dict) else getattr(part_item, "part_id", None)
            if part_id is None:
                continue
            part = db.query(models.Part).filter(models.Part.id == part_id).first()
            if not part:
                raise HTTPException(status_code=404, detail=f"Part {part_id} not found")
            quantity = part_item.get("quantity") if isinstance(part_item, dict) else part_item.quantity
            unit_price = part_item.get("unit_price") if isinstance(part_item, dict) else part_item.unit_price
            db_repair.part_items.append(models.RepairPart(
                part=part,
                quantity=quantity,
                unit_price=unit_price,
            ))
    
    sync_engine_sales(db, db_repair, sales_data, next_status)
    db_repair = calculate_repair_totals(db, db_repair)
    validate_ticket_payment(db_repair)
    if db_repair.balance_cents == 0 and next_status != "CANCELLED":
        finalize_engine_sales(db, db_repair)
        reconcile_repair_recognition(db_repair)
    db.add(db_repair)
    db.commit()
    db.refresh(db_repair)
    return db_repair


@app.delete("/api/repairs/{repair_id}", status_code=204, tags=["Repairs"])
def delete_repair(repair_id: int, db: Session = Depends(get_db)):
    repair = lock_repair(db, repair_id)
    if repair.payments or any(item.sold for item in repair.engine_sales):
        raise HTTPException(status_code=409, detail="Tickets with payments or sold engines cannot be deleted.")
    for sale in repair.engine_sales:
        if sale.active:
            sale.engine.status = "in_stock"
    db.delete(repair)
    db.commit()


def allocate_payment(amount: int, weights: list[int]) -> list[int]:
    total = sum(weights)
    if total <= 0:
        raise HTTPException(status_code=409, detail="A zero-value ticket cannot receive a payment.")
    portions = [amount * weight // total for weight in weights]
    remainder = amount - sum(portions)
    order = sorted(range(len(weights)), key=lambda index: (amount * weights[index] % total, -index), reverse=True)
    for index in order[:remainder]:
        portions[index] += 1
    return portions


def record_payment(db: Session, repair_id: int, payment: RepairPaymentCreate, reversal_of_id: int | None = None):
    repair = lock_repair(db, repair_id)
    previous = db.query(models.RepairPayment).filter_by(idempotency_key=payment.idempotency_key).first()
    if previous:
        if (previous.repair_id != repair_id or previous.kind != payment.kind
                or previous.amount_cents != payment.amount_cents or previous.payment_date != payment.payment_date
                or previous.notes != payment.notes or previous.reversal_of_id != reversal_of_id):
            raise HTTPException(status_code=409, detail="This payment request ID has already been used.")
        return repair
    if normalize_repair_status(repair.status) == "CANCELLED":
        raise HTTPException(status_code=409, detail="Reopen the ticket before recording payments.")
    if payment.payment_date > date.today():
        raise HTTPException(status_code=422, detail="Payment dates cannot be in the future.")
    if repair.payments and payment.payment_date < max(item.payment_date for item in repair.payments):
        raise HTTPException(status_code=409, detail="The payment date cannot precede an existing payment or refund.")
    if payment.kind == "payment" and payment.amount_cents > repair.balance_cents:
        raise HTTPException(status_code=422, detail="Payment cannot exceed the remaining balance.")
    if payment.kind == "refund" and payment.amount_cents > repair.paid_cents:
        raise HTTPException(status_code=422, detail="Refund cannot exceed payments received.")
    if payment.kind == "refund" and normalize_repair_status(repair.status) == "COMPLETE":
        raise HTTPException(status_code=409, detail="Move the completed ticket to Awaiting Payment before recording a refund.")
    if reversal_of_id is not None:
        original = next((item for item in repair.payments if item.id == reversal_of_id), None)
        if not original or original.reversal_of_id is not None:
            raise HTTPException(status_code=404, detail="Payment to correct was not found.")
        if any(item.reversal_of_id == original.id for item in repair.payments):
            raise HTTPException(status_code=409, detail="This payment has already been corrected.")

    settlement = next((item for item in repair.payments if item.settlement), None)
    entry = models.RepairPayment(**payment.dict(), reversal_of_id=reversal_of_id, settlement=False)
    if settlement is None and payment.kind == "payment" and payment.amount_cents == repair.balance_cents:
        entry.settlement = True
        entry.recognition_labor_cents = cents(repair.labor_subtotal)
        entry.recognition_parts_cents = cents(repair.parts_subtotal)
        entry.recognition_engine_cents = cents(repair.engine_subtotal)
        entry.recognition_tax_cents = cents(repair.total) - sum((
            entry.recognition_labor_cents, entry.recognition_parts_cents, entry.recognition_engine_cents,
        ))
    elif settlement is not None:
        weights = [cents(repair.labor_subtotal), cents(repair.parts_subtotal),
                   cents(repair.engine_subtotal), cents(repair.tax_amount)]
        recognized = sum(
            item.recognition_labor_cents + item.recognition_parts_cents
            + item.recognition_engine_cents + item.recognition_tax_cents
            for item in list(repair.payments) + list(repair.financial_adjustments)
        )
        held = max(0, repair.paid_cents - recognized)
        if payment.kind == "refund":
            adjustment = -max(0, payment.amount_cents - held)
        elif payment.amount_cents == repair.balance_cents:
            adjustment = cents(repair.total) - recognized
        else:
            adjustment = 0
        sign = 1 if adjustment >= 0 else -1
        (entry.recognition_labor_cents, entry.recognition_parts_cents,
         entry.recognition_engine_cents, entry.recognition_tax_cents) = [
            sign * value for value in allocate_payment(abs(adjustment), weights)
        ]
    else:
        entry.recognition_labor_cents = entry.recognition_parts_cents = 0
        entry.recognition_engine_cents = entry.recognition_tax_cents = 0
    repair.payments.append(entry)
    if repair.balance_cents == 0:
        finalize_engine_sales(db, repair)
        reconcile_repair_recognition(repair)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=409, detail="The payment could not be saved because another request changed the ticket.") from error
    db.refresh(repair)
    return repair


@app.post("/api/repairs/{repair_id}/payments", response_model=RepairResponse, tags=["Repairs"])
def create_repair_payment(repair_id: int, payment: RepairPaymentCreate, db: Session = Depends(get_db)):
    return record_payment(db, repair_id, payment)


@app.post("/api/repairs/{repair_id}/payments/{payment_id}/void", response_model=RepairResponse, tags=["Repairs"])
def void_repair_payment(repair_id: int, payment_id: int, correction: RepairPaymentVoid, db: Session = Depends(get_db)):
    original = db.query(models.RepairPayment).filter_by(id=payment_id, repair_id=repair_id).first()
    if not original:
        raise HTTPException(status_code=404, detail="Payment not found.")
    return record_payment(db, repair_id, RepairPaymentCreate(
        kind="refund" if original.kind == "payment" else "payment",
        amount_cents=original.amount_cents, payment_date=correction.payment_date,
        notes=correction.notes, idempotency_key=correction.idempotency_key,
    ), reversal_of_id=payment_id)


@app.get("/api/desktop/database-backup")
def backup_desktop_database(request: Request):
    token = os.environ.get("BOAT_BACKUP_TOKEN")
    if not token or not secrets.compare_digest(request.headers.get("x-backup-token", ""), token):
        raise HTTPException(status_code=403, detail="Database backup is available only through the desktop app.")
    if engine.dialect.name != "sqlite":
        raise HTTPException(status_code=400, detail="Only the local SQLite database can be backed up here.")
    fd, filename = tempfile.mkstemp(prefix="boat-shop-backup-", suffix=".db")
    os.close(fd)
    try:
        connection = engine.raw_connection()
        try:
            with closing(sqlite3.connect(filename)) as destination:
                connection.driver_connection.backup(destination)
        finally:
            connection.close()
    except Exception:
        os.unlink(filename)
        raise
    return FileResponse(filename, media_type="application/octet-stream", background=BackgroundTask(os.unlink, filename))


@app.get("/api/repairs/{repair_id}/invoice", tags=["Repairs"])
def generate_invoice(
    repair_id: int,
    shop_name: str = "Boat Mechanic Shop",
    shop_address: str = "",
    shop_phone: str = "",
    shop_email: str = "",
    invoice_footer_note: str = "",
    db: Session = Depends(get_db),
):
    """Generate PDF invoice for a repair"""
    repair = db.query(models.Repair).filter(
        models.Repair.id == repair_id
    ).first()
    
    if not repair:
        raise HTTPException(status_code=404, detail="Repair not found")
    
    # Prepare data for PDF generation
    repair_data = {
        'shop': {
            'name': shop_name,
            'address': shop_address,
            'phone': shop_phone,
            'email': shop_email,
            'invoice_footer_note': invoice_footer_note,
        },
        'repair': {
            'job_number': repair.job_number,
            'description': repair.description,
            'labor_description': repair.labor_description,
            'status': repair.status.value if hasattr(repair.status, 'value') else repair.status,
            'labor_hours': repair.labor_hours,
            'labor_rate': repair.labor_rate,
            'parts_subtotal': repair.parts_subtotal,
            'labor_subtotal': repair.labor_subtotal,
            'engine_subtotal': repair.engine_subtotal,
            'trade_in_total': repair.trade_in_total,
            'tax_rate': repair.tax_rate,
            'tax_amount': repair.tax_amount,
            'total': repair.total,
            'paid': repair.paid_cents / 100,
            'balance': repair.balance_cents / 100,
        },
        'customer': {
            'name': repair.customer.name,
            'phone': repair.customer.phone,
            'email': repair.customer.email,
            'address': repair.customer.address,
            'city': repair.customer.city,
            'state': repair.customer.state,
            'zip_code': repair.customer.zip_code,
        },
        'boat': {
            'name': repair.boat.name,
            'registration_number': repair.boat.registration_number,
            'make': repair.boat.make,
            'model': repair.boat.model,
            'year': repair.boat.year,
        },
        'engine': {
            'engine_type': repair.engine.engine_type.value if repair.engine else None,
            'serial_number': repair.engine.serial_number if repair.engine else None,
            'make': repair.engine.make if repair.engine else None,
            'model': repair.engine.model if repair.engine else None,
            'horsepower': repair.engine.horsepower if repair.engine else None,
        } if repair.engine else None,
        'parts': [
            {
                'name': part_item.part.name,
                'part_number': part_item.part.part_number,
                'selling_price': part_item.unit_price,
                'quantity': part_item.quantity,
                'is_stockable': part_item.part.is_stockable,
            }
            for part_item in repair.part_items
        ],
        'engine_sales': [
            {
                'condition': sale.engine.condition,
                'year': sale.engine.year,
                'make': sale.engine.make,
                'model': sale.engine.model,
                'horsepower': sale.engine.horsepower,
                'serial_number': sale.engine.serial_number,
                'price': sale.price_cents / 100,
                'trade_in': sale.trade_in_cents / 100,
                'old_serial_number': sale.old_engine.serial_number if sale.old_engine else None,
            }
            for sale in repair.engine_sales
        ],
        'payments': [
            {'date': entry.payment_date.isoformat(), 'kind': 'Correction' if entry.reversal_of_id else entry.kind.title(),
             'amount': entry.amount_cents / 100, 'is_refund': entry.kind == 'refund'}
            for entry in repair.payments
        ],
    }
    
    pdf_buffer = generate_repair_invoice_pdf(repair_data)
    
    return StreamingResponse(
        iter([pdf_buffer.getvalue()]),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=invoice_{repair.job_number}.pdf"}
    )


@app.get("/health", tags=["Health"])
def health_check():
    """Health check endpoint"""
    return {"status": "ok"}


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8000)

