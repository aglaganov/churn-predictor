type SelectField = {
    name: string;
    label: string;
    group: "Account" | "Services" | "Billing";
    options: readonly (string | number)[];
    default: string | number;
};

type NumberField = {
    name: string;
    label: string;
    group: "Account" | "Services" | "Billing";
    type: "number";
    min?: number;
    max?: number;
    default: number;
};

export type Field = SelectField | NumberField;

const YN = ["Yes", "No"] as const;
const ADDON = ["Yes", "No", "No internet service"] as const;

export const FIELDS: Field[] = [
    // Account
    { name: "gender", label: "Gender", group: "Account", options: ["Male", "Female"], default: "Female" },
    { name: "SeniorCitizen", label: "Senior citizen", group: "Account", options: [0, 1], default: 0 },
    { name: "Partner", label: "Has partner", group: "Account", options: YN, default: "No" },
    { name: "Dependents", label: "Has dependents", group: "Account", options: YN, default: "No" },
    { name: "tenure", label: "Tenure (months)", group: "Account", type: "number", min: 0, max: 100, default: 12 },

    // Services
    { name: "PhoneService", label: "Phone service", group: "Services", options: YN, default: "Yes" },
    { name: "MultipleLines", label: "Multiple lines", group: "Services", options: ["Yes", "No", "No phone service"], default: "No" },
    { name: "InternetService", label: "Internet", group: "Services", options: ["DSL", "Fiber optic", "No"], default: "Fiber optic" },
    { name: "OnlineSecurity", label: "Online security", group: "Services", options: ADDON, default: "No" },
    { name: "OnlineBackup", label: "Online backup", group: "Services", options: ADDON, default: "No" },
    { name: "DeviceProtection", label: "Device protection", group: "Services", options: ADDON, default: "No" },
    { name: "TechSupport", label: "Tech support", group: "Services", options: ADDON, default: "No" },
    { name: "StreamingTV", label: "Streaming TV", group: "Services", options: ADDON, default: "No" },
    { name: "StreamingMovies", label: "Streaming movies", group: "Services", options: ADDON, default: "No" },

    // Billing
    { name: "Contract", label: "Contract", group: "Billing", options: ["Month-to-month", "One year", "Two year"], default: "Month-to-month" },
    { name: "PaperlessBilling", label: "Paperless billing", group: "Billing", options: YN, default: "Yes" },
    {
        name: "PaymentMethod",
        label: "Payment method",
        group: "Billing",
        options: ["Electronic check", "Mailed check", "Bank transfer (automatic)", "Credit card (automatic)"],
        default: "Electronic check",
    },
    { name: "MonthlyCharges", label: "Monthly charges ($)", group: "Billing", type: "number", min: 0, default: 70 },
    { name: "TotalCharges", label: "Total charges ($)", group: "Billing", type: "number", min: 0, default: 840 },
];

// Initial form state, e.g. useState(DEFAULT_CUSTOMER)
export const DEFAULT_CUSTOMER: Record<string, string | number> = Object.fromEntries(
    FIELDS.map((f) => [f.name, f.default]),
);