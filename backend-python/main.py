from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes.backtest_routes import router as backtest_router
from app.routes.regime_routes import router as regime_router
from app.routes.pipeline_routes import router as pipeline_router

app = FastAPI(title="Regime-Aware Backtesting & Analytics Engine API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def root():
    return {"message": "Systematic Regime-Aware Engine active ✅. Awaiting JSON payloads."}

# Mount modular routers
app.include_router(backtest_router)
app.include_router(regime_router)
app.include_router(pipeline_router)
