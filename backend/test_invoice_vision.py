import io
import asyncio
import json
import os
import unittest
from unittest.mock import patch
from urllib.error import HTTPError, URLError

import pymupdf
from PIL import Image

from invoice_vision import (
    InvoiceExtraction, LineAmounts, VisionError, document_images, extract_invoice, line_status,
)


def sample_invoice():
    return {
        "vendor": "Example", "invoice_date": "2026-01-02", "invoice_number": "123",
        "category": None, "subtotal": "0.30", "tax": "0", "total": "0.30",
        "document_type": "parts_receipt",
        "line_items": [{"part_number": "P1", "description": "Part",
                        "qty": "3", "unit_price": "0.1", "line_total": "0.30"}],
    }


def make_pdf(pages=2):
    with pymupdf.open() as document:
        for index in range(pages):
            page = document.new_page(width=72, height=72)
            page.insert_text((5, 20), f"Page {index + 1}")
        return document.tobytes()


class FakeResponse:
    def __init__(self, value):
        self.value = value

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def read(self, size):
        return self.value[:size]


class InvoiceVisionTests(unittest.TestCase):
    def test_exact_decimal_validation_and_missing(self):
        self.assertEqual(line_status(LineAmounts(qty="3", unit_price="0.1", line_total="0.30")), "match")
        self.assertEqual(line_status(LineAmounts(qty="3", unit_price="0.1", line_total="0.31")), "mismatch")
        self.assertEqual(line_status(LineAmounts(qty="0", unit_price="0", line_total="0")), "match")
        self.assertEqual(line_status(LineAmounts(qty=None, unit_price="0", line_total="0")), "missing")
        self.assertEqual(
            line_status(LineAmounts(qty="123456789012345678901234567890", unit_price="3",
                                    line_total="370370367037037036703703703670")),
            "match",
        )

    def test_currency_formatting_is_normalized_without_changing_values(self):
        data = sample_invoice()
        data["total"] = "$1,234.50"
        data["line_items"][0]["unit_price"] = "$-0.10"
        invoice = InvoiceExtraction.model_validate(data)
        self.assertEqual(str(invoice.total), "1234.50")
        self.assertEqual(str(invoice.line_items[0].unit_price), "-0.10")
        data["total"] = "$1,23.45"
        with self.assertRaises(ValueError):
            InvoiceExtraction.model_validate(data)

    def test_all_pdf_pages_render_at_300_dpi(self):
        images = document_images(make_pdf())
        self.assertEqual(len(images), 2)
        for data in images:
            with Image.open(io.BytesIO(data)) as image:
                self.assertEqual(image.format, "PNG")
                self.assertEqual(image.size, (300, 300))
        self.assertNotEqual(images[0], images[1])
        self.assertEqual(len(document_images(b"\n " + make_pdf(1))), 1)

    def test_image_pdf_and_supported_images(self):
        image_buffer = io.BytesIO()
        Image.new("RGB", (20, 10), "white").save(image_buffer, format="PNG")
        with pymupdf.open() as document:
            page = document.new_page(width=72, height=72)
            page.insert_image(page.rect, stream=image_buffer.getvalue())
            output = document_images(document.tobytes())
        self.assertEqual(Image.open(io.BytesIO(output[0])).size, (300, 300))
        for image_format in ("JPEG", "PNG", "WEBP", "BMP"):
            buffer = io.BytesIO()
            Image.new("RGB", (20, 10), "white").save(buffer, format=image_format)
            self.assertEqual(Image.open(io.BytesIO(document_images(buffer.getvalue())[0])).format, "PNG")

    def test_bad_empty_or_excessive_documents_fail(self):
        for data in (b"", b"not an image", make_pdf(11), b"x" * (25 * 1024 * 1024 + 1)):
            with self.subTest(length=len(data)):
                with self.assertRaises(VisionError):
                    document_images(data)

    @patch("invoice_vision.urllib.request.build_opener")
    def test_ollama_receives_ordered_images_and_schema(self, build_opener):
        response = {"done_reason": "stop", "message": {"content": json.dumps(sample_invoice())}}
        opener = build_opener.return_value
        opener.open.return_value = FakeResponse(json.dumps(response).encode())
        result = extract_invoice(make_pdf())
        request = opener.open.call_args.args[0]
        payload = json.loads(request.data)
        self.assertEqual(payload["model"], "qwen2.5vl:7b")
        self.assertEqual(payload["format"], "json")
        self.assertEqual(payload["options"]["num_predict"], 4096)
        self.assertEqual(payload["options"]["temperature"], 0)
        self.assertEqual(len(payload["messages"][0]["images"]), 2)
        self.assertEqual(payload["options"]["num_ctx"], 16384)
        self.assertEqual(result["line_items"][0]["validation"], "match")
        self.assertEqual(result["line_items"][0]["unit_price"], "0.1")
        prompt = payload["messages"][0]["content"]
        self.assertIn("Never copy handling to shipping", prompt)
        self.assertIn("combined SHIPPING/HANDLING charge belongs only in shipping", prompt)

    @patch("invoice_vision.urllib.request.build_opener")
    def test_sublet_description_and_part_number_are_normalized(self, build_opener):
        data = sample_invoice()
        data.update(vendor="Rosch Fuel Injector Cleaning Service", document_type="outsourced_service")
        data["line_items"][0].update(description="Injector", part_number="Injector")
        response = {"done_reason": "stop", "message": {"content": json.dumps(data)}}
        build_opener.return_value.open.return_value = FakeResponse(json.dumps(response).encode())
        line = extract_invoice(make_pdf(1))["line_items"][0]
        self.assertIsNone(line["part_number"])
        self.assertEqual(line["description"], "Fuel Injector Cleaning Service")

    @patch("invoice_vision.urllib.request.build_opener")
    def test_grouped_uniform_response_preserves_employee_ids_and_shop_fees(self, build_opener):
        data = sample_invoice()
        data.update(
            document_type="shop_expense", vendor="CINTAS", total="60.32", line_items=[],
            employees=[
                {"emp_id": "0001", "employee_name": "Employee One", "subtotal": "12.50"},
                {"emp_id": "0002", "employee_name": "Employee Two", "subtotal": "14.14"},
                {"emp_id": "0003", "employee_name": "Employee Three", "subtotal": "11.37"},
            ],
            shop_expenses=[
                {"description": name, "amount": amount}
                for name, amount in [("Emblem advantage", "1.32"), ("Uniform advantage", "4.38"),
                                     ("Prep advantage", "3.65"), ("Service charge", "7.60"),
                                     ("Sales tax", "5.36")]
            ],
        )
        response = {"done_reason": "stop", "message": {"content": json.dumps(data)}}
        build_opener.return_value.open.return_value = FakeResponse(json.dumps(response).encode())
        result = extract_invoice(make_pdf())
        self.assertEqual(result["employees"][0]["emp_id"], "0001")
        self.assertEqual(result["employees"][0]["subtotal"], "12.50")
        self.assertEqual(len(result["shop_expenses"]), 5)
        self.assertEqual(result["total"], "60.32")
        prompt = json.loads(build_opener.return_value.open.call_args.args[0].data)["messages"][0]["content"]
        self.assertIn("SPECIAL PROGRAMS BREAKDOWN", prompt)

    @patch("invoice_vision.urllib.request.build_opener")
    def test_incomplete_uniform_output_retries_with_grouped_prompt(self, build_opener):
        first = sample_invoice()
        first.update(vendor="CINTAS", document_type="shop_expense")
        first["line_items"][0]["subtotal"] = "12.50"
        grouped = {
            "vendor": "CINTAS", "invoice_date": "2026-01-02", "invoice_number": "123",
            "total": "13.82",
            "employees": [{"emp_id": "0001", "employee_name": "Employee One", "subtotal": "12.50"}],
            "shop_expenses": [{"description": "Fee", "amount": "1.32"}],
        }
        responses = [
            FakeResponse(json.dumps({"message": {"content": json.dumps(value)}}).encode())
            for value in (first, grouped)
        ]
        opener = build_opener.return_value
        opener.open.side_effect = responses
        result = extract_invoice(make_pdf(1))
        self.assertEqual(opener.open.call_count, 2)
        self.assertEqual(result["employees"][0]["emp_id"], "0001")
        self.assertEqual(result["shop_expenses"][0]["amount"], "1.32")
        self.assertEqual(result["line_items"], [])
        retry = json.loads(opener.open.call_args_list[1].args[0].data)
        self.assertEqual(retry["format"], "json")
        self.assertEqual(retry["options"]["num_predict"], 4096)

    @patch("invoice_vision.OLLAMA_URL", "http://127.0.0.1:12345")
    @patch("invoice_vision.urllib.request.build_opener")
    def test_uses_desktop_managed_server(self, build_opener):
        response = {"done_reason": "stop", "message": {"content": json.dumps(sample_invoice())}}
        opener = build_opener.return_value
        opener.open.return_value = FakeResponse(json.dumps(response).encode())
        extract_invoice(make_pdf(1))
        self.assertEqual(opener.open.call_args.args[0].full_url, "http://127.0.0.1:12345/api/chat")

    @patch("invoice_vision.urllib.request.build_opener")
    def test_engine_order_maps_item_code_and_falls_back_to_printed_horsepower(self, build_opener):
        data = sample_invoice()
        data["document_type"] = "engine_order"
        data["line_items"] = [
            {"part_number": "MFS90AWETL", "model": "Tohatsu 90hp 4-Stroke WHITE",
             "description": "Tohatsu 90hp 4-Stroke WHITE", "horsepower": None,
             "qty": "1", "unit_price": "9267", "line_total": "9267"},
            {"part_number": "MFS9.9EEFS", "model": "Tohatsu 9.9 HORSEPOWER",
             "description": "Tohatsu EFI 4-Stroke", "horsepower": " ",
             "qty": "1", "unit_price": "2391", "line_total": "2391"},
            {"part_number": "MFS30DETL", "model": "MFS30DETL",
             "description": "Tohatsu 4-Stroke (EFI)", "horsepower": None,
             "qty": "1", "unit_price": "4318", "line_total": "4318"},
            {"part_number": None, "model": "Tohatsu 60HP 4-Stroke",
             "description": "Tohatsu 60HP 4-Stroke", "horsepower": "70",
             "qty": "1", "unit_price": "5916", "line_total": "5916"},
            {"part_number": "MFS140AETL", "model": "MFS140AETL",
             "description": "Tohatsu 140hp 4-Stroke", "horsepower": "140 HP",
             "qty": "1", "unit_price": "9967", "line_total": "9967"},
        ]
        response = {"done_reason": "stop", "message": {"content": json.dumps(data)}}
        build_opener.return_value.open.return_value = FakeResponse(json.dumps(response).encode())
        lines = extract_invoice(make_pdf(1))["line_items"]
        self.assertEqual((lines[0]["part_number"], lines[0]["model"], lines[0]["horsepower"]),
                         ("MFS90AWETL", "MFS90AWETL", "90"))
        self.assertEqual((lines[1]["model"], lines[1]["horsepower"]), ("MFS9.9EEFS", "9.9"))
        self.assertEqual((lines[2]["model"], lines[2]["horsepower"]), ("MFS30DETL", "30"))
        self.assertEqual((lines[3]["model"], lines[3]["horsepower"]), (None, "70"))
        self.assertEqual(lines[4]["horsepower"], "140")

    @patch("invoice_vision.urllib.request.build_opener")
    def test_engine_horsepower_code_fallback_and_precedence(self, build_opener):
        data = sample_invoice()
        data["document_type"] = "engine_order"
        base = {"qty": "1", "unit_price": "1", "line_total": "1"}
        cases = [
            ("MFS9.9EEFS", "Tohatsu EFI 4-Stroke", None, "9.9"),
            ("MFS2.5A", "Outboard", "", "2.5"),
            ("MFS90AWETL", "Tohatsu 60 hp", None, "60"),
            ("MFS90AWETL", "Outboard", "115", "115"),
            ("NO-RATING", "Outboard", None, None),
        ]
        data["line_items"] = [
            {**base, "part_number": code, "model": "Outboard", "description": description,
             "horsepower": horsepower}
            for code, description, horsepower, _ in cases
        ]
        data["line_items"].append({
            **base, "part_number": None, "model": "MFS9.9EEFS",
            "description": "Outboard", "horsepower": None,
        })
        response = {"done_reason": "stop", "message": {"content": json.dumps(data)}}
        build_opener.return_value.open.return_value = FakeResponse(json.dumps(response).encode())
        lines = extract_invoice(make_pdf(1))["line_items"]
        self.assertEqual([line["horsepower"] for line in lines],
                         [case[3] for case in cases] + ["9.9"])
        payload = json.loads(build_opener.return_value.open.call_args.args[0].data)
        self.assertIn("MFS9.9EEFS", payload["messages"][0]["content"])

    @patch("invoice_vision.urllib.request.build_opener")
    def test_non_engine_lines_are_not_remapped(self, build_opener):
        data = sample_invoice()
        data["line_items"][0].update(
            model="Original model", description="Part for 90hp engine", horsepower=None,
        )
        response = {"done_reason": "stop", "message": {"content": json.dumps(data)}}
        build_opener.return_value.open.return_value = FakeResponse(json.dumps(response).encode())
        line = extract_invoice(make_pdf(1))["line_items"][0]
        self.assertEqual((line["model"], line["horsepower"]), ("Original model", None))

    @patch("invoice_vision.urllib.request.build_opener")
    def test_model_errors_are_explicit(self, build_opener):
        opener = build_opener.return_value
        opener.open.side_effect = URLError("unavailable")
        with self.assertRaisesRegex(VisionError, "Cannot reach local Ollama"):
            extract_invoice(make_pdf(1))
        opener.open.side_effect = HTTPError(
            "http://127.0.0.1:11434/api/chat", 400, "Bad Request", {},
            io.BytesIO(b'{"error":"request exceeds the available context size"}'),
        )
        with self.assertRaisesRegex(VisionError, "splitting"):
            extract_invoice(make_pdf(1))
        opener.open.side_effect = None
        for response in (
            {"done_reason": "length", "message": {"content": "{}"}},
            {"message": {"content": "not json"}},
            {"message": {"content": "{}"}},
        ):
            opener.open.return_value = FakeResponse(json.dumps(response).encode())
            with self.subTest(response=response), self.assertRaises(VisionError):
                extract_invoice(make_pdf(1))

    def test_api_upload_and_validation(self):
        with patch.dict(os.environ, {"DATABASE_URL": "sqlite://"}):
            import main

        async def request(path, body, content_type):
            messages = [{"type": "http.request", "body": body, "more_body": False}]
            sent = []

            async def receive():
                return messages.pop(0) if messages else {"type": "http.disconnect"}

            async def send(message):
                sent.append(message)

            await main.app({
                "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
                "scheme": "http", "method": "POST", "path": path, "raw_path": path.encode(),
                "root_path": "", "headers": [(b"content-type", content_type)],
                "query_string": b"", "server": ("localhost", 8000), "client": ("localhost", 1),
            }, receive, send)
            return sent

        payload = make_pdf(1)
        with patch.object(main, "extract_invoice", return_value={"vendor": "Example"}) as extract:
            response = asyncio.run(request("/api/invoice-vision/extract", payload, b"application/octet-stream"))
        self.assertEqual(response[0]["status"], 200)
        self.assertEqual(json.loads(response[1]["body"]), {"vendor": "Example"})
        extract.assert_called_once_with(payload)
        response = asyncio.run(request(
            "/api/invoice-vision/validate",
            b'[{"qty":"2","unit_price":"0.10","line_total":"0.21"}]',
            b"application/json",
        ))
        self.assertEqual(response[0]["status"], 200)
        self.assertEqual(json.loads(response[1]["body"]), ["mismatch"])
        with patch.object(main, "extract_invoice", side_effect=VisionError("Ollama unavailable", 503)):
            response = asyncio.run(request("/api/invoice-vision/extract", payload, b"application/octet-stream"))
        self.assertEqual(response[0]["status"], 503)
        self.assertEqual(json.loads(response[1]["body"])["detail"], "Ollama unavailable")
        response = asyncio.run(request(
            "/api/invoice-vision/extract", b"x" * (25 * 1024 * 1024 + 1), b"application/octet-stream",
        ))
        self.assertEqual(response[0]["status"], 413)
        main.engine.dispose()


if __name__ == "__main__":
    unittest.main()
