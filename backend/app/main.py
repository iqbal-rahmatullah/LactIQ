from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routers import (
    health,
    master,
    neraca,
    plans,
    schedule,
    schedules,
    tankers,
    trace,
    trucks,
)
from app.core.config import get_settings
from app.core.errors import Conflict, ImportFailed, Invalid, NotFound


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    # Startup: nanti jalankan APScheduler (simulasi sensor) di sini.
    yield
    # Shutdown: hentikan scheduler, engine.dispose().


settings = get_settings()
app = FastAPI(
    title="LactIQ API",
    lifespan=lifespan,
    openapi_url="/api/openapi.json",
    docs_url="/api/docs",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(health.router, prefix="/api")
app.include_router(trucks.router, prefix="/api")
app.include_router(plans.router, prefix="/api")
app.include_router(tankers.router, prefix="/api")
app.include_router(master.router, prefix="/api")
app.include_router(schedules.router, prefix="/api")
app.include_router(neraca.router, prefix="/api")
app.include_router(trace.router, prefix="/api")
app.include_router(schedule.router, prefix="/api")


@app.exception_handler(ImportFailed)
def import_failed(_: Request, exc: ImportFailed) -> JSONResponse:
    rows = [r.model_dump() for r in exc.rows]
    return JSONResponse(status_code=422, content={"detail": exc.detail, "baris": rows})


@app.exception_handler(NotFound)
def not_found(_: Request, exc: NotFound) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": str(exc)})


@app.exception_handler(Conflict)
def conflict(_: Request, exc: Conflict) -> JSONResponse:
    return JSONResponse(status_code=409, content={"detail": str(exc)})


@app.exception_handler(Invalid)
def invalid(_: Request, exc: Invalid) -> JSONResponse:
    return JSONResponse(status_code=422, content={"detail": str(exc)})
