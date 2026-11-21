# Riset Backend LactIQ

Dicek 21 Nov 2026 dari sumber primer (PyPI JSON API, dokumentasi resmi, repo resmi google/or-tools).
Stack: Python 3.12 · FastAPI · Pydantic v2 · SQLAlchemy · Alembic · PostgreSQL · OR-Tools CP-SAT · APScheduler · SSE · pytest · uv · ruff · mypy.
**Belum terverifikasi** = tidak ada pernyataan resmi atau belum diuji.

## 0. Keputusan (ringkas)

1. **SSE pakai bawaan FastAPI** (`fastapi.sse`, ada sejak 0.135.0, 1 Mar 2026). **sse-starlette tidak dipasang.** Sumber: https://fastapi.tiangolo.com/tutorial/server-sent-events/ · https://fastapi.tiangolo.com/release-notes/
2. **SQLAlchemy 2.1** (bukan 2.0): 2.1.x sudah stabil, 2.0.x hanya menerima perbaikan. Gaya `Mapped`/`select()` sama.
3. **Driver psycopg 3**, bukan asyncpg. Di 2.1, psycopg 3 menjadi driver default PostgreSQL, dan URL `postgresql+psycopg://` yang sama bisa dipakai sync maupun async. Sumber: https://docs.sqlalchemy.org/en/21/changelog/migration_21.html · https://docs.sqlalchemy.org/en/21/dialects/postgresql.html
4. **DB sync** (`Session`, endpoint `def`). Async hanya dipakai di tepi: SSE dan scheduler. Alasannya ada di §5.
5. **APScheduler 3.11.x** (`AsyncIOScheduler`). Seri 4.0 masih pre-release.
6. **Satu proses uvicorn (1 worker).** Scheduler dan broker SSE hidup di memori proses itu.
7. **Tanpa lapisan `repositories/` di awal.** Query `select()` ditulis langsung di `services/`. Pisahkan baru kalau satu query dipakai ≥3 tempat.
8. Test async memakai plugin AnyIO yang ikut terpasang bersama FastAPI (`@pytest.mark.anyio`), jadi **pytest-asyncio tidak perlu**.

## 1. Versi (PyPI JSON API `https://pypi.org/pypi/<paket>/json`, 21 Nov 2026)

| Paket | Versi (rilis) | Catatan |
|---|---|---|
| fastapi | `0.165.0` (18 Nov 2026) | butuh Python ≥3.11. Pasang `fastapi[standard]` (sudah termasuk uvicorn, httpx, pydantic-settings) |
| pydantic | `2.14.4` (19 Nov 2026) | |
| pydantic-settings | `2.16.3` (13 Nov 2026) | sudah bergantung pada `python-dotenv>=1.2.2`, jadi tak perlu `uv add python-dotenv` |
| sqlalchemy | `2.1.9` (16 Nov 2026) | 2.1 butuh Python ≥3.11. `greenlet` hanya ikut terpasang lewat extra `[asyncio]` |
| alembic | `1.20.1` (22 Okt 2026) | |
| psycopg | `3.3.9` (12 Nov 2026) | pasang `psycopg[binary]` (extra yang sama dengan `postgresql-psycopgbinary` di SQLAlchemy) |
| asyncpg | `0.32.0` | **tidak dipakai** |
| ortools | `9.15.6755` (14 Jan 2026) | wheel cp312 tersedia untuk macOS arm64/x86, Linux, dan Windows. Rilis GitHub terakhir v9.15 |
| apscheduler | `3.11.3` (28 Jun 2026) | `4.0.0a6` = pre-release ("do NOT use this release in production") |
| sse-starlette | `3.7.0` | cadangan saja, tidak dipasang |
| uvicorn | `0.54.0` | ikut lewat `fastapi[standard]` |
| pytest | `9.2.0` | sejak 9.0 mendukung tabel native `[tool.pytest]` |
| httpx | `0.28.1` | ikut lewat `fastapi[standard]`, dipakai TestClient |
| uv / ruff / mypy | `0.13.9` / `0.17.6` / `2.4.1` | |
| pre-commit | `4.7.0` | opsional |

