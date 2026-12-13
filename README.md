# Argus

**Intelligent Surveillance of IoT Network Flows Through Machine Learning**

Argus is a learning platform for understanding how machine learning detects suspicious IoT network traffic. A React dashboard presents the Python pipeline, saved experiment results, interactive graphs, CSV predictions, and SHAP explanations.

The original Python notebook and Streamlit implementation are preserved in `pipeline/`. Starting the website uses saved results and an exported model; it does not retrain the pipeline or start Jupyter.

## What you can explore

- **Pipeline walkthrough:** follow data loading, cleaning, scaling, feature selection, and classification with play, pause, and step controls.
- **Visual Lab:** inspect distributions, scaling, feature correlations, PCA projections, optimizer convergence, ROC curves, confusion matrices, and SHAP importance.
- **Model comparison:** view the original notebook's saved SVM and Random Forest results.
- **Live prediction:** upload compatible network-flow CSV records and classify them as Benign or Attack.
- **SHAP explanations:** see which features increase or decrease the model's Attack probability for an individual flow.
- **Saved Python results:** view a rendered report and download a notebook containing saved outputs without running Jupyter.

## Quick start: view the website

Install Node.js 20 or newer. From the project root, run:

```bash
node server.js
```

Open **http://localhost:3000**. On Windows, you can also double-click `Start-Argus.cmd`.

The built frontend, graphs, reports, and recorded SHAP examples are included. Frontend dependency installation is unnecessary for this mode. Uploaded predictions require the Python setup below.

Stop the server with **Ctrl+C**.

## Enable uploaded predictions and live SHAP

Use Python 3.12 and create the environment from the project root.

**Windows (PowerShell):**

```powershell
py -3.12 -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
node server.js
```

**macOS / Linux:**

```bash
python3.12 -m venv backend/.venv
backend/.venv/bin/python -m pip install -r backend/requirements.txt
node server.js
```

Restart the Node server after installing Python dependencies. It automatically starts the local FastAPI service on port **8000** and proxies requests through `/api/`. Python and JavaScript dependency folders are excluded from Git, so a fresh clone needs this installation for live inference.

## Develop the React frontend

From the project root:

```bash
npm --prefix MBGWO-IDS-Intrusion-Detection-for-IoT-Networks-main/frontend install
npm run dev
```

Open **http://localhost:3000**. This mode enables Vite hot reload while retaining the dataset routes and Python API proxy.

To rebuild the included website:

```bash
npm run build
node server.js
```

## Dataset included

The project uses **NF-ToN-IoT-v2**. The original project references [Kaggle](https://www.kaggle.com/datasets/dhoogla/nftoniotv2); the included sample was downloaded from a [public Hugging Face mirror](https://huggingface.co/datasets/Nora9029/NF-ToN-IoT-v2).

| File | Records | Purpose |
| --- | ---: | --- |
| `data/NF-ToN-IoT-v2.csv` | 150,000 | Combined local sample |
| `data/train.csv` | 120,000 | Training split |
| `data/test.csv` | 30,000 | Held-out test split |
| `data/prediction-practice.csv` | 100 | Additional unlabeled inputs for prediction practice |
| `data/prediction-answers.csv` | 100 | Corresponding labels and provenance for checking predictions |

The 150,000 records are the first valid rows from the mirror's training CSV, followed by the pipeline-equivalent shuffle and stratified 80/20 split with seed 42. This is a bounded prefix sample, not a globally random sample of the full dataset. The practice records come from the mirror's test CSV and were checked for overlap with the included sample.

Source details, class counts, split indices, and file checksums are stored in `data/sample-metadata.json` and `data/split-indices.json`. The full dataset is not included.

## How the model works

1. Load flow records and separate the binary `Label` target.
2. Remove identifiers and the textual `Attack` label, leaving 39 numeric input features.
3. Apply Min-Max scaling and split the sample into training and test sets.
4. Use Modified Binary Grey Wolf Optimization (MBGWO) to select a feature subset. The optimizer uses 10 wolves, 15 iterations, a KNN-based fitness score, and a V-shaped `|tanh(x)|` transfer function.
5. Train and evaluate classifiers. The original notebook compares SVM and Random Forest; the live prediction service uses the exported 100-tree Random Forest.
6. Use Tree SHAP to explain how each selected feature contributes to the Attack probability.

The exported live model selects **15 of 39 features**. On its 30,000-record test split:

| Metric | Result |
| --- | ---: |
| Accuracy | 99.30% |
| Weighted precision | 99.30% |
| Weighted recall | 99.30% |
| Weighted F1 | 99.30% |

These metrics come from `backend/models/model-metadata.json` for model `ad9fe83714bf9bd3`. The dashboard also retains historical notebook results from a different run; those scores and feature selections should be read separately.

## Try your own CSV

Start with `data/prediction-practice.csv` in the **Live Prediction** section. Compare the predictions with `data/prediction-answers.csv`, matching rows in order.

Your CSV must contain all **39 numeric input columns** listed in `backend/models/model-metadata.json`, using the same feature definitions and units as NF-ToN-IoT-v2. Supply raw values; the service applies the saved scaler and selected feature mask. `Label` and `Attack` are not required for prediction. The website analyzes up to the first 100 uploaded records.

A positive SHAP contribution increases the Attack probability; a negative contribution decreases it. Contributions explain the model's output, including cases where the predicted class is Benign.

Accuracy on new data is not guaranteed. Different traffic patterns, feature extraction, or class distributions can reduce performance. The model predicts **Benign or Attack**, not the specific attack subtype. Model probabilities are uncalibrated, and SHAP attribution is not proof of causation.

The original pipeline fits its scaler before the train/test split, and this behavior is preserved. That introduces preprocessing leakage, so the reported evaluation has that methodological limitation.

## Project layout

```text
.
|-- server.js                         # Node website server and API proxy
|-- package.json                      # Start, development, and build commands
|-- Start-Argus.cmd                   # Windows launcher
|-- backend/
|   |-- app.py                        # FastAPI endpoints
|   |-- ml.py                         # Saved-model inference and Tree SHAP
|   |-- requirements.txt              # Python runtime dependencies
|   `-- models/                       # Exported forest and model metadata
|-- data/                             # Samples, splits, answers, provenance
|-- pipeline/                         # Original notebook, GUI, and report
`-- MBGWO-IDS-Intrusion-Detection-for-IoT-Networks-main/
    `-- frontend/
        |-- src/                      # React dashboard
        |-- public/                   # Saved artifacts and Python results
        `-- dist/                     # Built website for node server.js
```

## Troubleshooting

- **Python API unavailable:** install `backend/requirements.txt` into `backend/.venv`, then restart `node server.js`. Recorded examples remain available without the API.
- **Vite or frontend dependencies missing:** run the frontend installation command above before `npm run dev` or `npm run build`.
- **Port 3000 already in use:** open the existing site or stop the previous server before starting another instance.
- **Invalid CSV inputs:** use the practice CSV as a template and check column names, numeric values, missing entries, and units.
