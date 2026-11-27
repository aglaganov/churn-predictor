from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

import joblib
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field

import os
from fastapi.middleware.cors import CORSMiddleware

MODEL_PATH = Path(__file__).resolve().parent.parent / "model.joblib"
ml = {}

@asynccontextmanager
async def lifespan(app: FastAPI):
    ml["pipe"] = joblib.load(MODEL_PATH)   # load once at startup
    yield
    ml.clear()

app = FastAPI(title="Churn Predictor API", lifespan=lifespan)

YesNo = Literal["Yes", "No"]
AddOn = Literal["Yes", "No", "No internet service"]

class Customer(BaseModel):
    gender: Literal["Male", "Female"]
    SeniorCitizen: Literal[0, 1]
    Partner: YesNo
    Dependents: YesNo
    tenure: int = Field(ge=0, le=100)
    PhoneService: YesNo
    MultipleLines: Literal["Yes", "No", "No phone service"]
    InternetService: Literal["DSL", "Fiber optic", "No"]
    OnlineSecurity: AddOn
    OnlineBackup: AddOn
    DeviceProtection: AddOn
    TechSupport: AddOn
    StreamingTV: AddOn
    StreamingMovies: AddOn
    Contract: Literal["Month-to-month", "One year", "Two year"]
    PaperlessBilling: YesNo
    PaymentMethod: Literal[
        "Electronic check", "Mailed check",
        "Bank transfer (automatic)", "Credit card (automatic)",
    ]
    MonthlyCharges: float = Field(ge=0)
    TotalCharges: float = Field(ge=0)

class Prediction(BaseModel):
    churn_probability: float
    risk: Literal["Low", "Medium", "High"]

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/predict", response_model=Prediction)
def predict(customer: Customer):
    row = pd.DataFrame([customer.model_dump()])     # one-row table, same columns as training
    prob = float(ml["pipe"].predict_proba(row)[0, 1])
    risk = "High" if prob >= 0.6 else "Medium" if prob >= 0.3 else "Low"
    return Prediction(churn_probability=round(prob, 3), risk=risk)

@app.get("/")
def root():
    return {"message": "Churn Predictor API. See /docs"}

origins = [
    o.strip().strip('"').rstrip("/")
    for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
print("CORS allowed origins:", origins, flush=True)