## 2. Setup uv

```bash
uv init --no-package --python 3.12 backend   # layout datar app/ seperti panduan uv×FastAPI
cd backend
uv add "fastapi[standard]" "sqlalchemy>=2.1" "psycopg[binary]" alembic ortools "apscheduler>=3.11,<4"
uv add --dev pytest ruff mypy            # masuk [dependency-groups] dev (PEP 735)
uv run fastapi dev                       # dev server + reload
uv run pytest · uv run ruff check --fix · uv run ruff format · uv run mypy app
```
- Lakukan: tambahkan `[tool.fastapi] entrypoint = "app.main:app"` di `pyproject.toml` agar `fastapi dev`/`fastapi run` menemukan app tanpa argumen path. https://fastapi.tiangolo.com/tutorial/bigger-applications/
- Lakukan: commit `uv.lock`. Di CI jalankan `uv sync --locked`, yang akan gagal kalau lockfile basi. Untuk upgrade satu paket: `uv lock --upgrade-package fastapi`. https://docs.astral.sh/uv/concepts/projects/sync/
- Info: `uv run` otomatis menjalankan lock dan sync dulu. Grup `dev` ikut tersinkron secara default, dan bisa dikecualikan dengan `--no-dev`. https://docs.astral.sh/uv/concepts/projects/dependencies/ · https://docs.astral.sh/uv/guides/integration/fastapi/
- Hindari: `pip install` manual dan `requirements.txt` buatan tangan.

## 3. Struktur proyek

```
backend/
├── pyproject.toml  uv.lock  alembic.ini  .env.example
├── alembic/env.py  alembic/versions/
├── app/
│   ├── main.py            # FastAPI(lifespan=...), include_router, CORS, exception handler
│   ├── core/config.py     # Settings + get_settings()
│   ├── db/base.py         # Base(DeclarativeBase) + naming_convention
│   ├── db/session.py      # engine, SessionLocal, get_session, SessionDep
│   ├── models/            # ORM per domain: order.py, line.py, sensor.py, schedule.py (+ __init__ impor semua)
│   ├── schemas/           # Pydantic request/response per domain
│   ├── api/routers/       # orders.py, schedules.py, sensors.py, stream.py (SSE)
│   ├── services/          # logika domain + query select(); tidak mengimpor fastapi
│   ├── solver/            # CP-SAT murni: dataclass input → output; tidak mengimpor DB/FastAPI
│   ├── events.py          # broker SSE in-memory
│   └── jobs.py            # job APScheduler (simulasi sensor)
└── tests/  conftest.py  test_solver.py  test_api_*.py
```
- Lakukan: buat satu `APIRouter(prefix="/orders", tags=["orders"])` per domain. `prefix` tidak boleh diakhiri `/`. Di `main.py`, impor modulnya (`from .routers import orders`), bukan objek `router`, supaya nama tidak bentrok. https://fastapi.tiangolo.com/tutorial/bigger-applications/
- Lakukan: router dibuat tipis (terima schema, panggil service, kembalikan schema). Solver harus bisa dites tanpa DB.
- Hindari: menambah route dengan mengubah `router.routes` langsung. Pakai decorator atau `include_router()` (sumber yang sama).

## 4. DI, lifespan, error, CORS

