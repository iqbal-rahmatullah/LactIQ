"""Buat contoh template Excel yang diunduh dari frontend (tombol "Unduh contoh template").

Jalankan ulang kalau kolom berubah:
    cd backend && uv run python scripts/make_excel_templates.py
Hasil: frontend/public/templates/*.xlsx (boleh di-commit; isinya contoh, bukan data mitra).
Nama kolom = nama field yang nanti dibaca endpoint impor backend.
"""

from datetime import date, datetime
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

OUT = Path(__file__).resolve().parents[2] / "frontend" / "public" / "templates"

BRAND = PatternFill("solid", fgColor="1464FA")
SOFT = PatternFill("solid", fgColor="EEF4FF")
HEAD = Font(bold=True, color="FFFFFF")
# (kolom, lebar, format angka, penjelasan)
Col = tuple[str, int, str | None, str]


def col_letter(cols: list[Col], name: str) -> str:
    return get_column_letter([c[0] for c in cols].index(name) + 1)


def build(
    name: str,
    title: str,
    cols: list[Col],
    rows: list[list[object]],
    lists: dict[str, list[str]],
    positive: list[str],
) -> None:
    wb = Workbook()
    ws = wb.active
    assert ws is not None
    ws.title = "Data"
    ws.append([c[0] for c in cols])
    for i, (_, width, fmt, _) in enumerate(cols, start=1):
        cell = ws.cell(row=1, column=i)
        cell.fill, cell.font, cell.alignment = BRAND, HEAD, Alignment(horizontal="center")
        ws.column_dimensions[get_column_letter(i)].width = width
        if fmt:
            for r in range(2, 501):
                ws.cell(row=r, column=i).number_format = fmt
    for row in rows:
        ws.append(row)
    ws.freeze_panes = "A2"

    # Pilihan & batas isian supaya salah ketik tertangkap sejak di Excel.
    lookup = wb.create_sheet("Daftar")
    for j, (col, values) in enumerate(lists.items(), start=1):
        lookup.cell(row=1, column=j, value=col).font = Font(bold=True)
        for k, v in enumerate(values, start=2):
            lookup.cell(row=k, column=j, value=v)
        letter = get_column_letter(j)
        dv = DataValidation(
            type="list",
            formula1=f"=Daftar!${letter}$2:${letter}${len(values) + 1}",
            allow_blank=False,
        )
        dv.error, dv.errorTitle = f"Pilih {col} dari daftar.", "Isian tidak dikenal"
        ws.add_data_validation(dv)
        target = col_letter(cols, col)
        dv.add(f"{target}2:{target}500")
    for col in positive:
        letter = col_letter(cols, col)
        dv = DataValidation(type="whole", operator="greaterThan", formula1="0")
        dv.error, dv.errorTitle = f"{col} harus angka bulat lebih dari 0.", "Angka tidak valid"
        ws.add_data_validation(dv)
        dv.add(f"{letter}2:{letter}500")

    guide = wb.create_sheet("Petunjuk")
    guide.append([title])
    guide["A1"].font = Font(bold=True, size=14)
    guide.append(["Isi sheet 'Data' mulai baris 2. Jangan ubah nama kolom. Contoh boleh dihapus."])
    guide.append(["File diperiksa utuh: satu baris salah = tidak ada yang disimpan."])
    guide.append(["LactIQ menunjukkan baris mana yang perlu diperbaiki."])
    guide.append([])
    guide.append(["Kolom", "Penjelasan"])
    for c in ("A6", "B6"):
        guide[c].fill, guide[c].font = SOFT, Font(bold=True)
    for col, _, _, desc in cols:
        guide.append([col, desc])
    guide.column_dimensions["A"].width = 18
    guide.column_dimensions["B"].width = 90

    OUT.mkdir(parents=True, exist_ok=True)
    wb.save(OUT / name)
    print(f"✓ {OUT / name}")


def main() -> None:
    # Kolom = format file mitra (06 Proposed Planning, 04 Future Supply), bukan kolom karangan.
    build(
        "template-plan-mingguan.xlsx",
        "Template target SKU mingguan",
        [
            ("proposal_id", 13, None, "Kode baris rencana, contoh WPP-0001."),
            ("week", 7, None, "Minggu ke berapa (angka)."),
            ("week_start_sunday", 17, "dd/mm/yyyy", "Tanggal hari Minggu awal minggu itu."),
            ("sku_id", 20, None, "Kode SKU jadi: produk-rasa-ml-pasar, contoh ESL-FC-1000-EXP."),
            ("product_name", 18, None, "Nama produk."),
            ("pack_size_ml", 13, None, "Isi per pack dalam ml (200, 250, 320, 950, 1000)."),
            ("market", 9, None, "LOCAL atau EXP."),
            ("target_packs", 13, "#,##0", "Jumlah pack yang harus jadi minggu ini."),
            ("target_volume_l", 15, "#,##0.0", "= target_packs × pack_size_ml / 1000."),
        ],
        [
            [
                "WPP-0001",
                1,
                date(2026, 11, 1),
                "ESL-FC-1000-EXP",
                "ESL Full Cream",
                1000,
                "EXP",
                100000,
                100000.0,
            ],
            [
                "WPP-0002",
                1,
                date(2026, 11, 1),
                "UHT-CH-200-LOCAL",
                "UHT Chocolate",
                200,
                "LOCAL",
                150000,
                30000.0,
            ],
            [
                "WPP-0003",
                1,
                date(2026, 11, 1),
                "UHT-SK-1000-LOCAL",
                "UHT Skim",
                1000,
                "LOCAL",
                40000,
                40000.0,
            ],
        ],
        {"market": ["LOCAL", "EXP"]},
        ["target_packs"],
    )
    build(
        "template-jadwal-truk.xlsx",
        "Template jadwal truk bulanan",
        [
            ("delivery_id", 16, None, "Kode trip, contoh FUT-RDLV-00001."),
            ("delivery_note_no", 22, None, "Nomor surat jalan, contoh SJ-01-20261101-F00001."),
            ("farm_id", 10, None, "Asal susu: FARM-01, FARM-02, atau FARM-03."),
            ("planned_departure_time", 21, "dd/mm/yyyy hh:mm", "Jadwal berangkat dari farm (WIB)."),
            ("planned_volume_l", 16, "#,##0", "Perkiraan volume susu dalam liter."),
            ("eta_delivery_note", 19, "dd/mm/yyyy hh:mm", "ETA di surat jalan (WIB)."),
        ],
        [
            [
                "FUT-RDLV-00001",
                "SJ-01-20261101-F00001",
                "FARM-01",
                datetime(2026, 11, 1, 4, 30),
                27000,
                datetime(2026, 11, 1, 6, 0),
            ],
            [
                "FUT-RDLV-00002",
                "SJ-02-20261101-F00002",
                "FARM-02",
                datetime(2026, 11, 1, 4, 15),
                27000,
                datetime(2026, 11, 1, 6, 45),
            ],
            [
                "FUT-RDLV-00003",
                "SJ-03-20261101-F00003",
                "FARM-03",
                datetime(2026, 11, 1, 4, 20),
                27000,
                datetime(2026, 11, 1, 7, 30),
            ],
        ],
        {"farm_id": ["FARM-01", "FARM-02", "FARM-03"]},
        ["planned_volume_l"],
    )


if __name__ == "__main__":
    main()
