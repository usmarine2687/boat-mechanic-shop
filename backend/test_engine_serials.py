import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

with patch.dict(os.environ, {"DATABASE_URL": "sqlite://"}):
    import main
import models
from schemas import EngineCreate, EngineOrderCreate, EngineStockCreate, EngineUpdate


class EngineSerialTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        models.Base.metadata.create_all(self.engine)
        self.db = sessionmaker(bind=self.engine)()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_create_and_update_allow_placeholder_duplicates_but_not_real_duplicates(self):
        blank = main.create_engine(EngineCreate(engine_type="OUTBOARD", serial_number=" "), self.db)
        self.assertIsNone(blank.serial_number)
        first = main.create_engine(EngineCreate(engine_type="OUTBOARD", serial_number=" N/A "), self.db)
        second = main.create_engine(EngineCreate(engine_type="OUTBOARD", serial_number="N/A"), self.db)
        main.update_engine(first.id, EngineUpdate(serial_number="Unreadable"), self.db)
        main.update_engine(second.id, EngineUpdate(serial_number=" unreadable "), self.db)
        self.assertEqual((first.serial_number, second.serial_number), ("Unreadable", "unreadable"))
        main.update_engine(first.id, EngineUpdate(serial_number="REAL-123"), self.db)
        with self.assertRaises(HTTPException):
            main.update_engine(second.id, EngineUpdate(serial_number="REAL-123"), self.db)
        self.db.rollback()
        with self.assertRaises(HTTPException):
            main.create_engine(EngineCreate(engine_type="OUTBOARD", serial_number="REAL-123"), self.db)

    def test_stock_and_orders_allow_placeholders_but_reject_real_duplicates(self):
        main.create_engine_stock(EngineStockCreate(
            model="M", serial_numbers=["N/A", "n/a", "Unreadable", "Unreadable", "REAL-1"],
        ), self.db)
        main.create_engine_order(EngineOrderCreate(line_items=[{
            "model": "M", "quantity_ordered": 3, "unit_cost": 0,
            "serial_numbers": ["N/A", "Unreadable", "N/A"],
        }]), self.db)
        with self.assertRaises(HTTPException):
            main.create_engine_stock(EngineStockCreate(model="M", serial_numbers=["real-1"]), self.db)
        with self.assertRaises(HTTPException):
            main.create_engine_order(EngineOrderCreate(line_items=[{
                "model": "M", "quantity_ordered": 2, "unit_cost": 0,
                "serial_numbers": ["REAL-2", "real-2"],
            }]), self.db)

    def test_database_enforces_real_serial_uniqueness(self):
        self.db.add_all([
            models.Engine(engine_type=models.EngineType.OUTBOARD, serial_number="REAL"),
            models.Engine(engine_type=models.EngineType.OUTBOARD, serial_number="REAL"),
        ])
        with self.assertRaises(IntegrityError):
            self.db.commit()


class EngineSerialMigrationTests(unittest.TestCase):
    def test_legacy_unique_index_is_replaced_without_losing_data(self):
        engine = create_engine("sqlite://")
        try:
            with engine.begin() as connection:
                connection.exec_driver_sql("CREATE TABLE engines (id INTEGER PRIMARY KEY, serial_number VARCHAR)")
                connection.exec_driver_sql("CREATE UNIQUE INDEX ix_engines_serial_number ON engines (serial_number)")
                connection.exec_driver_sql("INSERT INTO engines VALUES (1, 'N/A'), (2, 'REAL')")
            main.migrate_engine_serial_index(engine)
            main.migrate_engine_serial_index(engine)
            with engine.begin() as connection:
                connection.exec_driver_sql("INSERT INTO engines VALUES (3, 'N/A'), (4, 'Unreadable'), (5, 'Unreadable')")
                self.assertEqual(connection.exec_driver_sql("SELECT COUNT(*) FROM engines").scalar_one(), 5)
                with self.assertRaises(IntegrityError):
                    connection.exec_driver_sql("INSERT INTO engines VALUES (6, 'REAL')")
        finally:
            engine.dispose()

    def test_startup_migrates_legacy_serial_constraint_and_preserves_links(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "legacy.db"
            engine = create_engine(f"sqlite:///{path.as_posix()}")
            try:
                models.Base.metadata.create_all(engine)
                with engine.begin() as connection:
                    connection.exec_driver_sql("DROP TABLE engines")
                    connection.exec_driver_sql(
                        "CREATE TABLE engines (id INTEGER PRIMARY KEY, serial_number VARCHAR NOT NULL UNIQUE, "
                        "engine_type VARCHAR NOT NULL, status VARCHAR)"
                    )
                    connection.exec_driver_sql(
                        "INSERT INTO engines (id, serial_number, engine_type, status) "
                        "VALUES (1, 'N/A', 'OUTBOARD', 'installed')"
                    )
                    connection.exec_driver_sql(
                        "INSERT INTO engine_movements (engine_id, movement_type) VALUES (1, 'installed')"
                    )
                env = dict(os.environ, DATABASE_URL=f"sqlite:///{path.as_posix()}")
                result = subprocess.run(
                    [sys.executable, "-c", "import main"], cwd=Path(__file__).parent,
                    env=env, capture_output=True, text=True,
                )
                self.assertEqual(result.returncode, 0, result.stderr)
                with engine.begin() as connection:
                    connection.exec_driver_sql(
                        "INSERT INTO engines (serial_number, engine_type) VALUES ('N/A', 'OUTBOARD')"
                    )
                    self.assertEqual(connection.exec_driver_sql(
                        "SELECT engine_id FROM engine_movements"
                    ).scalar_one(), 1)
                    self.assertEqual(connection.exec_driver_sql("PRAGMA foreign_key_check").fetchall(), [])
            finally:
                engine.dispose()
