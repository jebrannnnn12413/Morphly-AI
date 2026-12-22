import csv
import json

from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.styles import Font, PatternFill

from ..storage import Problem
from .extract import sheets
from .inspectors import pdf


def rows(path):
    if path.suffix == ".xlsx":
        return next(sheets(path))[1]
    if path.suffix == ".json":
        data = json.loads(path.read_text("utf-8-sig"))
        if (
            not isinstance(data, list)
            or not data
            or not all(isinstance(row, dict) for row in data)
        ):
            raise Problem("Use a JSON array of objects.")
        keys = list(dict.fromkeys(k for row in data for k in row))
        if len(keys) * len(data) > 300000:
            raise Problem("Too many cells.")
        return [keys] + [[row.get(k, "") for k in keys] for row in data]
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.reader(f))


def safe(v):
    if isinstance(v, str) and v.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + v
    return v if isinstance(v, (int, float, str, type(None))) else str(v)


def workbook(groups, dest, chart=False):
    book = Workbook()
    book.remove(book.active)
    for title, values in groups:
        ws = book.create_sheet(title)
        for row in values:
            ws.append([safe(c) for c in row])
        for c in ws[1]:
            c.fill = PatternFill("solid", fgColor="5547D4")
            c.font = Font(bold=True, color="FFFFFF")
            ws.column_dimensions[c.column_letter].width = 22
        ws.freeze_panes = "A2"
        if chart:
            if ws.max_column < 2 or ws.max_row < 2:
                raise Problem("Use a label column and a numeric column.")
            for i in range(2, ws.max_row + 1):
                try:
                    ws.cell(i, 2).value = float(values[i - 1][1])
                except (ValueError, TypeError, IndexError):
                    raise Problem("Use numeric values in column two.")
            graph = BarChart()
            graph.title = str(ws["B1"].value)
            graph.add_data(
                Reference(ws, min_col=2, min_row=1, max_row=ws.max_row),
                titles_from_data=True,
            )
            graph.set_categories(
                Reference(ws, min_col=1, min_row=2, max_row=ws.max_row)
            )
            ws.add_chart(graph, "E3")
    if not book.sheetnames:
        raise Problem("No machine-readable tables detected.")
    book.save(dest)


def table_file(path, dest, chart=False):
    if path.suffix == ".pdf":
        with pdf(path) as doc:
            groups = [
                (f"Page {p.number + 1} Table {i + 1}", table.extract())
                for p in doc
                for i, table in enumerate(p.find_tables().tables)
            ]
            workbook(groups, dest)
        return
    data = rows(path)
    if not data:
        raise Problem("Empty table.")
    if dest.suffix == ".csv":
        with dest.open("w", newline="", encoding="utf-8-sig") as f:
            csv.writer(f).writerows([[safe(v) for v in row] for row in data])
    elif dest.suffix == ".json":
        if len(set(data[0])) != len(data[0]) or any(
            len(r) != len(data[0]) for r in data
        ):
            raise Problem("Use unique headers and consistent columns.")
        dest.write_text(
            json.dumps(
                [dict(zip(data[0], r)) for r in data[1:]],
                ensure_ascii=False,
                indent=2,
                default=str,
            ),
            "utf8",
        )
    else:
        workbook([("Data", data)], dest, chart)


def analyze(path):
    values = rows(path)
    if not values:
        raise Problem("Empty data.")
    lines = [f"{len(values) - 1} data rows · {len(values[0])} columns"]
    for i, key in enumerate(values[0]):
        missing = sum(i >= len(row) or row[i] == "" for row in values[1:])
        lines.append(f"{key} — {missing} missing")
    return "\n".join(lines)
