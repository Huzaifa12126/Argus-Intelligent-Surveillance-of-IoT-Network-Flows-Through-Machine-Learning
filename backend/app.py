"""Saved results plus inference and Tree SHAP using a separately exported model."""
import json
from pathlib import Path

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import Any
from backend import ml

app = FastAPI(title="Argus results API", version="1.0.0")
RESULTS = Path(__file__).resolve().parents[1] / "MBGWO-IDS-Intrusion-Detection-for-IoT-Networks-main/frontend/public/artifacts/results.json"


def results():
    try:
        return json.loads(RESULTS.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise HTTPException(503, "Saved notebook results unavailable. Run the frontend export script.") from exc


@app.get("/health")
def health():
    return {"status": "ok", "service": "argus", "mode": "saved-model-and-results", "prediction_available": ml.BUNDLE.exists() and ml.META.exists(), "explanation_method": "SHAP TreeExplainer"}


@app.get("/metrics")
def metrics():
    data = results()
    return {"source": data["source"], "task": data["task"], "averaging": "weighted", "models": data["models"]}


@app.get("/cleaning")
def cleaning():
    data = results()
    return {"source": data["source"], "rows_dropped_missing": data["dataset"]["missingRowsDropped"], "dropped_columns": data["dropped"], "features": data["features"], "scaler": "MinMaxScaler", "scaler_fit": "before train/test split"}


@app.get("/eda")
def eda():
    data = results()
    return {"source": data["source"], "dataset": data["dataset"], "features": data["features"]}


@app.get("/features")
def features():
    data = results()
    return {key: data[key] for key in ("source", "features", "selected", "convergence", "parameters")}


def service():
    if not ml.BUNDLE.exists() or not ml.META.exists():
        raise HTTPException(503, "Trained model unavailable. Run the separate training/export adapter. No inference was performed.")
    try:
        return ml.predictor()
    except (ImportError, OSError, ValueError) as exc:
        raise HTTPException(503, "The saved model could not be loaded. Check the ML dependencies and retrain the export if versions changed.") from exc


class PredictionRequest(BaseModel):
    records: list[dict[str, Any]] = Field(min_length=1, max_length=1000)


class ExplanationRequest(BaseModel):
    record: dict[str, Any]


@app.get("/model")
def model():
    if not ml.META.exists():
        raise HTTPException(503, "No exported model metadata found.")
    return ml.model_metadata()


@app.post("/predict")
def predict(request: PredictionRequest):
    try:
        return {"model": ml.model_metadata() if ml.META.exists() else None, "predictions": service().predict(request.records),
                "note": "Only the submitted rows were analyzed. Confidence is an uncalibrated model probability."}
    except ml.InputError as exc:
        raise HTTPException(422, str(exc)) from exc


@app.post("/explain")
def explain(request: ExplanationRequest):
    try:
        return service().explain(request.record)
    except ml.InputError as exc:
        raise HTTPException(422, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(500, "SHAP verification failed. No unverified feature attributions were returned.") from exc
