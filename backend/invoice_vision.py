"""Local vision extraction for supplier invoices."""

import base64
import io
import json
import logging
import os
import re
import urllib.error
import urllib.request
from urllib.parse import urlsplit
from decimal import Decimal, localcontext
from datetime import date
from typing import Literal, Optional

import pymupdf
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, ConfigDict, ValidationError, field_validator, model_validator

logger = logging.getLogger(__name__)
MAX_BYTES = 25 * 1024 * 1024
MAX_PAGES = 10
MAX_PIXELS = 40_000_000
MODEL = "qwen2.5vl:7b"
HORSEPOWER_PATTERN = re.compile(r"(?<![\d.])(\d+(?:\.\d+)?)\s*(?:horsepower|hp)\b", re.IGNORECASE)
MODEL_HORSEPOWER_PATTERN = re.compile(r"^[A-Za-z]+(\d+(?:\.\d+)?)")
OLLAMA_URL = os.environ.get("BOAT_OLLAMA_URL", "http://127.0.0.1:11434")
_ollama_url = urlsplit(OLLAMA_URL)
if (
    _ollama_url.scheme != "http" or _ollama_url.hostname != "127.0.0.1"
    or _ollama_url.port is None or _ollama_url.username is not None
    or _ollama_url.password is not None or _ollama_url.path not in ("", "/")
    or _ollama_url.query or _ollama_url.fragment
):
    raise ValueError("BOAT_OLLAMA_URL must be an HTTP address on 127.0.0.1 with an explicit port")
OLLAMA_URL = OLLAMA_URL.rstrip("/")


def validate_decimal(value):
    if value is not None and (
        not value.is_finite()
        or len(value.as_tuple().digits) > 100
        or abs(value.as_tuple().exponent) > 100
    ):
        raise ValueError("Amount must be finite and within the supported precision")
    return value


def normalize_amount(value):
    if isinstance(value, str):
        match = re.fullmatch(r"\s*(-?)\s*\$?\s*(-?)\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*", value)
        if match and not (match.group(1) and match.group(2)):
            sign = match.group(1) or match.group(2)
            return sign + match.group(3).replace(",", "") + (match.group(4) or "")
    return value


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="ignore", coerce_numbers_to_str=True)

    @model_validator(mode="before")
    @classmethod
    def fill_missing_values(cls, data):
        if not isinstance(data, dict):
            return data
        data = dict(data)
        for name, field in cls.model_fields.items():
            value = data.get(name)
            if value is None:
                if isinstance(field.default, list) or name in ("line_items", "employees", "shop_expenses"):
                    data[name] = []
                elif field.is_required() and type(None) in getattr(field.annotation, "__args__", ()):
                    data[name] = None
                elif name in data and not field.is_required():
                    data.pop(name)
        if "document_type" in cls.model_fields and data.get("document_type") not in (
            "parts_receipt", "outsourced_service", "engine_order", "shop_expense",
        ):
            data["document_type"] = "unknown"
        return data


class InvoiceLine(StrictModel):
    part_number: Optional[str]
    description: Optional[str]
    qty: Optional[Decimal]
    unit_price: Optional[Decimal]
    line_total: Optional[Decimal]
    model: Optional[str] = None
    horsepower: Optional[str] = None
    serial_numbers: list[str] = []
    employee_name: Optional[str] = None
    employee_number: Optional[str] = None
    category: Optional[str] = None
    selling_price: Optional[Decimal] = None

    @field_validator("qty", "unit_price", "line_total", "selling_price", mode="before")
    @classmethod
    def normalize_values(cls, value):
        return normalize_amount(value)

    @field_validator("qty", "unit_price", "line_total", "selling_price")
    @classmethod
    def finite_values(cls, value):
        return validate_decimal(value)


class UniformEmployee(StrictModel):
    emp_id: Optional[str]
    employee_name: Optional[str]
    subtotal: Optional[Decimal]

    @field_validator("subtotal", mode="before")
    @classmethod
    def normalize_subtotal(cls, value):
        return normalize_amount(value)

    @field_validator("subtotal")
    @classmethod
    def finite_subtotal(cls, value):
        return validate_decimal(value)


class UniformShopExpense(StrictModel):
    description: Optional[str]
    amount: Optional[Decimal]

    @field_validator("amount", mode="before")
    @classmethod
    def normalize_amount(cls, value):
        return normalize_amount(value)

    @field_validator("amount")
    @classmethod
    def finite_amount(cls, value):
        return validate_decimal(value)


class UniformInvoice(StrictModel):
    vendor: Optional[str]
    invoice_date: Optional[date]
    invoice_number: Optional[str]
    total: Optional[Decimal]
    employees: list[UniformEmployee]
    shop_expenses: list[UniformShopExpense]

    @field_validator("total", mode="before")
    @classmethod
    def normalize_total(cls, value):
        return normalize_amount(value)

    @field_validator("total")
    @classmethod
    def finite_total(cls, value):
        return validate_decimal(value)