```python
# db/session.py
engine = create_engine(settings.database_url)                 # "postgresql+psycopg://user:pw@host/lactiq"
SessionLocal = sessionmaker(engine, expire_on_commit=False)
def get_session() -> Iterator[Session]:
    with SessionLocal.begin() as session:                       # commit kalau sukses, rollback kalau exception
        yield session
SessionDep = Annotated[Session, Depends(get_session, scope="function")]
SettingsDep = Annotated[Settings, Depends(get_settings)]       # get_settings diberi @lru_cache
```
- Lakukan: `scope="function"` (FastAPI ≥0.121.0) membuat commit/rollback selesai **sebelum** respons dikirim. Default dependency `yield` adalah `"request"`, yang menjalankan kode exit **setelah** respons terkirim, sehingga commit yang gagal tidak lagi bisa mengubah respons. https://fastapi.tiangolo.com/tutorial/dependencies/dependencies-with-yield/
- Lakukan: di `except` dalam dependency `yield`, selalu `raise` ulang. Kalau tidak, klien hanya menerima 500 tanpa log (sumber yang sama).
- Lakukan: pakai bentuk `Annotated[...]` untuk semua dependency. https://fastapi.tiangolo.com/tutorial/sql-databases/
- Lakukan: `expire_on_commit=False` agar objek ORM masih bisa diserialisasi setelah commit.
- Lakukan: pakai `lifespan` (`@asynccontextmanager`, kode sebelum `yield` = startup). Isinya: start scheduler, lalu `engine.dispose()` saat shutdown. Hindari `@app.on_event`: sudah deprecated, dan tidak dipanggil sama sekali kalau `lifespan` diisi. https://fastapi.tiangolo.com/advanced/events/
- Lakukan: buat exception domain (`OrderNotFound`, `ScheduleInfeasible`) dan petakan lewat `@app.exception_handler` ke JSON `{"detail": ...}`. Untuk mengubah format error HTTP, daftarkan handler pada `starlette.exceptions.HTTPException`, tetapi di kode tetap `raise fastapi.HTTPException`. https://fastapi.tiangolo.com/tutorial/handling-errors/
- Hindari: mengembalikan `str(exc)` dari `RequestValidationError`, karena bisa membocorkan detail file/baris (sumber yang sama).
- CORS: `CORSMiddleware(allow_origins=settings.cors_origins, ...)`, dengan origin dev Vite `http://localhost:5173` (port default Vite yang otomatis pindah kalau port sedang terpakai; bisa dikunci dengan `server.strictPort`). Jangan pakai `"*"` bersama `allow_credentials=True`. https://fastapi.tiangolo.com/tutorial/cors/ · https://vite.dev/config/server-options

## 5. Pydantic v2 dan SQLAlchemy

**Schema terpisah dari ORM.** Contoh: `OrderCreate`, `OrderUpdate` (semua field opsional), dan `OrderRead` dengan `model_config = ConfigDict(from_attributes=True)`. Fitur `from_attributes` harus diaktifkan eksplisit. https://pydantic.dev/docs/validation/latest/concepts/models/
- Lakukan: PATCH memakai `payload.model_dump(exclude_unset=True)`. https://fastapi.tiangolo.com/tutorial/sql-databases/
- Lakukan: model request diberi `extra="forbid"` (default `ignore` diam-diam membuang key yang salah ketik). Batasan nilai ditulis dengan `Field(gt=0)`, dan aturan lintas field (mis. `due_at > release_at`) dengan `@model_validator(mode="after")`. https://pydantic.dev/docs/validation/latest/concepts/fields/ · https://pydantic.dev/docs/validation/latest/concepts/validators/
- Settings: `class Settings(BaseSettings)` dengan `model_config = SettingsConfigDict(env_file=".env")`. Env var selalu menang atas `.env`. Default `extra='forbid'` membuat key `.env` yang tidak dikenal menjadi error (biarkan, berguna untuk menangkap typo). API key (mis. Gemini) disimpan sebagai `SecretStr`. https://pydantic.dev/docs/validation/latest/concepts/pydantic_settings/ · https://fastapi.tiangolo.com/advanced/settings/
- Field yang disarankan: `database_url`, `cors_origins: list[str]`, `scheduler_enabled: bool = True`, `solver_time_limit_s: float = 10`, `solver_workers: int = 8`.

