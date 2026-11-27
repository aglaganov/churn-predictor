// frontend/src/App.tsx
import { useEffect, useRef, useState } from "react";
import { FIELDS, DEFAULT_CUSTOMER, type Field } from "./fields";
import "./App.css";

type Customer = Record<string, string | number>;
type Risk = "Low" | "Medium" | "High";
type Prediction = { churn_probability: number; risk: Risk };

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000";
const DEBOUNCE_MS = 1000; // wait this long after the last change before calling the API

async function predict(customer: Customer, signal: AbortSignal): Promise<Prediction> {
  const res = await fetch(`${API_URL}/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(customer),
    signal,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail?.[0]?.msg ?? `Request failed (${res.status})`);
  }
  return res.json();
}

// A number field the user has cleared is "", so don't send until it's filled in again
const isComplete = (c: Customer) => FIELDS.every((f) => c[f.name] !== "");

const GROUPS = ["Account", "Services", "Billing"] as const;

const PRESETS: Record<string, Partial<Customer>> = {
  "New fiber customer": {
    tenure: 2, InternetService: "Fiber optic", Contract: "Month-to-month",
    PaymentMethod: "Electronic check", StreamingTV: "Yes", StreamingMovies: "Yes",
    MonthlyCharges: 95.5, TotalCharges: 190,
  },
  "Loyal two-year customer": {
    tenure: 60, Partner: "Yes", InternetService: "DSL", OnlineSecurity: "Yes",
    TechSupport: "Yes", Contract: "Two year", PaymentMethod: "Bank transfer (automatic)",
    PaperlessBilling: "No", MonthlyCharges: 55, TotalCharges: 3300,
  },
};

const RISK_MESSAGE: Record<Risk, string> = {
  Low: "No action needed.",
  Medium: "Worth a check-in.",
  High: "Consider a retention offer.",
};

// Smoothly moves from the previous value to the new one (respects "reduce motion")
function useAnimatedNumber(value: number, duration = 600) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value); // what's on screen right now, even mid-animation

  useEffect(() => {
    const from = shownRef.current;
    const to = value;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (from === to || reduceMotion) {
      shownRef.current = to;
      setShown(to);
      return;
    }
    const start = performance.now();
    const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const current = from + (to - from) * easeOutCubic(t);
      shownRef.current = current;
      setShown(current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame); // a newer value continues from where we are
  }, [value, duration]);

  return shown;
}

// Circular gauge: the ring fills to the churn probability
const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function RiskGauge({ result, dimmed, placeholder }: {
  result: Prediction | null;
  dimmed: boolean;
  placeholder: string;
}) {
  const percent = useAnimatedNumber(result ? result.churn_probability * 100 : 0);
  const riskClass = result ? `risk-${result.risk.toLowerCase()}` : "placeholder";

  return (
      <div className={`gauge ${riskClass}${dimmed ? " updating" : ""}`}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle className="track" cx="60" cy="60" r={RADIUS} />
          <circle
              className="arc"
              cx="60"
              cy="60"
              r={RADIUS}
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - percent / 100)}
          />
        </svg>
        <div className="gauge-center">
          {result ? (
              <>
                <span className="gauge-percent">{Math.round(percent)}%</span>
                <span className="gauge-label">{result.risk} risk</span>
              </>
          ) : (
              <span className="gauge-label">{placeholder}</span>
          )}
        </div>
      </div>
  );
}

export default function App() {
  const [customer, setCustomer] = useState<Customer>(DEFAULT_CUSTOMER);
  const [result, setResult] = useState<Prediction | null>(null);
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Re-predict whenever the customer changes (debounced; stale requests are cancelled)
  useEffect(() => {
    if (!isComplete(customer)) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      const slowTimer = setTimeout(() => setSlow(true), 3000); // free-tier API may be asleep
      try {
        setResult(await predict(customer, controller.signal));
      } catch (err) {
        if (controller.signal.aborted) return; // a newer change replaced this request
        setError(err instanceof Error ? err.message : "Something went wrong");
      } finally {
        clearTimeout(slowTimer);
        if (!controller.signal.aborted) {
          setLoading(false);
          setSlow(false);
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [customer]);

  function update(field: Field, raw: string) {
    const numeric = "type" in field || typeof field.default === "number";
    setCustomer((c) => ({ ...c, [field.name]: numeric && raw !== "" ? Number(raw) : raw }));
  }

  function applyPreset(name: string) {
    setCustomer({ ...DEFAULT_CUSTOMER, ...PRESETS[name] } as Customer);
  }

  const status = error ?? (loading ? (slow ? "Waking up the server…" : "Updating…") : "");

  return (
      <main className="app">
        <header className="header">
          <div className="intro">
            <h1>Churn Predictor</h1>
            <p>Change any detail and the churn risk updates automatically.</p>
            <div className="presets">
              <span>Try an example:</span>
              {Object.keys(PRESETS).map((name) => (
                  <button key={name} type="button" onClick={() => applyPreset(name)}>
                    {name}
                  </button>
              ))}
            </div>
          </div>

          <div className="prediction" aria-live="polite">
            <RiskGauge
                result={result}
                dimmed={loading && result !== null}
                placeholder={error ? "No result" : slow ? "Waking up…" : "Calculating…"}
            />
            <p className="prediction-message">{result ? RISK_MESSAGE[result.risk] : ""}</p>
            <p className={`prediction-status${error ? " error" : ""}`}>{status}</p>
          </div>
        </header>

        <div className="groups">
          {GROUPS.map((group) => (
              <fieldset key={group}>
                <legend>{group}</legend>
                {FIELDS.filter((f) => f.group === group).map((f) => (
                    <label key={f.name}>
                      <span>{f.label}</span>
                      {"options" in f ? (
                          <select value={String(customer[f.name])} onChange={(e) => update(f, e.target.value)}>
                            {f.options.map((o) => (
                                <option key={String(o)} value={String(o)}>
                                  {f.name === "SeniorCitizen" ? (o === 1 ? "Yes" : "No") : o}
                                </option>
                            ))}
                          </select>
                      ) : (
                          <input
                              type="number"
                              step="any"
                              min={f.min}
                              max={f.max}
                              value={customer[f.name]}
                              onChange={(e) => update(f, e.target.value)}
                          />
                      )}
                    </label>
                ))}
              </fieldset>
          ))}
        </div>
      </main>
  );
}
