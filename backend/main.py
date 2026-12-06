"""
FastAPI application for Boat Mechanic Shop management system.
"""
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import MetaData, func, text
from sqlalchemy.schema import CreateIndex, CreateTable
from sqlalchemy.orm import Session
from datetime import datetime
import io
import uvicorn

from database import get_db, engine
from models import Base
from schemas import (
    CustomerCreate, CustomerResponse, CustomerUpdate,
    BoatCreate, BoatResponse, BoatUpdate,
    EngineCreate, EngineResponse, EngineUpdate, EngineMovementCreate, EngineMovementResponse,
    PartCreate, PartResponse, PartUpdate,
    MechanicCreate, MechanicResponse, MechanicUpdate,
    RepairCreate, RepairResponse, RepairUpdate, RepairInvoiceResponse
)
from invoice_generator import generate_repair_invoice_pdf
import models

# Create tables
Base.metadata.create_all(bind=engine)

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

        customer_columns = {row[1] for row in connection.execute(text("PRAGMA table_info('customers')")).fetchall()}
        if 'tax_id_number' not in customer_columns:
            connection.execute(text("ALTER TABLE customers ADD COLUMN tax_id_number VARCHAR"))

        engine_columns = {row[1] for row in connection.execute(text("PRAGMA table_info('engines')")).fetchall()}
        if 'horsepower' not in engine_columns:
            connection.execute(text("ALTER TABLE engines ADD COLUMN horsepower VARCHAR"))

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

app = FastAPI(title="Boat Mechanic Shop API", version="1.0.0")
MAX_ENGINES_PER_BOAT = 8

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
    db_engine = db.query(models.Engine).filter(models.Engine.id == engine_id).first()
    if not db_engine:
        raise HTTPException(status_code=404, detail="Engine not found")
    
    update_data = engine.dict(exclude_unset=True)
    target_boat_id = update_data.get("current_boat_id", db_engine.current_boat_id)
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


@app.put("/api/parts/{part_id}", response_model=PartResponse, tags=["Parts"])
def update_part(part_id: int, part: PartUpdate, db: Session = Depends(get_db)):
    """Update a part"""
    db_part = db.query(models.Part).filter(models.Part.id == part_id).first()
    if not db_part:
        raise HTTPException(status_code=404, detail="Part not found")
    
    update_data = part.dict(exclude_unset=True)
    for key, value in update_data.items():
        setattr(db_part, key, value)
    
    db.add(db_part)
    db.commit()
    db.refresh(db_part)
    return db_part


# ============================================================================
# MECHANICS
# ============================================================================

@app.post("/api/mechanics", response_model=MechanicResponse, tags=["Mechanics"])
def create_mechanic(mechanic: MechanicCreate, db: Session = Depends(get_db)):
    name = mechanic.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Mechanic name is required")
    if db.query(models.Mechanic).filter(func.lower(models.Mechanic.name) == name.lower()).first():
        raise HTTPException(status_code=409, detail="A mechanic with this name already exists")

    db_mechanic = models.Mechanic(name=name, pay_rate=mechanic.pay_rate)
    db.add(db_mechanic)
    db.query(models.Repair).filter(
        func.lower(models.Repair.mechanic_name) == name.lower(),
        models.Repair.mechanic_pay_rate.is_(None),
    ).update(
        {models.Repair.mechanic_pay_rate: mechanic.pay_rate},
        synchronize_session=False,
    )
    db.commit()
    db.refresh(db_mechanic)
    return db_mechanic


@app.get("/api/mechanics", response_model=list[MechanicResponse], tags=["Mechanics"])
def list_mechanics(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return db.query(models.Mechanic).order_by(models.Mechanic.name).offset(skip).limit(limit).all()


@app.put("/api/mechanics/{mechanic_id}", response_model=MechanicResponse, tags=["Mechanics"])
def update_mechanic(mechanic_id: int, mechanic: MechanicUpdate, db: Session = Depends(get_db)):
    db_mechanic = db.query(models.Mechanic).filter(models.Mechanic.id == mechanic_id).first()
    if not db_mechanic:
        raise HTTPException(status_code=404, detail="Mechanic not found")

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
    return db.query(models.Mechanic).filter(
        func.lower(models.Mechanic.name) == normalized_name
    ).first()


def calculate_repair_totals(db: Session, repair: models.Repair):
    """Calculate and update repair totals"""
    parts_subtotal = sum(part.selling_price for part in repair.parts) if repair.parts else 0
    labor_subtotal = (repair.labor_hours or 0) * (repair.labor_rate or 0)
    
    subtotal = parts_subtotal + labor_subtotal
    tax_amount = subtotal * (repair.tax_rate / 100)
    total = subtotal + tax_amount
    
    repair.parts_subtotal = parts_subtotal
    repair.labor_subtotal = labor_subtotal
    repair.tax_amount = tax_amount
    repair.total = total
    
    return repair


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
    
    repair_data = repair.dict(exclude={"parts"})
    repair_data["job_number"] = job_number
    mechanic = find_mechanic_by_name(db, repair_data.get("mechanic_name"))
    repair_data["mechanic_name"] = repair_data.get("mechanic_name") or None
    repair_data["mechanic_pay_rate"] = mechanic.pay_rate if mechanic else None
    if normalize_repair_status(repair.status) in PAYMENT_READY_STATUSES:
        repair_data["payment_ready_at"] = datetime.utcnow()
    db_repair = models.Repair(**repair_data)
    
    # Add parts
    for part_item in repair.parts:
        part = db.query(models.Part).filter(
            models.Part.id == part_item.part_id
        ).first()
        if part:
            db_repair.parts.append(part)
    
    db_repair = calculate_repair_totals(db, db_repair)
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
    db_repair = db.query(models.Repair).filter(
        models.Repair.id == repair_id
    ).first()
    if not db_repair:
        raise HTTPException(status_code=404, detail="Repair not found")
    
    update_data = repair.dict(exclude_unset=True)
    parts_data = update_data.pop("parts", None)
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
    if next_status in PAYMENT_READY_STATUSES:
        if previous_status not in PAYMENT_READY_STATUSES or db_repair.payment_ready_at is None:
            db_repair.payment_ready_at = datetime.utcnow()
    else:
        db_repair.payment_ready_at = None

    if parts_data is not None:
        db_repair.parts = []
        for part_item in parts_data:
            part_id = part_item.get("part_id") if isinstance(part_item, dict) else getattr(part_item, "part_id", None)
            if part_id is None:
                continue
            part = db.query(models.Part).filter(models.Part.id == part_id).first()
            if part:
                db_repair.parts.append(part)
    
    db_repair = calculate_repair_totals(db, db_repair)
    db.add(db_repair)
    db.commit()
    db.refresh(db_repair)
    return db_repair


@app.get("/api/repairs/{repair_id}/invoice", tags=["Repairs"])
def generate_invoice(
    repair_id: int,
    shop_name: str = "Boat Mechanic Shop",
    shop_address: str = "",
    shop_phone: str = "",
    shop_email: str = "",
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
        },
        'repair': {
            'job_number': repair.job_number,
            'description': repair.description,
            'status': repair.status.value if hasattr(repair.status, 'value') else repair.status,
            'labor_hours': repair.labor_hours,
            'labor_rate': repair.labor_rate,
            'parts_subtotal': repair.parts_subtotal,
            'labor_subtotal': repair.labor_subtotal,
            'tax_rate': repair.tax_rate,
            'tax_amount': repair.tax_amount,
            'total': repair.total,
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
                'name': part.name,
                'part_number': part.part_number,
                'selling_price': part.selling_price,
            }
            for part in repair.parts
        ]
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

