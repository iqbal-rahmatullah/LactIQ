"""Buat contoh template Excel yang diunduh dari frontend (tombol "Unduh contoh template").

Jalankan ulang kalau kolom berubah:
    cd backend && uv run python scripts/make_excel_templates.py
Hasil: frontend/public/templates/*.xlsx (boleh di-commit; isinya contoh, bukan data mitra).
Nama kolom = nama field yang nanti dibaca endpoint impor backend.
"""

from datetime import date, time
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

OUT = Path(__file__).resolve().parents[2] / "frontend" / "public" / "templates"

BRAND = PatternFill("solid", fgColor="1464FA")
SOFT = PatternFill("solid", fgColor="EEF4FF")
HEAD = Font(bold=True, color="FFFFFF")
SKU = [
    "UHT Full Cream",
    "UHT Cokelat",
    "UHT Stroberi",
    "UHT Skim",
    "ESL Full Cream",
    "ESL Cokelat",
    "ESL Stroberi",
]
PACK = ["1 L", "200 ml"]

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
    build(
        "template-plan-mingguan.xlsx",
        "Template plan mingguan",
        [
            ("minggu", 10, None, "Kode minggu, contoh W46."),
            ("sku", 20, None, "Nama produk, pilih dari daftar."),
            ("kemasan", 10, None, "1 L atau 200 ml."),
            ("target_pack", 13, "#,##0", "Jumlah pack yang harus jadi minggu ini."),
            ("prioritas", 10, None, "1 = paling penting, 3 = paling bisa ditunda."),
            ("batas_selesai", 14, "dd/mm/yyyy", "Tanggal paling lambat order selesai."),
            ("catatan", 30, None, "Opsional."),
        ],
        [
            ["W46", "UHT Full Cream", "1 L", 90000, "1", date(2026, 11, 14), ""],
            ["W46", "UHT Cokelat", "200 ml", 120000, "1", date(2026, 11, 13), ""],
            ["W46", "ESL Full Cream", "1 L", 48000, "2", date(2026, 11, 11), "Pesanan ritel"],
        ],
        {"sku": SKU, "kemasan": PACK, "prioritas": ["1", "2", "3"]},
        ["target_pack"],
    )
    build(
        "template-jadwal-truk.xlsx",
        "Template jadwal truk bulanan",
        [
            ("tanggal", 12, "dd/mm/yyyy", "Tanggal kiriman."),
            ("jam_tiba", 10, "hh:mm", "Jam rencana tiba di pabrik (format 24 jam)."),
            ("truk", 8, None, "Kode truk tangki, contoh T-01."),
            ("farm", 12, None, "Asal susu, contoh Farm 1. ETA dihitung dari riwayat farm ini."),
            ("volume_l", 11, "#,##0", "Perkiraan volume susu dalam liter."),
            ("catatan", 30, None, "Opsional."),
        ],
        [
            [date(2026, 11, 9), time(6, 0), "T-01", "Farm 1", 30000, ""],
            [date(2026, 11, 9), time(8, 30), "T-02", "Farm 2", 25000, ""],
            [date(2026, 11, 9), time(14, 30), "T-03", "Farm 3", 10000, "Jalur alternatif"],
        ],
        {"farm": [f"Farm {i}" for i in range(1, 7)]},
        ["volume_l"],
    )


if __name__ == "__main__":
    main()
