"""Builds weekly-plan-sheet.xlsx (one sheet per week) from weekly-plan-sheet.json.

Needs openpyxl: PYTHONPATH=<dir with openpyxl> python3 build_xlsx.py [data-file.json]
The output name comes from `outputPrefix` in the data (default weekly-plan).
Ticks are written into the quantity cell ("✓✓ 5"), highlighted rows get a green fill,
the two last columns stay empty — as on the paper sheet.
"""
import json
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

HERE = Path(__file__).parent
data_file = sys.argv[1] if len(sys.argv) > 1 else "weekly-plan-sheet.json"
sheet_data = json.loads((HERE / data_file).read_text(encoding="utf-8"))
output_prefix = sheet_data.get("outputPrefix", "weekly-plan")
line_fields = sheet_data.get("lineFields", ["product", "ral", "colour", "fabric", "variant", "extra", "packing", "ship"])
brand_color = sheet_data.get("brandColor", "#1D3557").lstrip("#").upper()

thin = Side(style="thin", color="555555")
border = Border(left=thin, right=thin, top=thin, bottom=thin)
header_fill = PatternFill("solid", fgColor="E9E9E9")
highlight_fill = PatternFill("solid", fgColor="C6F7A1")
widths = [22, 12, 15, 12, 38, 9, 14, 18, 18, 30, 14, 14, 16, 10]

workbook = Workbook()
workbook.remove(workbook.active)
for week in sheet_data["weeks"]:
    worksheet = workbook.create_sheet(f"Tydzień {week['number']}")
    worksheet["A1"] = sheet_data["brand"]
    worksheet["A1"].font = Font(bold=True, italic=True, size=16, color=brand_color)
    if sheet_data.get("brandTagline"):
        worksheet["A2"] = sheet_data["brandTagline"]
    worksheet["E1"] = sheet_data["form"]
    worksheet["E2"] = f"Plan produkcji — Tydzień {week['number']}  {week['range']}"
    worksheet["E2"].font = Font(bold=True, size=14)
    header_row = 4
    for column, title in enumerate(sheet_data["columns"], start=1):
        cell = worksheet.cell(row=header_row, column=column, value=title)
        cell.font = Font(bold=True)
        cell.fill = header_fill
        cell.border = border
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        worksheet.column_dimensions[get_column_letter(column)].width = widths[column - 1]
    row = header_row + 1
    for order in week["orders"]:
        first_row = row
        for line in order["lines"]:
            ticks = "✓" * line.get("ticks", 0)
            quantity = f"{line.get('hand', '')} {ticks} {line['qty']}".strip()
            values = [order["client"], order["country"], order["number"], quantity,
                      *(line.get(field, "") for field in line_fields), "", ""]
            for column, value in enumerate(values, start=1):
                cell = worksheet.cell(row=row, column=column, value=value)
                cell.border = border
                cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
                if column == 4 and ticks:
                    cell.font = Font(color="C1121F", bold=True)
                if line.get("highlight") and 4 <= column <= 12:
                    cell.fill = highlight_fill
            row += 1
        if row - first_row > 1:
            for column in (1, 2, 3):
                worksheet.merge_cells(start_row=first_row, start_column=column, end_row=row - 1, end_column=column)
    worksheet.freeze_panes = worksheet.cell(row=header_row + 1, column=1)
    worksheet.page_setup.orientation = "landscape"
    worksheet.page_setup.fitToWidth = 1

workbook.save(HERE / f"{output_prefix}-sheet.xlsx")
print(f"zapisano {output_prefix}-sheet.xlsx")
