import os
import sqlite3
import tempfile
import unittest
from contextlib import closing
from unittest.mock import patch

import pymupdf
from fastapi import HTTPException, Request
from sqlalchemy import create_engine, text

with patch.dict(os.environ, {"DATABASE_URL": "sqlite://"}):
    import main
from invoice_generator import generate_repair_invoice_pdf


class DesktopSettingsTests(unittest.TestCase):
    def test_engine_sale_field_migration_preserves_existing_data_and_is_idempotent(self):
        test_engine = create_engine("sqlite://")
        try:
            with test_engine.begin() as connection:
                connection.execute(text("CREATE TABLE engines (id INTEGER PRIMARY KEY, model VARCHAR)"))
                connection.execute(text("INSERT INTO engines (id, model) VALUES (1, 'Existing')"))
            main.migrate_engine_sale_fields(test_engine)
            main.migrate_engine_sale_fields(test_engine)
            with test_engine.connect() as connection:
                row = connection.execute(text('SELECT model, "condition", year, selling_price FROM engines')).one()
                self.assertEqual(tuple(row), ("Existing", None, None, None))
        finally:
            test_engine.dispose()

    def test_backup_is_authorized_and_contains_live_sqlite_data(self):
        with tempfile.TemporaryDirectory() as folder:
            engine = create_engine(f"sqlite:///{folder}/shop.db")
            with engine.begin() as connection:
                connection.execute(text("CREATE TABLE sample (value TEXT)"))
                connection.execute(text("INSERT INTO sample VALUES ('saved')"))
            request = Request({"type": "http", "headers": [(b"x-backup-token", b"secret")]})
            denied = Request({"type": "http", "headers": []})
            with patch.object(main, "engine", engine), patch.dict(os.environ, {"BOAT_BACKUP_TOKEN": "secret"}):
                with self.assertRaises(HTTPException) as error:
                    main.backup_desktop_database(denied)
                self.assertEqual(error.exception.status_code, 403)
                response = main.backup_desktop_database(request)
                try:
                    with closing(sqlite3.connect(response.path)) as backup:
                        self.assertEqual(backup.execute("SELECT value FROM sample").fetchone()[0], "saved")
                finally:
                    os.unlink(response.path)
            engine.dispose()

    def test_invoice_footer_is_printed_as_literal_multiline_text(self):
        data = {
            "shop": {"invoice_footer_note": "Warranty & payment\nDue <30> days"},
            "repair": {"job_number": "1", "description": "Repair", "parts_subtotal": 0,
                       "labor_subtotal": 0, "tax_rate": 0, "tax_amount": 0, "total": 0},
            "customer": {"name": "Customer"}, "boat": {"registration_number": "ABC"},
        }
        pdf = generate_repair_invoice_pdf(data)
        with pymupdf.open(stream=pdf.getvalue(), filetype="pdf") as document:
            content = "".join(page.get_text() for page in document)
        self.assertIn("Warranty & payment", content)
        self.assertIn("Due <30> days", content)

    def test_invoice_groups_sublet_services(self):
        data = {
            "shop": {}, "repair": {"job_number": "1", "description": "Repair", "parts_subtotal": 42.4,
                "labor_subtotal": 0, "tax_rate": 0, "tax_amount": 0, "total": 42.4},
            "customer": {"name": "Customer"}, "boat": {"registration_number": "ABC"},
            "parts": [{"name": "Filter", "quantity": 1, "selling_price": 10, "is_stockable": True},
                      {"name": "Injector Cleaning", "quantity": 1, "selling_price": 32.4, "is_stockable": False}],
        }
        pdf = generate_repair_invoice_pdf(data)
        with pymupdf.open(stream=pdf.getvalue(), filetype="pdf") as document:
            content = "".join(page.get_text() for page in document)
        self.assertLess(content.index("Filter"), content.index("Sublet / Outsourced Services"))
        self.assertLess(content.index("Sublet / Outsourced Services"), content.index("Injector Cleaning"))


if __name__ == "__main__":
    unittest.main()
