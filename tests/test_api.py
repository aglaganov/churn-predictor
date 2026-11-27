from fastapi.testclient import TestClient
from api.main import app

SAMPLE = {
    "gender": "Female", "SeniorCitizen": 0, "Partner": "No", "Dependents": "No",
    "tenure": 2, "PhoneService": "Yes", "MultipleLines": "No",
    "InternetService": "Fiber optic", "OnlineSecurity": "No", "OnlineBackup": "No",
    "DeviceProtection": "No", "TechSupport": "No", "StreamingTV": "Yes",
    "StreamingMovies": "Yes", "Contract": "Month-to-month", "PaperlessBilling": "Yes",
    "PaymentMethod": "Electronic check", "MonthlyCharges": 95.5, "TotalCharges": 190.0
}

def test_predict_returns_probability():
    with TestClient(app) as client:          # `with` triggers the startup that loads the model
        r = client.post("/predict", json=SAMPLE)
        assert r.status_code == 200
        body = r.json()
        assert 0 <= body["churn_probability"] <= 1
        assert body["risk"] in {"Low", "Medium", "High"}

def test_rejects_bad_input():
    with TestClient(app) as client:
        r = client.post("/predict", json={**SAMPLE, "Contract": "Weekly"})
        assert r.status_code == 422