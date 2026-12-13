"""Saved Random Forest inference and actual probability-space Tree SHAP values."""
from functools import lru_cache
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]
BUNDLE = ROOT / "backend/models/random-forest.joblib"
META = ROOT / "backend/models/model-metadata.json"


class InputError(ValueError):
    pass


class Predictor:
    def __init__(self, bundle):
        import shap
        import numpy as np
        self.bundle = bundle
        self.model = bundle["model"]
        self.features = bundle["features"]
        self.mask = bundle["mask"]
        self.selected = [f for f, keep in zip(self.features, self.mask) if keep]
        self.attack_index = list(self.model.classes_).index(1)
        # sklearn RF leaves output probabilities, so its "raw" tree output is
        # already in probability space (unlike XGBoost's raw log-odds output).
        # Path-dependent Tree SHAP uses the model's recorded training path counts.
        self.explainer = shap.TreeExplainer(self.model, feature_perturbation="tree_path_dependent", model_output="raw")
        if self.explainer.model.tree_output != "probability":
            raise ValueError("This explanation adapter expects Random Forest probability leaves.")

    def transform(self, records):
        import numpy as np
        if not records:
            raise InputError("Provide at least one network-flow record.")
        matrix = []
        for i, record in enumerate(records):
            missing = [f for f in self.features if f not in record]
            if missing:
                raise InputError(f"Row {i + 1} is missing required features: {', '.join(missing)}")
            row = []
            for f in self.features:
                value = record[f]
                if value is None or isinstance(value, bool) or str(value).strip() == "":
                    raise InputError(f"Row {i + 1}: {f} must be a finite number.")
                try:
                    value = float(value)
                except (ValueError, TypeError, OverflowError) as exc:
                    raise InputError(f"Row {i + 1}: {f} must be a finite number.") from exc
                if not np.isfinite(value):
                    raise InputError(f"Row {i + 1}: {f} must be a finite number.")
                row.append(value)
            matrix.append(row)
        raw = np.asarray(matrix, dtype=float)
        selected = self.bundle["scaler"].transform(raw)[:, self.mask]
        if not np.isfinite(selected).all():
            raise InputError("Values exceed the numeric range supported by the saved scaler.")
        return raw, selected

    def predict(self, records):
        import numpy as np
        raw, selected = self.transform(records)
        probabilities = self.model.predict_proba(selected)
        labels = self.model.classes_[np.argmax(probabilities, axis=1)]
        feature_min = self.bundle["scaler"].data_min_
        feature_max = self.bundle["scaler"].data_max_
        return [{"row": i + 1, "label": int(label), "prediction": "Attack" if label == 1 else "Benign",
                 "attackProbability": float(p[self.attack_index]), "confidence": float(max(p)),
                 "outsideObservedRange": [f for j, f in enumerate(self.features) if raw[i, j] < feature_min[j] or raw[i, j] > feature_max[j]]}
                for i, (label, p) in enumerate(zip(labels, probabilities))]

    def explain(self, record):
        import numpy as np
        raw, selected = self.transform([record])
        explanation = self.explainer(selected.astype(np.float32), check_additivity=True)
        # Modern SHAP returns [rows, features, outputs] for a sklearn forest.
        values = np.asarray(explanation.values)
        if values.ndim != 3 or values.shape[2] != len(self.model.classes_):
            raise RuntimeError("Unexpected SHAP output shape for the saved classifier.")
        phi = values[0, :, self.attack_index]
        base = float(np.asarray(explanation.base_values)[0, self.attack_index])
        prediction = self.predict([record])[0]
        reconstructed = float(base + phi.sum())
        error = abs(reconstructed - prediction["attackProbability"])
        if error > 1e-5:
            raise RuntimeError("SHAP additivity check failed: explanation does not reconstruct the prediction.")
        raw_selected = raw[0, self.mask]
        contributions = [{"feature": f, "value": float(raw_selected[j]), "scaledValue": float(selected[0, j]),
                          "shapValue": float(phi[j]), "percentagePoints": float(phi[j] * 100),
                          "direction": "toward_attack" if phi[j] > 0 else "toward_benign" if phi[j] < 0 else "neutral"}
                         for j, f in enumerate(self.selected)]
        contributions.sort(key=lambda c: abs(c["shapValue"]), reverse=True)
        return {**prediction, "explainedClass": "Attack", "method": "SHAP TreeExplainer", "outputSpace": "probability",
                "baseValue": base, "sumContributions": float(phi.sum()), "reconstructedProbability": reconstructed,
                "additivityError": error, "backgroundRows": None, "baselineSource": "training-path counts recorded in the forest",
                "contributions": contributions, "selectedFeatureCount": len(self.selected),
                "note": "Contributions explain this model's attack probability relative to a baseline derived from training-path counts recorded in the forest. They are associations, not proof that a feature caused an attack. Confidence is an uncalibrated Random Forest probability."}


@lru_cache(maxsize=1)
def predictor():
    import joblib
    # Only a locally generated, trusted artifact is loaded; no uploaded model files.
    return Predictor(joblib.load(BUNDLE))


def model_metadata():
    return json.loads(META.read_text(encoding="utf-8"))