**SQLAlchemy 2.x.** Pola dasarnya `class Base(DeclarativeBase)`, `id: Mapped[int] = mapped_column(primary_key=True)`, `Mapped[str | None]` untuk kolom nullable, query dengan `session.scalars(select(Order).where(...))`, dan ambil satu baris dengan `session.get(Order, id)`. https://docs.sqlalchemy.org/en/21/orm/quickstart.html
- Hindari: `session.query()`, yang berstatus "legacy construct as of SQLAlchemy 2.0". https://docs.sqlalchemy.org/en/21/orm/queryguide/query.html
- Lakukan: satu sesi untuk satu request atau satu job. Siklus hidup sesi diatur di luar fungsi data. https://docs.sqlalchemy.org/en/21/orm/session_basics.html
- Perubahan di 2.1 yang perlu diingat: `default` dan `insert_default` tidak boleh dipakai bersamaan di `mapped_column`, dan autoflush sekarang selalu terjadi sebelum setiap eksekusi. https://docs.sqlalchemy.org/en/21/changelog/migration_21.html
- Kolom waktu memakai `DateTime(timezone=True)` dan nilainya disimpan dalam UTC.

**Kenapa sync, bukan async (untuk tim kecil):**
- FastAPI: library yang tidak mendukung `await` ("currently the case for most database libraries") dipakai dari `def`, yang dijalankan di threadpool. "If you just don't know, use normal `def`." https://fastapi.tiangolo.com/async/
- SQLAlchemy asyncio punya beberapa jebakan. `AsyncSession` "not safe for use in multiple, concurrent tasks". Lazy loading gagal, sehingga perlu `selectinload`/`lazy="raise"`. `greenlet` juga tidak terpasang default. https://docs.sqlalchemy.org/en/21/orm/extensions/asyncio.html
- Jalan keluar kalau nanti perlu async: ganti ke `create_async_engine` dengan URL yang sama, lalu `async_sessionmaker(expire_on_commit=False)` dan `uv add "sqlalchemy[asyncio]"`.
- Aturan untuk kode `async def` (SSE, job): jangan memanggil DB sync langsung dari situ. Bungkus dengan `await asyncio.to_thread(fn, ...)`.

## 6. Alembic

- Setup: `uv run alembic init alembic`. Template lain yang tersedia adalah `async`, `pyproject` (≥1.16), dan `multidb`. https://alembic.sqlalchemy.org/en/latest/tutorial.html
- Lakukan: pasang naming convention di `Base` agar autogenerate menghasilkan constraint bernama:
  ```python
  class Base(DeclarativeBase):
      metadata = MetaData(naming_convention={
          "ix": "ix_%(column_0_label)s", "uq": "uq_%(table_name)s_%(column_0_name)s",
          "ck": "ck_%(table_name)s_%(constraint_name)s",
          "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s", "pk": "pk_%(table_name)s"})
  ```
  https://alembic.sqlalchemy.org/en/latest/naming.html
- Lakukan: di `env.py`, set `target_metadata = Base.metadata` setelah `import app.models` (supaya semua model terdaftar), dan ambil URL dari `get_settings()`, bukan di-hardcode di `alembic.ini`.
- Alur: ubah model → `uv run alembic revision --autogenerate -m "add order.due_at"` → **review file** → `uv run alembic upgrade head` → commit migrasi bersama perubahan model. https://alembic.sqlalchemy.org/en/latest/autogenerate.html
- Batasan autogenerate (wajib dicek manual): rename tabel/kolom terbaca sebagai drop+add, constraint tanpa nama tidak terdeteksi, perubahan `server_default` hanya terdeteksi bila `compare_server_default=True`, dan perubahan PK/sequence tidak terdeteksi. Docs: autogenerate "is not intended to be perfect" (sumber yang sama).
- Opsional: tambahkan post-write hook ruff (`hooks = ruff`, `ruff.type = module`, `ruff.options = check --fix REVISION_SCRIPT_FILENAME`) agar file migrasi rapi otomatis. https://alembic.sqlalchemy.org/en/latest/tutorial.html
- Hindari: `Base.metadata.create_all()` di kode app, dan mengedit migrasi yang sudah di-merge.