class InvoiceExtraction(StrictModel):
    vendor: Optional[str]
    invoice_date: Optional[date]
    invoice_number: Optional[str]
    category: Optional[str]
    subtotal: Optional[Decimal]
    tax: Optional[Decimal]
    total: Optional[Decimal]
    line_items: list[InvoiceLine]
    document_type: Literal["parts_receipt", "outsourced_service", "engine_order", "shop_expense", "unknown"]
    shipping: Optional[Decimal] = None
    handling: Optional[Decimal] = None
    lcd: Optional[Decimal] = None
    shipping_label: Optional[str] = None
    handling_label: Optional[str] = None
    lcd_label: Optional[str] = None
    tax_label: Optional[str] = None
    engine_make: Optional[str] = None
    work_order: Optional[str] = None
    purchase_order: Optional[str] = None
    terms: Optional[str] = None
    prepaid: bool = False
    employees: list[UniformEmployee] = []
    shop_expenses: list[UniformShopExpense] = []

    @field_validator("subtotal", "tax", "total", "shipping", "handling", "lcd", mode="before")
    @classmethod
    def normalize_values(cls, value):
        return normalize_amount(value)

    @field_validator("subtotal", "tax", "total", "shipping", "handling", "lcd")
    @classmethod
    def finite_values(cls, value):
        return validate_decimal(value)


class LineAmounts(StrictModel):
    qty: Optional[Decimal]
    unit_price: Optional[Decimal]
    line_total: Optional[Decimal]

    @field_validator("qty", "unit_price", "line_total")
    @classmethod
    def finite_values(cls, value):
        return validate_decimal(value)


def line_status(line: LineAmounts) -> str:
    if line.qty is None or line.unit_price is None or line.line_total is None:
        return "missing"
    with localcontext() as context:
        context.prec = max(28, len(line.qty.as_tuple().digits) + len(line.unit_price.as_tuple().digits))
        return "match" if line.qty * line.unit_price == line.line_total else "mismatch"


class VisionError(Exception):
    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.status = status


def document_images(data: bytes) -> list[bytes]:
    if not data:
        raise VisionError("The selected document is empty.")
    if len(data) > MAX_BYTES:
        raise VisionError("Choose a document no larger than 25 MB.")
    if b"%PDF-" in data[:1024]:
        try:
            with pymupdf.open(stream=data, filetype="pdf") as document:
                if document.needs_pass:
                    raise VisionError("Password-protected PDFs are not supported.")
                if not document.page_count or document.page_count > MAX_PAGES:
                    raise VisionError("Choose a PDF with between 1 and 10 pages.")
                images = []
                for page in document:
                    rect = page.rect
                    if rect.width * rect.height * (300 / 72) ** 2 > MAX_PIXELS:
                        raise VisionError("A PDF page is too large to render safely at 300 DPI.")
                    images.append(page.get_pixmap(dpi=300, alpha=False).tobytes("png"))
                return images
        except (pymupdf.FileDataError, pymupdf.EmptyFileError, RuntimeError, ValueError) as exc:
            raise VisionError("Unable to read the PDF; it may be damaged.") from exc
    try:
        with Image.open(io.BytesIO(data)) as image:
            if image.format not in {"JPEG", "PNG", "WEBP", "BMP"}:
                raise VisionError("Choose a PDF, JPEG, PNG, WebP, or BMP document.")
            if image.width * image.height > MAX_PIXELS:
                raise VisionError("The image is too large to process safely.")
            image.load()
            output = io.BytesIO()
            image.convert("RGB").save(output, format="PNG")
            return [output.getvalue()]
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise VisionError("Unable to read the image; it may be damaged or unsupported.") from exc


