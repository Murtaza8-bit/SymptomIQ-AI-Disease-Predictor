from flask import Flask, render_template, request, jsonify
import pandas as pd
import numpy as np
from sklearn.preprocessing import LabelEncoder
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import GaussianNB
from sklearn.tree import DecisionTreeClassifier
from sklearn.neighbors import KNeighborsClassifier
from sklearn.metrics import accuracy_score
import warnings

# Suppress sklearn warnings for cleaner terminal output
warnings.filterwarnings("ignore", category=UserWarning)

app = Flask(__name__)

# ── Step 1: Load Dataset ──────────────────────────────────
df = pd.read_csv("data/dataset.csv")
df.columns = df.columns.str.strip()

# ── Step 2: Get all unique symptoms ──────────────────────
symptom_cols = [col for col in df.columns if col != "Disease"]

all_symptoms = []
for col in symptom_cols:
    for val in df[col].dropna():
        val = str(val).strip()
        if val != "0" and val != "":
            if val not in all_symptoms:
                all_symptoms.append(val)

all_symptoms = sorted(all_symptoms)

# ── Step 3: Build binary feature matrix ──────────────────
rows = []
for i in range(len(df)):
    row = df.iloc[i]
    present_symptoms = []
    for col in symptom_cols:
        val = str(row[col]).strip()
        if val != "0" and val != "nan" and val != "":
            present_symptoms.append(val)
    feature_row = []
    for sym in all_symptoms:
        if sym in present_symptoms:
            feature_row.append(1)
        else:
            feature_row.append(0)
    rows.append(feature_row)

X = pd.DataFrame(rows, columns=all_symptoms)

# ── Step 4: Encode labels ─────────────────────────────────
y = df["Disease"].str.strip()
le = LabelEncoder()
y_encoded = le.fit_transform(y)

# ── Step 5: Train models ──────────────────────────────────
X_train, X_test, y_train, y_test = train_test_split(
    X, y_encoded, test_size=0.2, random_state=42
)

nb_model  = GaussianNB()
dt_model  = DecisionTreeClassifier(random_state=42)
knn_model = KNeighborsClassifier(n_neighbors=5)

nb_model.fit(X_train, y_train)
dt_model.fit(X_train, y_train)
knn_model.fit(X_train, y_train)

nb_acc  = round(accuracy_score(y_test, nb_model.predict(X_test)) * 100, 2)
dt_acc  = round(accuracy_score(y_test, dt_model.predict(X_test)) * 100, 2)
knn_acc = round(accuracy_score(y_test, knn_model.predict(X_test)) * 100, 2)

# ── Load precautions & descriptions ──────────────────────
precautions_df = pd.read_csv("data/symptom_precaution.csv")
description_df = pd.read_csv("data/symptom_Description.csv")

# ── Flask Routes ──────────────────────────────────────────
@app.route("/")
def index():
    return render_template("index.html", symptoms=all_symptoms)

@app.route("/predict", methods=["POST"])
def predict():
    data = request.get_json()
    selected_symptoms = data.get("symptoms", [])

    if not selected_symptoms:
        return jsonify({"error": "No symptoms selected"})

    # ── 1. Build the input feature array for the ML model ──
    input_vector = np.zeros(len(all_symptoms))
    for sym in selected_symptoms:
        if sym in all_symptoms:
            index = all_symptoms.index(sym)
            input_vector[index] = 1

    # Convert to DataFrame to match training data structure and avoid sklearn warnings
    input_df = pd.DataFrame([input_vector], columns=all_symptoms)

    # ── 2. Get Machine Learning Probabilities ───
    nb_probs  = nb_model.predict_proba(input_df)[0]
    dt_probs  = dt_model.predict_proba(input_df)[0]
    knn_probs = knn_model.predict_proba(input_df)[0]
    
    # Average the probabilities across the 3 models
    probabilities = (nb_probs + dt_probs + knn_probs) / 3
    
    # le.classes_ contains the actual disease names in the exact order
    disease_classes = le.classes_

    # ── 3. Format and Sort Results ─────────────────────────
    results = []
    for i, prob in enumerate(probabilities):
        match_pct = round(prob * 100, 1)
        if match_pct > 0: # Only include diseases with > 0% probability
            results.append({
                "disease": disease_classes[i],
                "match": match_pct})

    # Sort by probability descending and take top 5
    results = sorted(results, key=lambda x: x["match"], reverse=True)
    top5 = results[:5]

    # ── EDGE CASE: No Confident Match Found ────────────────
    if not top5:
        return jsonify({
            "top5"        : [],
            "top_disease" : "Unknown",
            "description" : "The selected symptoms did not yield a confident prediction across our AI models. Please monitor your symptoms closely.",
            "precautions" : ["Consult a medical professional for an accurate diagnosis.", "Rest and stay hydrated."]
        })

    # ── 4. Get details for top disease ─────────────────────
    top_disease = top5[0]["disease"]

    description = ""
    desc_row = description_df[description_df["Disease"].str.strip() == top_disease]
    if not desc_row.empty:
        description = desc_row.iloc[0]["Description"]

    precautions = []
    prec_row = precautions_df[precautions_df["Disease"].str.strip() == top_disease]
    if not prec_row.empty:
        for col in prec_row.columns:
            if "Precaution" in col:
                val = prec_row.iloc[0][col]
                if pd.notna(val):
                    precautions.append(val)

    return jsonify({
        "top5"        : top5,
        "top_disease" : top_disease,
        "description" : description,
        "precautions" : precautions,
    })

if __name__ == "__main__":
    app.run(debug=True)