## 7. OR-Tools CP-SAT (penyusun jadwal)

Aturan:
- Pakai API snake_case (`new_interval_var`, `new_optional_interval_var`, `add_no_overlap`, `add_hint`). Nama CamelCase (`NewIntervalVar` dst.) masih ada sebagai alias deprecated yang memunculkan warning. https://github.com/google/or-tools/blob/stable/ortools/sat/python/cp_model.py
- CP-SAT hanya bekerja dengan integer ("define your optimization problem using integers only"). Semua waktu dinyatakan dalam **menit sejak t0**, dan bobot objektif juga integer. https://developers.google.com/optimization/cp/cp_solver
- Pola job shop: interval per tugas, `add_no_overlap` per mesin, precedence lewat `model.add(start_b >= end_a)`, horizon = jumlah durasi. https://developers.google.com/optimization/scheduling/job_shop
- Order yang boleh jalan di salah satu dari beberapa filler: buat interval opsional per (order, filler) dan `add_exactly_one(presences)`. No-overlap otomatis mengabaikan interval yang tidak aktif. https://github.com/google/or-tools/blob/stable/examples/python/flexible_job_shop_sat.py · https://github.com/google/or-tools/blob/stable/ortools/sat/docs/scheduling.md
- Changeover/CIP yang tergantung urutan: pakai `add_circuit` untuk mencari "siapa penerus langsung", lalu jeda dipasang pada literal arc. Resep resminya ada di "Transitions in a no_overlap constraint". https://github.com/google/or-tools/blob/stable/ortools/sat/samples/transitions_in_no_overlap_sample_sat.py · https://github.com/google/or-tools/blob/stable/examples/python/single_machine_scheduling_with_setup_release_due_dates_sat.py
- Parameter solver: **wajib** set `max_time_in_seconds` (defaultnya `inf`). `num_workers`: 0 = semua core; nama lama `num_search_workers` sudah deprecated. `log_search_progress=True` untuk debug. https://github.com/google/or-tools/blob/stable/ortools/sat/sat_parameters.proto · https://github.com/google/or-tools/blob/stable/ortools/sat/docs/solver.md
- Status: `OPTIMAL`/`FEASIBLE` berarti ada jadwal. `INFEASIBLE` → kirim HTTP 422 beserta penjelasan. `UNKNOWN` = waktu habis tanpa solusi. https://developers.google.com/optimization/cp/cp_solver
- Hint (warm start): `add_hint(var, value)` bukan constraint keras. Hint boleh parsial dan boleh infeasible ("helpful in some repair procedures"). Parameter terkait: `repair_hint`, `hint_conflict_limit`, `fix_variables_to_their_hinted_value`, dan `debug_crash_on_bad_hint` (berguna saat test). https://github.com/google/or-tools/blob/stable/ortools/sat/docs/model.md · https://github.com/google/or-tools/blob/stable/ortools/sat/samples/solution_hinting_sample_sat.py
- Reschedule dengan perubahan minimal, tiga lapis: (1) **bekukan** order yang sedang jalan atau mulai dalam jendela beku (mis. 2 jam) dengan memperbaiki start dan filler-nya; (2) **hint** semua variabel dari jadwal lama; (3) **penalti deviasi** `|start - start_lama|` via `add_abs_equality`, ditambah penalti pindah filler, dimasukkan ke objektif.
- Lakukan: bangun `CpModel` baru di setiap solve (hint menempel pada model). Panggil solve dari endpoint `def` atau `asyncio.to_thread`, **jangan** dari `async def`, karena solve memblokir event loop. https://fastapi.tiangolo.com/async/