def extract_invoice(data: bytes) -> dict:
    images = document_images(data)
    schema = InvoiceExtraction.model_json_schema()
    prompt = (
        "Extract this supplier invoice from all images in page order. Return only the "
        "requested structured data. Copy amounts exactly as printed, without calculating "
        "or inventing them. For numeric fields omit currency symbols and thousands separators. "
        "Use null for unreadable or absent values and empty "
        "arrays for lists with no visible entries. Dates must be "
        "YYYY-MM-DD when unambiguous. Identify the document type as parts_receipt, "
        "outsourced_service, engine_order, shop_expense, or unknown. For parts and engine "
        "orders, include all invoice lines. For engine orders, copy each engine's exact item or part code into both "
        "part_number and model; do not put the description in model. Extract horsepower "
        "as a numeric string without units from the description. If the description does not "
        "state horsepower, read the numeric rating embedded in the outboard model code "
        "(for example MFS9.9EEFS is 9.9 horsepower and MFS90AWETL is 90 horsepower). "
        "Use null if uncertain. "
        "For outsourced services such as injector cleaning, welding, machine shop, or prop repair, "
        "set document_type to outsourced_service, leave part_number null, and use a descriptive "
        "service name from the invoice context rather than a generic word like Injector. "
        "For example, Rosch Fuel Injector Cleaning Service and Injector means Fuel Injector Cleaning Service. "
        "For engine vendor invoices containing only fuel surcharge or freight, such as NOTEFUEL, "
        "set document_type to shop_expense and category to Fuel or Shipping Paid. "
        "Copy any referenced motor order number into purchase_order. Do not treat surcharge codes as parts. "
        "For parts, unit_price is the dealer cost, not the list price; copy the printed List or Retail "
        "unit price into selling_price, or null if not printed. Set prepaid true only when an applied "
        "deposit or previous payment is shown. Copy the gross invoice total before payments into total "
        "when printed; do not copy a zero balance due as the invoice total. For Marysville invoices, "
        "ignore Delivery Instructions notes and copy shipping from FREIGHT CHARGE in the final totals block. "
        "For parts receipts, exclude shipping, freight, and handling charges from line_items. "
        "Map separately printed shipping, handling, LCD (loss of cash discount), and sales tax "
        "only to shipping, handling, lcd, and tax respectively. Never copy handling to shipping "
        "or LCD to tax. A combined SHIPPING/HANDLING charge belongs only in shipping, not handling. "
        "For each nonzero fee copy its exact printed label into shipping_label, handling_label, "
        "lcd_label, or tax_label respectively. Use null for the label if it is not printed. "
        "Use null for each fee not explicitly printed; do not infer fees from other amounts. "
        "For North East Marine deal sheets copy Deal Number into invoice_number and VIN/HIN into "
        "the engine line's serial_numbers. Omit zero-dollar non-engine notes and accessories such "
        "as NOTENP and 3KY90-9010. Preserve engine serial numbers. For Cintas or other uniform/service invoices, "
        "set document_type to shop_expense and category to Uniform Cleaning. For each "
        "employee with a printed subtotal, put one entry in employees with emp_id as "
        "a string preserving leading zeroes, employee_name, and subtotal. Do not list "
        "their individual clothing items. Put each non-employee fee and sales tax in "
        "shop_expenses with its description and amount. Put the printed TOTAL USD in total. "
        "For these grouped uniform invoices put employees only in the top-level employees "
        "array, fees only in the top-level shop_expenses array, and leave line_items empty. "
        "For example: {\"employees\":[{\"emp_id\":\"0001\",\"employee_name\":\"EXAMPLE NAME\","
        "\"subtotal\":12.50}],\"shop_expenses\":[{\"description\":\"SERVICE CHARGE\","
        "\"amount\":7.60}],\"line_items\":[]}. The example is illustrative, not invoice data. "
        "Ignore breakdown or "
        "summary pages that repeat charges already listed, such as SPECIAL PROGRAMS BREAKDOWN. "
        "For other shop expenses include separately printed fees and tax as expense "
        "lines when present, without duplicating subtotals. "
        "Do not treat balance due as invoice total. "
        "Schema: " + json.dumps(schema)
    )
    encoded_images = [base64.b64encode(image).decode("ascii") for image in images]

    def ask_ollama(instructions):
        payload = json.dumps({
            "model": MODEL,
            "stream": False,
            "format": "json",
            "options": {"temperature": 0, "num_predict": 4096, "num_ctx": 8192 + 4096 * len(images)},
            "messages": [{"role": "user", "content": instructions, "images": encoded_images}],
        }).encode("utf-8")
        request = urllib.request.Request(
            f"{OLLAMA_URL}/api/chat", data=payload,
            headers={"Content-Type": "application/json"}, method="POST",
        )
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(request, timeout=600) as response:
            response_data = response.read(10 * 1024 * 1024 + 1)
        if len(response_data) > 10 * 1024 * 1024:
            raise VisionError("Ollama returned an excessively large response.", 502)
        result = json.loads(response_data)
        if not isinstance(result, dict):
            raise VisionError("Ollama returned invalid invoice data. Retry the scan.", 502)
        if result.get("done_reason") == "length":
            raise VisionError("Ollama truncated its response. Try a shorter invoice.", 502)
        content = result["message"]["content"]
        raw_responses.append(content)
        content = re.sub(r"^\s*```(?:json)?\s*|\s*```\s*$", "", content, flags=re.IGNORECASE)
        return json.loads(content, parse_float=Decimal)

    raw_responses = []
    try:
        extracted = ask_ollama(prompt)
        if isinstance(extracted, dict):
            vendor = extracted.get("vendor")
            category = extracted.get("category")
            uniform = (
                isinstance(vendor, str) and "cintas" in vendor.lower()
                or isinstance(category, str) and "uniform" in category.lower()
            )
            if uniform and (not extracted.get("employees") or extracted.get("line_items")):
                uniform_prompt = (
                    'Read this invoice. Return only JSON in this exact layout: '
                    '{"vendor":string,"invoice_date":"YYYY-MM-DD","invoice_number":string,'
                    '"total":number,"employees":[{"emp_id":string,"employee_name":string,'
                    '"subtotal":number}],"shop_expenses":[{"description":string,"amount":number}]}. '
                    'For each employee, record the printed employee number, name, and subtotal once, '
                    'not the individual garment charges. Preserve leading zeros in employee numbers. '
                    'Record all non-employee fees and sales tax once each in shop_expenses. '
                    'Do not add charges repeated on breakdown or summary pages. '
                    'Use null for unreadable or absent values and empty arrays when no entries exist.'
                )
                grouped = UniformInvoice.model_validate(ask_ollama(uniform_prompt))
                extracted = {
                    **grouped.model_dump(), "category": "Uniform Cleaning",
                    "subtotal": None, "tax": None, "document_type": "shop_expense", "line_items": [],
                }
        if not extracted:
            raise TypeError("Ollama returned an empty invoice")
        invoice = InvoiceExtraction.model_validate(extracted)
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            message = ("Select Start / Repair Ollama Scanner in Settings > AI & Scanner."
                       if "BOAT_OLLAMA_URL" in os.environ
                       else "Run: ollama pull qwen2.5vl:7b")
            raise VisionError(f"Ollama model qwen2.5vl:7b is unavailable. {message}", 503) from exc
        try:
            error_response = json.loads(exc.read(4096))
            detail = error_response.get("error", "") if isinstance(error_response, dict) else ""
        except (json.JSONDecodeError, UnicodeDecodeError, OSError):
            detail = ""
        if isinstance(detail, str) and "exceeds the available context size" in detail:
            raise VisionError("The invoice is too large for the scanner's context. Try splitting it into smaller documents.", 422) from exc
        logger.warning("Ollama returned HTTP %s: %s", exc.code, detail if isinstance(detail, str) else "")
        raise VisionError(f"Ollama returned HTTP {exc.code}; check the local Ollama service and available memory.", 502) from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        message = ("Select Start / Repair Ollama Scanner in Settings > AI & Scanner."
                   if "BOAT_OLLAMA_URL" in os.environ
                   else "Install and start Ollama, then run: ollama pull qwen2.5vl:7b")
        raise VisionError(f"Cannot reach local Ollama. {message}", 503) from exc
    except (json.JSONDecodeError, UnicodeDecodeError, KeyError, TypeError, ValidationError) as exc:
        logger.warning("Invalid structured response from Ollama (%s): %s\nRaw response: %s",
                       type(exc).__name__, exc, raw_responses[-1] if raw_responses else "")
        raise VisionError("Ollama returned invalid invoice data. Retry the scan.", 502) from exc
    result = invoice.model_dump(mode="json")
    for line, extracted in zip(result["line_items"], invoice.line_items):
        if invoice.document_type == "outsourced_service":
            line["part_number"] = None
            if re.fullmatch(r"\s*(?:injector|prop(?:eller)?|machine|welding|service|repair)\s*", line["description"] or "", re.IGNORECASE):
                match = re.search(
                    r"\b(?:(?:fuel\s+)?injector\s+cleaning|prop(?:eller)?\s+repair|machine\s+shop|welding)(?:\s+service)?\b",
                    invoice.vendor or "", re.IGNORECASE,
                )
                description = (line["description"] or "").strip().lower()
                if match and (description in {"service", "repair"} or description in match.group(0).lower()):
                    line["description"] = match.group(0)
        if invoice.document_type == "engine_order":
            if line["horsepower"] and line["horsepower"].strip():
                match = HORSEPOWER_PATTERN.fullmatch(line["horsepower"].strip())
                if match:
                    line["horsepower"] = match.group(1)
            else:
                for text in (line["description"], line["model"]):
                    match = HORSEPOWER_PATTERN.search(text or "")
                    if match:
                        line["horsepower"] = match.group(1)
                        break
                else:
                    for code in (line["part_number"], line["model"]):
                        match = MODEL_HORSEPOWER_PATTERN.match((code or "").strip())
                        if match:
                            line["horsepower"] = match.group(1)
                            break
            if line["part_number"] and line["part_number"].strip():
                line["model"] = line["part_number"]
            elif line["model"] and line["description"] and line["model"].strip() == line["description"].strip():
                line["model"] = None
        line["validation"] = line_status(LineAmounts(
            qty=extracted.qty, unit_price=extracted.unit_price, line_total=extracted.line_total,
        ))
    return result
