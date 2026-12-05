# Churn Predictor

Predict which telecom customers are likely to leave, and see the risk instantly in a web app.

A Python machine-learning model trained on 7,000 sample telecom customer records, served through a FastAPI REST API, with a React front end. Change a customer's details and the churn probability updates live.

**Live demo:** [churn-predictor-flax-xi.vercel.app](https://churn-predictor-flax-xi.vercel.app) · **API docs:** [churn-api-6qhd.onrender.com/docs](https://churn-api-6qhd.onrender.com/docs)

> The API runs on Render's free tier, which goes to sleep after inactivity. The first prediction may take 30–50 seconds while it wakes up; the app shows "Waking up the server…" while it waits.

![Screenshot of the app](docs/screenshot.png)

---

## The problem

Keeping a customer is much cheaper than winning a new one. If a company knows **who is likely to leave**, it can reach out first with a discount, a better plan, or a support call. This project turns historical customer data into a model that scores each customer's churn risk, and makes that score usable through an API and a simple UI.

## The data

[IBM Telco Customer Churn](https://www.kaggle.com/datasets/blastchar/telco-customer-churn) (Kaggle)

- **7,043 customers**, **19 input features**, 1 target (`Churn`: Yes/No)
- Features cover demographics (senior citizen, partner, dependents), services (phone, internet type, online security, streaming, tech support), and account details (tenure, contract type, payment method, monthly and total charges)
- **26.5% of customers churned**, so the classes are imbalanced

**Cleaning:** `TotalCharges` had 11 blank values, all for brand-new customers with `tenure = 0` who hadn't been billed yet. I filled them with `0` rather than dropping them, because real new customers will reach the API with zero tenure too.

**What the data shows:**

- Month-to-month contracts churn far more than one- or two-year contracts
- Most churn happens in the first months of tenure
- Fiber optic customers and electronic-check payers churn more often

![Churn rate by contract type](docs/contract.png)

## Approach

1. **Train/test split:** 80/20, stratified on `Churn` so both sets keep the 26.5% churn rate. The test set was never used for training or tuning. Hyperparameters and the final model were chosen with cross-validation on the training set. I did check test scores a few times while experimenting, including for the untuned models and the class-weighted variant, so the reported test numbers may be slightly optimistic.
2. **Preprocessing:** `StandardScaler` for numeric columns, `OneHotEncoder` for categorical columns, combined in a `ColumnTransformer`.
3. **One scikit-learn `Pipeline`:** preprocessing and model are bundled into a single object. This prevents data leakage, since the scaler learns only from training data, and guarantees the API transforms requests exactly as in training.
4. **Model comparison:** logistic regression (baseline), random forest, and gradient boosting, compared with 5-fold cross-validation on the training set.
5. **Imbalance handling:** `class_weight="balanced"`, so the model doesn't just predict "stays" for everyone.
6. **Tuning:** `GridSearchCV` over each model's key hyperparameters.

### Why not accuracy?

A model that always predicts "stays" is **74% accurate and catches zero churners**. So I evaluated with **ROC-AUC** (how well the model ranks churners above non-churners) and **recall** (what share of real churners it catches). For churn, a missed churner costs a customer, while a false alarm usually costs only a discount, so recall matters most.

## Results

**Cross-validation (5-fold, training set), after tuning:**

| Model | Best hyperparameters | CV ROC-AUC |
| --- | --- | --- |
| Logistic regression | `C=10`, balanced | 0.846 |
| Random forest | 200 trees, `min_samples_leaf=10`, balanced | 0.849 |
| Gradient boosting | 200 trees, `learning_rate=0.05`, `max_depth=2` | 0.849 |

**Shipped model on the held-out test set (1,409 customers, 374 of whom churned):**

| Model | Accuracy | Precision (churn) | Recall (churn) | F1 (churn) | ROC-AUC |
| --- | --- | --- | --- | --- | --- |
| Logistic regression | 0.740 | 0.506 | **0.783** | 0.615 | 0.841 |

**What this means:** the model catches **78% of customers who actually leave**. That's 293 of 374, compared with 0 for the "always predicts stays" baseline. About half of the customers it flags do churn (precision 0.51), which is the expected trade-off from class balancing: a false alarm costs a retention offer, while a missed churner costs a customer. The test ROC-AUC of 0.841 is close to the cross-validation score of 0.846, so the model generalizes well to new data and isn't overfitting. Accuracy, at 74%, is no better than the baseline, which is exactly why it wasn't the target metric.

**Model choice:** all three models scored within 0.003 ROC-AUC of each other, which is smaller than the fold-to-fold variation. Since the more complex tree ensembles didn't meaningfully beat the baseline, I shipped **logistic regression** (`C=10`, `class_weight="balanced"`): it's the fastest, the easiest to explain, and its coefficients show directly which factors raise or lower churn risk.

## Architecture

```
data/telco_churn.csv
        │
        ▼
   train.py  ──►  model.joblib  (preprocessing + model in one Pipeline)
                        │
                        ▼
              FastAPI  POST /predict  ◄──  React (Vite) live form
                        │
                        ▼
        { "churn_probability": 0.72, "risk": "High" }
```

- **API:** FastAPI with Pydantic validation, so invalid inputs return a clear `422` error. It has auto-generated OpenAPI docs at `/docs`, a `/health` endpoint, and loads the model once at startup. CORS is limited to the origins listed in the `ALLOWED_ORIGINS` environment variable; stray spaces, quotes and trailing slashes in that list are ignored, and the API logs the final list when it starts.
- **Front end:** React + TypeScript (Vite). There's no submit button: the prediction updates automatically 1 second after you stop editing. Out-of-date requests are cancelled, so an older answer never overwrites a newer one. The result shows as a circular gauge in the header that fills to the churn probability, colored green, amber or red by risk level, and animates smoothly between values. The header stays visible while you scroll. One-click example customers fill the form. The layout doesn't shift while results load, has three columns on desktop and one below 900px, and respects "reduce motion" settings.
- **Risk levels:** Low (< 30%), Medium (30–60%), High (≥ 60%)
- **Deployment:** the API is on **Render** (free web service), and the front end is on **Vercel**. Both redeploy automatically on every push to `main`.

### Deployment settings

| | Render (API) | Vercel (front end) |
| --- | --- | --- |
| Root directory | repo root | `frontend` |
| Build | `pip install -r requirements.txt` | auto-detected (Vite) |
| Start | `uvicorn api.main:app --host 0.0.0.0 --port $PORT` | — |
| Environment variables | `PYTHON_VERSION` (your exact local Python version, e.g. `3.12.x`), `ALLOWED_ORIGINS=http://localhost:5173,https://churn-predictor-flax-xi.vercel.app` | `VITE_API_URL=https://churn-api-6qhd.onrender.com` |

`VITE_API_URL` is built into the front end when it's built, so changing it means redeploying on Vercel. `requirements.txt` lists only the server's runtime packages, pinned to exact versions. In particular, the scikit-learn and NumPy versions match the ones that saved `model.joblib`. Notebook and test tools are in `requirements-dev.txt`.

## Run it locally

**Requirements:** Python 3.12, Node.js 18+

```bash
git clone https://github.com/aglaganov/churn-predictor.git
cd churn-predictor

python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
python train.py
uvicorn api.main:app --reload
```

- Create the virtual environment with Python 3.12 specifically. On macOS, plain `python3` may be an older system version. Install 3.12 with `brew install python@3.12` or from python.org. On Windows, activate with `.venv\Scripts\Activate.ps1`.
- `python train.py` trains the model and saves `model.joblib`.
- The API docs are at http://127.0.0.1:8000/docs.

Run the tests (in a terminal where the venv is active):

```bash
python -m pytest -v
```

`pytest.ini` adds the project root to the import path, so the tests can import the `api` package.

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

The app opens at http://localhost:5173. To point it at a deployed API, set `VITE_API_URL` in `frontend/.env`, for example `VITE_API_URL=https://churn-api-6qhd.onrender.com`. The API only accepts requests from origins listed in its `ALLOWED_ORIGINS` environment variable, which defaults to `http://localhost:5173`.

### Example request

```bash
curl -X POST http://127.0.0.1:8000/predict \
  -H "Content-Type: application/json" \
  -d '{
    "gender": "Female", "SeniorCitizen": 0, "Partner": "No", "Dependents": "No",
    "tenure": 2, "PhoneService": "Yes", "MultipleLines": "No",
    "InternetService": "Fiber optic", "OnlineSecurity": "No", "OnlineBackup": "No",
    "DeviceProtection": "No", "TechSupport": "No", "StreamingTV": "Yes",
    "StreamingMovies": "Yes", "Contract": "Month-to-month", "PaperlessBilling": "Yes",
    "PaymentMethod": "Electronic check", "MonthlyCharges": 95.5, "TotalCharges": 190.0
  }'
```

## Project structure

```
churn-predictor/
├── data/telco_churn.csv        # dataset
├── notebooks/01_explore.ipynb  # exploration, model comparison, tuning
├── train.py                    # reproducible training script
├── model.joblib                # trained pipeline
├── api/
│   ├── __init__.py
│   └── main.py                 # FastAPI app
├── tests/
│   └── test_api.py             # API tests
├── frontend/
│   └── src/
│       ├── App.tsx             # live form, gauge, API calls
│       ├── App.css
│       ├── fields.ts           # form config: all 19 fields, defaults, groups
│       └── vite-env.d.ts       # Vite env types (VITE_API_URL)
├── pytest.ini
├── requirements.txt          # API runtime packages (deployed)
└── requirements-dev.txt      # + Jupyter, matplotlib, pytest for local work
```

## What I'd improve next

- **Tune the decision threshold** to business costs, comparing the cost of a retention offer with the value of a lost customer, instead of using the default 0.5
- **Explain individual predictions** with SHAP, so the UI can show *why* a customer is high-risk
- **Try XGBoost or LightGBM** and engineered features, such as charges per month of tenure
- **Batch scoring:** upload a CSV and score every customer at once
- **Monitoring:** track prediction drift as new customer data arrives
- **Docker** for one-command setup and deployment
- **Azure App Service:** a GitHub Actions deployment workflow is already set up. It's paused until the free-tier quota on the Azure subscription allows the app to run.

## Tech stack

Python · pandas · scikit-learn · matplotlib · Jupyter · FastAPI · Pydantic · pytest · React · TypeScript · Vite

---

Built by Roman Aglaganov · [GitHub](https://github.com/aglaganov) · aglaganov@gmail.com
