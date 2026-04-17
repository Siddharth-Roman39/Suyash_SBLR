from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Any, Optional
from app.services.regime_service import detect_regimes

router = APIRouter(prefix="/regime", tags=["Regime"])


class OHLCVData(BaseModel):
    time: Any
    open: float
    high: float
    low: float
    close: float
    volume: Optional[float] = None


class RegimeRequest(BaseModel):
    data: List[OHLCVData]


@router.post("/analyze")
def analyze_regime(req: RegimeRequest):
    """
    POST /regime/analyze
    Body: { "data": [ { time, open, high, low, close, volume? }, ... ] }
    Returns: { "regimes": [ { time, trend, volatility }, ... ] }
    """
    try:
        raw_data = [item.dict() for item in req.data]
        regimes = detect_regimes(raw_data)
        return {"regimes": regimes}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