Sketsa (pseudocode, bukan implementasi):
```python
m = cp_model.CpModel(); H = horizon_menit
for o in orders:
    start[o] = m.new_int_var(o.release, H, f"s{o}"); end[o] = m.new_int_var(0, H, f"e{o}")
    for f in o.allowed_fillers:                                   # F1, F2
        p[o, f] = m.new_bool_var(f"p{o}{f}")
        iv[o, f] = m.new_optional_interval_var(start[o], dur(o, f), end[o], p[o, f], f"iv{o}{f}")
    m.add_exactly_one(p[o, f] for f in o.allowed_fillers)

for f in fillers:                                                 # 1) order → interval di filler
    O_f = [o for o in orders if (o, f) in iv]
    m.add_no_overlap(iv[o, f] for o in O_f)
    arcs = []                                                     # 2) CIP = jeda bila produk berbeda (resep circuit)
    for o in O_f:
        arcs += [(0, o.k, m.new_bool_var("first")), (o.k, 0, m.new_bool_var("last")), (o.k, o.k, ~p[o, f])]
        for q in O_f:
            if q is o: continue
            lit = m.new_bool_var(f"{o}->{q}@{f}"); arcs.append((o.k, q.k, lit))
            cip = CIP_MIN if o.product != q.product else 0
            m.add(start[q] >= end[o] + cip).only_enforce_if(lit)
            if cip: changeovers.append(lit)
    empty = m.new_bool_var("empty"); arcs.append((0, 0, empty))
    for o in O_f: m.add_implication(empty, ~p[o, f])
    m.add_circuit(arcs)

for a in orders_on(F1):                                           # 3) F1 & F2 berbagi aseptic tank:
    for b in orders_on(F2):                                       #    beda produk tak boleh bersamaan + CIP tangki
        if a.product == b.product: continue                       # ponytail: O(n²) pasangan; cukup utk puluhan order
        both, before = [p[a, F1], p[b, F2]], m.new_bool_var("")
        m.add(start[b] >= end[a] + CIP_TANK).only_enforce_if([before, *both])
        m.add(start[a] >= end[b] + CIP_TANK).only_enforce_if([~before, *both])

for o in orders:                                                  # 4) tenggat = penalti (soft)
    late[o] = m.new_int_var(0, H, ""); m.add_max_equality(late[o], [0, end[o] - o.due])

for o in prev_schedule:                                           # reschedule stabil
    if o.frozen: m.add(start[o] == o.prev_start); m.add(p[o, o.prev_filler] == 1)
    else:
        m.add_hint(start[o], o.prev_start); m.add_hint(p[o, o.prev_filler], True)
        dev[o] = m.new_int_var(0, H, ""); m.add_abs_equality(dev[o], start[o] - o.prev_start)

m.minimize(W_LATE*sum(late) + W_CIP*sum(changeovers) + W_MOVE*sum(dev))
s = cp_model.CpSolver(); s.parameters.max_time_in_seconds = cfg.solver_time_limit_s
s.parameters.num_workers = cfg.solver_workers; status = s.solve(m)
```
Belum dimodelkan (tambah kalau datanya ada): kapasitas volume aseptic tank (`add_cumulative`), CIP wajib setelah N jam jalan (`sequences_in_no_overlap_sample_sat.py`), dan shift/kalender (`scheduling_with_calendar_sample_sat.py`), semuanya di `ortools/sat/samples/`.

## 8. APScheduler (simulasi sensor tiap 1 menit)

