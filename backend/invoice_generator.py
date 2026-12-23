"""
PDF Invoice generation for repair tickets.
"""
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, PageBreak
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_RIGHT, TA_LEFT, TA_CENTER
from reportlab.lib import colors
from io import BytesIO
from datetime import datetime
from reportlab.pdfgen import canvas
from xml.sax.saxutils import escape


def generate_repair_invoice_pdf(repair_data: dict) -> BytesIO:
    """
    Generate a PDF invoice for a repair job.
    
    Args:
        repair_data: Dictionary containing repair, boat, customer, engine, and parts information
    
    Returns:
        BytesIO object containing the PDF
    """
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer, 
        pagesize=letter, 
        topMargin=0.5*inch, 
        bottomMargin=0.5*inch,
        compress=False,
        pageCompression=False
    )
    
    styles = getSampleStyleSheet()
    dark_blue = colors.Color(26/255.0, 58/255.0, 82/255.0)
    
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Heading1'],
        fontSize=18,
        textColor=dark_blue,
        spaceAfter=2,
        alignment=TA_CENTER
    )
    
    shop_info_style = ParagraphStyle(
        'ShopInfo',
        parent=styles['Normal'],
        fontSize=8,
        leading=10,
        textColor=colors.darkgrey,
        spaceAfter=3,
        alignment=TA_CENTER
    )

    heading_style = ParagraphStyle(
        'CustomHeading',
        parent=styles['Heading2'],
        fontSize=12,
        textColor=dark_blue,
        spaceAfter=4
    )
    
    normal_style = ParagraphStyle(
        'CustomNormal',
        parent=styles['Normal'],
        fontSize=10,
        textColor=colors.black,
        spaceAfter=2
    )
    
    # Build document elements
    elements = []
    
    # Header
    shop = repair_data.get('shop', {})
    shop_name = escape(str(shop.get('name') or 'Boat Mechanic Shop'))
    shop_contact = [escape(str(shop.get('address') or '').strip())]
    if shop.get('phone'):
        shop_contact.append(f"Phone: {escape(str(shop['phone']).strip())}")
    if shop.get('email'):
        shop_contact.append(f"Email: {escape(str(shop['email']).strip())}")
    elements.append(Paragraph(shop_name, title_style))
    if any(shop_contact):
        elements.append(Paragraph(" &nbsp;|&nbsp; ".join(value for value in shop_contact if value), shop_info_style))
    elements.append(Paragraph("Repair Invoice", heading_style))
    elements.append(Spacer(1, 0.12*inch))
    
    # Invoice details
    repair = repair_data['repair']
    customer = repair_data['customer']
    boat = repair_data['boat']
    engine = repair_data.get('engine')
    parts = repair_data.get('parts', [])
    
    # Customer and invoice info
    info_data = [
        ['Job Number:', repair['job_number'], 'Invoice Date:', datetime.now().strftime('%m/%d/%Y')],
        ['Customer:', customer['name'], 'Due Date:', datetime.now().strftime('%m/%d/%Y')],
        ['Phone:', customer.get('phone', 'N/A'), 'Email:', customer.get('email', 'N/A')],
        ['Address:', f"{customer.get('address', '')}, {customer.get('city', '')}, {customer.get('state', '')} {customer.get('zip_code', '')}", '', ''],
    ]
    
    info_table = Table(info_data, colWidths=[1.2*inch, 2*inch, 1.2*inch, 2*inch])
    info_table.setStyle(TableStyle([
        ('FONT', (0, 0), (-1, -1), 'Helvetica', 9),
        ('FONT', (0, 0), (0, -1), 'Helvetica-Bold', 9),
        ('FONT', (2, 0), (2, -1), 'Helvetica-Bold', 9),
        ('TEXTCOLOR', (0, 0), (-1, -1), colors.black),
        ('BACKGROUND', (0, 0), (-1, -1), colors.white),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    
    elements.append(info_table)
    elements.append(Spacer(1, 0.15*inch))
    
    # Vessel information
    elements.append(Paragraph("VESSEL INFORMATION", heading_style))
    vessel_data = [
        ['Boat Name:', boat.get('name', 'N/A'), 'Registration:', boat['registration_number']],
        ['Make/Model:', f"{boat.get('make', 'N/A')} {boat.get('model', 'N/A')}", 'Year:', str(boat.get('year', 'N/A'))],
    ]
    
    if engine:
        vessel_data.append(['Engine Type:', engine['engine_type'], 'Engine Serial:', engine['serial_number']])
        vessel_data.append(['Make/Model:', f"{engine.get('make', 'N/A')} {engine.get('model', 'N/A')}", 'Horsepower:', str(engine.get('horsepower', 'N/A'))])
    
    vessel_table = Table(vessel_data, colWidths=[1.2*inch, 2*inch, 1.2*inch, 2*inch])
    vessel_table.setStyle(TableStyle([
        ('FONT', (0, 0), (-1, -1), 'Helvetica', 9),
        ('FONT', (0, 0), (0, -1), 'Helvetica-Bold', 9),
        ('FONT', (2, 0), (2, -1), 'Helvetica-Bold', 9),
        ('TEXTCOLOR', (0, 0), (-1, -1), colors.black),
        ('BACKGROUND', (0, 0), (-1, -1), colors.beige),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    
    elements.append(vessel_table)
    elements.append(Spacer(1, 0.15*inch))
    
    # Repair description
    elements.append(Paragraph("REPAIR DETAILS", heading_style))
    elements.append(Paragraph(f"<b>Type:</b> {repair.get('repair_type', 'General Repair')}", normal_style))
    elements.append(Paragraph(f"<b>Description:</b><br/>{repair['description']}", normal_style))
    if repair.get('labor_description'):
        elements.append(Paragraph(f"<b>Labor:</b><br/>{repair['labor_description']}", normal_style))
    if repair.get('notes'):
        elements.append(Paragraph(f"<b>Notes:</b><br/>{repair['notes']}", normal_style))
    elements.append(Spacer(1, 0.1*inch))
    
    # Line items table
    line_items = []
    line_items.append(['Description', 'Qty', 'Unit Price', 'Amount'])
    for sale in repair_data.get('engine_sales', []):
        details = ' '.join(str(value) for value in (
            sale.get('condition'), sale.get('year'), sale.get('make'), sale.get('model'),
        ) if value)
        if sale.get('horsepower'):
            details += f" {sale['horsepower']} HP"
        if sale.get('serial_number'):
            details += f" Serial # {sale['serial_number']}"
        line_items.append([Paragraph(escape(f"Engine Sale: {details}"), normal_style), '1', f"${sale['price']:.2f}", f"${sale['price']:.2f}"])
        if sale.get('trade_in'):
            old_serial = f" Serial # {sale['old_serial_number']}" if sale.get('old_serial_number') else ''
            line_items.append([Paragraph(escape(f"Engine Trade-In{old_serial}"), normal_style), '1',
                               f"-${sale['trade_in']:.2f}", f"-${sale['trade_in']:.2f}"])
    
    # Labor
    if repair.get('labor_hours') and repair.get('labor_rate'):
        labor_amount = repair['labor_hours'] * repair['labor_rate']
        line_items.append([
            f"Labor ({repair['labor_hours']} hrs @ ${repair['labor_rate']}/hr)",
            '1',
            f"${repair['labor_rate']:.2f}",
            f"${labor_amount:.2f}"
        ])
    
    for sublet in (False, True):
        group = [part for part in parts if (part.get('is_stockable', True) is False) == sublet]
        if sublet and group:
            line_items.append(["Sublet / Outsourced Services", "", "", ""])
        for part in group:
            line_items.append([
                part['name'],
                str(part.get('quantity', 1)),
                f"${part['selling_price']:.2f}",
                f"${part['selling_price'] * part.get('quantity', 1):.2f}"
            ])
    
    items_table = Table(line_items, colWidths=[3.5*inch, 0.5*inch, 1*inch, 1*inch])
    items_table.setStyle(TableStyle([
        ('FONT', (0, 0), (-1, 0), 'Helvetica-Bold', 10),
        ('FONT', (0, 1), (-1, -1), 'Helvetica', 9),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.black),
        ('TEXTCOLOR', (0, 1), (-1, -1), colors.black),
        ('BACKGROUND', (0, 0), (-1, 0), colors.lightgrey),
        ('BACKGROUND', (0, 1), (-1, -1), colors.white),
        ('ALIGN', (1, 0), (-1, -1), 'RIGHT'),
        ('ALIGN', (0, 0), (0, -1), 'LEFT'),
        ('GRID', (0, 0), (-1, -1), 1, colors.black),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.lightgrey]),
    ]))
    
    elements.append(items_table)
    elements.append(Spacer(1, 0.15*inch))
    
    # Totals
    totals_data = [
        ['', 'Subtotal:', f"${repair['parts_subtotal'] + repair['labor_subtotal'] + repair.get('engine_subtotal', 0):.2f}"],
        ['', 'Tax Rate:', f"{repair['tax_rate']:.2f}%"],
        ['', 'Tax Amount:', f"${repair['tax_amount']:.2f}"],
        ['', 'Invoice total:', f"${repair['total']:.2f}"],
    ]
    for payment in repair_data.get('payments', []):
        sign = '+' if payment['is_refund'] else '-'
        totals_data.append(['', f"{payment['kind']} {payment['date']}:", f"{sign}${payment['amount']:.2f}"])
    totals_data.append(['', 'TOTAL DUE:', f"${repair.get('balance', repair['total']):.2f}"])
    
    totals_table = Table(totals_data, colWidths=[3.5*inch, 1.2*inch, 1.3*inch])
    totals_table.setStyle(TableStyle([
        ('FONT', (0, 0), (-1, -2), 'Helvetica', 9),
        ('FONT', (0, -1), (-1, -1), 'Helvetica-Bold', 11),
        ('TEXTCOLOR', (0, 0), (-1, -2), colors.black),
        ('TEXTCOLOR', (1, -1), (-1, -1), colors.black),
        ('BACKGROUND', (0, 0), (-1, -2), colors.white),
        ('BACKGROUND', (1, -1), (-1, -1), colors.lightgrey),
        ('ALIGN', (1, 0), (-1, -1), 'RIGHT'),
        ('RIGHTPADDING', (-1, 0), (-1, -1), 0.2*inch),
    ]))
    
    elements.append(totals_table)
    footer = str(shop.get('invoice_footer_note') or '').strip()
    if footer:
        elements.append(Spacer(1, 0.2*inch))
        elements.append(Paragraph(escape(footer).replace('\n', '<br/>'), normal_style))
    
    # Build PDF
    doc.build(elements)
    buffer.seek(0)
    return buffer
