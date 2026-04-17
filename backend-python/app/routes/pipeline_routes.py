from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
from app.services.pipeline_service import execute_validation_pipeline

router = APIRouter(prefix="/pipeline", tags=["Pipeline"])

class OHLCVData(BaseModel):
    time: Any
    open: float
    high: float
    low: float
    close: float
    volume: Optional[float] = None

class PipelineRequest(BaseModel):
    strategy: str
    data: List[OHLCVData]
    parameters: Optional[Dict[str, Any]] = {}

@router.post("/run")
def run_pipeline(req: PipelineRequest):
    try:
        # Convert to standard dict for pandas
        raw_data = [item.dict() for item in req.data]
        
        # Fire orchestration logic
        verdict_results = execute_validation_pipeline(req.strategy, raw_data, req.parameters)
        return verdict_results
    except ValueError as val_e:
        raise HTTPException(status_code=422, detail=str(val_e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
