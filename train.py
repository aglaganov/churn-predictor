import joblib
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

NUMERIC = ["tenure", "MonthlyCharges", "TotalCharges", "SeniorCitizen"]

def load_data(path="data/telco_churn.csv"):
    df = pd.read_csv(path)
    df["TotalCharges"] = pd.to_numeric(df["TotalCharges"], errors="coerce").fillna(0)
    df["Churn"] = (df["Churn"] == "Yes").astype(int)
    return df.drop(columns=["Churn", "customerID"]), df["Churn"]

def build_pipeline(categorical):
    prep = ColumnTransformer([
        ("num", StandardScaler(), NUMERIC),
        ("cat", OneHotEncoder(handle_unknown="ignore"), categorical),
    ])
    model = LogisticRegression(C=10, class_weight="balanced", max_iter=1000)
    return Pipeline([("prep", prep), ("model", model)])

if __name__ == "__main__":
    X, y = load_data()
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=42
    )
    categorical = [c for c in X.columns if c not in NUMERIC]
    pipe = build_pipeline(categorical).fit(X_train, y_train)

    print(classification_report(y_test, pipe.predict(X_test), digits=3))
    print("ROC-AUC:", round(roc_auc_score(y_test, pipe.predict_proba(X_test)[:, 1]), 3))

    joblib.dump(pipe, "model.joblib")
    print("Saved model.joblib")