- Pakai **3.11.x**. README master v4: "provided as a **pre-release** ... do NOT use this release in production". https://github.com/agronholm/apscheduler/blob/master/README.rst
- Pakai `AsyncIOScheduler`: "The default executor can run jobs based on native coroutines (async def)". Job store default adalah memori, dan itu cukup. https://apscheduler.readthedocs.io/en/3.x/modules/schedulers/asyncio.html · https://apscheduler.readthedocs.io/en/3.x/userguide.html
```python
scheduler = AsyncIOScheduler()
@asynccontextmanager
async def lifespan(app: FastAPI):
    if get_settings().scheduler_enabled:
        scheduler.add_job(sensor_tick, "interval", minutes=1, id="sensor_tick",
                          replace_existing=True, max_instances=1, coalesce=True)
        scheduler.start()                       # di dalam lifespan → event loop sudah jalan
    yield
    if scheduler.running: scheduler.shutdown(wait=False)
    engine.dispose()

async def sensor_tick() -> None:                # jobs.py
    readings = simulate()                       # murni, cepat
    await asyncio.to_thread(save_readings, readings)   # DB sync di thread, sesi sendiri
    broker.publish("sensor.tick", readings)
```
- Hindari: menjalankan lebih dari 1 worker (`fastapi run --workers N`), karena setiap proses akan punya scheduler sendiri dan job berjalan ganda. FAQ resmi soal berbagi job store antarproses: "Short answer: You can't." https://apscheduler.readthedocs.io/en/3.x/faq.html
- Lakukan: set `SCHEDULER_ENABLED=false` di test, karena `with TestClient(app)` ikut menjalankan lifespan.

## 9. SSE (update live)

```python
@router.get("/stream", response_class=EventSourceResponse)
async def stream() -> AsyncIterable[ServerSentEvent]:
    q = broker.subscribe()                      # asyncio.Queue(maxsize=100) per klien
    try:
        yield ServerSentEvent(data=await asyncio.to_thread(load_snapshot), event="snapshot", retry=3000)
        while True:
            ev = await q.get()
            yield ServerSentEvent(data=ev.payload, event=ev.type, id=str(ev.seq))
    finally:
        broker.unsubscribe(q)
```
- FastAPI bawaan otomatis mengirim komentar "keep alive" `ping` setiap 15 detik saat stream sepi, dan memasang header `Cache-Control: no-cache` serta `X-Accel-Buffering: no`. Payload dikirim sebagai JSON; `raw_data` hanya untuk non-JSON. https://fastapi.tiangolo.com/tutorial/server-sent-events/
- Reconnect: `EventSource` di browser otomatis reconnect, `retry` mengatur jedanya (ms), dan header `Last-Event-ID` ikut dikirim bila ada `id`. Respons HTTP 204 menghentikan reconnect. Respons non-200 atau content-type yang salah membuat browser **tidak** reconnect, jadi frontend perlu retry manual saat `readyState === CLOSED`. Spec juga menyarankan komentar tiap ±15 detik untuk proxy lama. https://html.spec.whatwg.org/multipage/server-sent-events.html
- Keputusan: setiap kali klien (re)connect, kirim **snapshot penuh** dulu, baru delta. Dengan begitu `Last-Event-ID` tidak perlu dipakai untuk replay. Nama event: `snapshot`, `sensor.tick`, `schedule.updated`, `alert`.
- Broker: `set[asyncio.Queue]` di memori. `publish` memakai `put_nowait`, dan antrean yang penuh dibuang. (ponytail: broker in-process hanya bekerja untuk 1 worker. Kalau nanti multi-worker, ganti ke Postgres LISTEN/NOTIFY.)
- Hindari: query DB sync langsung di dalam generator `async def`, karena memblokir loop dan semua stream ikut macet.

## 10. Testing

- `tests/conftest.py`:
  - Di awal file, `os.environ["SCHEDULER_ENABLED"] = "false"` dan arahkan `DATABASE_URL` ke DB `lactiq_test` (Postgres asli, bukan SQLite).
  - Fixture session-scope menjalankan `alembic.command.upgrade(Config("alembic.ini"), "head")` sekali, sehingga migrasi ikut teruji.
  - Fixture `db` per test: `conn = engine.connect(); conn.begin(); Session(bind=conn, join_transaction_mode="create_savepoint")`, lalu rollback di teardown. https://docs.sqlalchemy.org/en/21/orm/session_transaction.html
  - `def _s(): yield db` lalu `app.dependency_overrides[get_session] = _s`, reset dengan `app.dependency_overrides = {}`. https://fastapi.tiangolo.com/advanced/testing-dependencies/
  - Fixture `client`: `with TestClient(app) as c: yield c`, yang menjalankan lifespan. https://fastapi.tiangolo.com/advanced/testing-events/
