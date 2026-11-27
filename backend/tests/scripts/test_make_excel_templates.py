from pathlib import Path

import pytest

import scripts.make_excel_templates as tpl
from app.services.truck_import import read_rows
from app.services.weekly import read_targets


def test_template_bisa_langsung_diimpor(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(tpl, "OUT", tmp_path)
    tpl.main()
    trucks = read_rows((tmp_path / "template-jadwal-truk.xlsx").read_bytes())
    targets = read_targets((tmp_path / "template-plan-mingguan.xlsx").read_bytes())
    assert len(trucks) == 3
    assert {t.week for t in targets} == {1}
