from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
from app.services.backtest_service import run_backtest
from app.services.regime_service import detect_regimes

router = APIRouter(prefix="/backtest", tags=["Backtest"])

class OHLCVData(BaseModel):
    time: Any
    open: float
    high: float
    low: float
    close: float
    volume: Optional[float] = None

class BacktestRequest(BaseModel):
    strategy: str
    data: List[OHLCVData]
    parameters: Optional[Dict[str, Any]] = {}

@router.post("/run")
def execute_backtest(req: BacktestRequest):
    try:
        # Convert Pydantic list back to dict list for pandas
        raw_data = [item.dict() for item in req.data]
        
        # Core backtest calculation
        response = run_backtest(req.strategy, raw_data, req.parameters)
        
        # Optional Integration: Include regime tags in the response!
        # The prompt asked "Modify backtest output to include regime tags"
        regimes = detect_regimes(raw_data)
        response["regimes"] = regimes
        
        return response
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