- Test async (broker/SSE): `@pytest.mark.anyio` dan `AsyncClient(transport=ASGITransport(app=app), base_url="http://test")`. AsyncClient **tidak** menjalankan lifespan. Logika broker dites langsung, bukan lewat stream tak berujung. https://fastapi.tiangolo.com/advanced/async-tests/
- Solver: kasus kecil (2–4 order), `num_workers=1`, batas waktu 5 detik, `assert status == OPTIMAL`. Yang di-assert adalah **properti**, bukan jadwal persis:
  - produk sama berurutan → tanpa CIP;
  - produk beda → jeda ≥ CIP;
  - F1/F2 dengan produk beda tidak overlap;
  - tenggat mustahil → `late > 0` dan tetap feasible;
  - order beku tidak bergeser.
- Fixture memakai `yield` (teardown setelah `yield`) dan dibagi lewat `conftest.py`. https://docs.pytest.org/en/stable/how-to/fixtures.html

## 11. Tooling (`pyproject.toml`)

```toml
[tool.ruff]
line-length = 100
target-version = "py312"
[tool.ruff.lint]
select = ["E", "F", "UP", "B", "SIM", "I", "ASYNC", "FAST"]   # ASYNC: panggilan blocking di async; FAST: aturan FastAPI

[tool.mypy]
strict = true
plugins = ["pydantic.mypy"]
[tool.pydantic-mypy]
init_forbid_extra = true
init_typed = true
warn_required_dynamic_aliases = true
[[tool.mypy.overrides]]                 # hanya kalau mypy melapor stub hilang
module = ["ortools.*", "apscheduler.*"]
ignore_missing_imports = true

[tool.pytest]                           # tabel native, pytest ≥9.0
testpaths = ["tests"]
pythonpath = ["."]                      # app/ tidak di-install (--no-package)
addopts = ["-ra", "-q"]
```
- Ruff: lebih baik pakai `select` daripada `extend-select` agar daftar aturan eksplisit, dan mulai dari set kecil. https://docs.astral.sh/ruff/linter/ · https://docs.astral.sh/ruff/configuration/ · https://docs.astral.sh/ruff/rules/
- mypy: daftar flag yang dinyalakan `strict` "may change over time". Override per modul ditulis di `[[tool.mypy.overrides]]`. https://mypy.readthedocs.io/en/stable/config_file.html · plugin Pydantic: https://pydantic.dev/docs/validation/latest/integrations/dev-tools/mypy/
- Plugin mypy SQLAlchemy **jangan dipakai**: sudah deprecated sejak 2.0 dan dijadwalkan dihapus di 2.1. Anotasi `Mapped[...]` sudah cukup dipahami mypy. https://docs.sqlalchemy.org/en/20/orm/extensions/mypy.html
- pre-commit (opsional): `repo: https://github.com/astral-sh/ruff-pre-commit`, `rev: v0.17.6`, hooks `ruff-check` (`args: [--fix]`) dan `ruff-format`. mypy dijalankan di CI (`uv run mypy app`), bukan di pre-commit. https://github.com/astral-sh/ruff-pre-commit
- CI minimal: `uv sync --locked && uv run ruff check && uv run ruff format --check && uv run mypy app && uv run pytest`.

## 12. Belum terverifikasi

- Apakah wheel `ortools`/`apscheduler` 3.x membawa `py.typed`. Karena itu override mypy di atas bersifat jaga-jaga.
- Apakah interval ping SSE bawaan FastAPI (15 detik) bisa diubah. Docs tidak menyebutnya.
- SSE lewat proxy dev Vite (`server.proxy`) sebagai pengganti CORS di dev belum diuji.
- Determinisme CP-SAT dengan `num_workers=1` belum dicek. Karena itu test meng-assert properti, bukan jadwal persis.
