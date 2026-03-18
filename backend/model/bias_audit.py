import os
import json
import joblib
import pandas as pd
from aif360.datasets import BinaryLabelDataset
from aif360.metrics import ClassificationMetric
from aif360.algorithms.preprocessing import Reweighing
import sys
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from preprocess import load_and_preprocess

def run_bias_audit():
    try:
        X_train, X_test, y_train, y_test, protected_train, protected_test, feature_names = load_and_preprocess()
    except Exception as e:
        return {"error": f"Data loading failed: {e}"}

    # Load Best Model
    models_dir = os.path.join(os.path.dirname(__file__), '..', 'models')
    comp_path = os.path.join(models_dir, 'comparison.json')
    
    if not os.path.exists(comp_path):
        return {"error": "Models must be trained first"}
        
    with open(comp_path, 'r') as f:
        comparison = json.load(f)
        
    best_name = max(comparison, key=lambda k: comparison[k].get('AUC-ROC', 0))
    model_path = os.path.join(models_dir, f'{best_name.lower()}_model.joblib')
    model = joblib.load(model_path)
    
    # --- Prepare AIF360 Datasets ---
    # We combine X and protected attributes to create the dataset structure required by AIF360
    
    # Function to create an AIF360 dataset
    def create_dataset(X, y, protected):
        df = pd.concat([X, protected, y], axis=1)
        
        # Protect attribute definition
        df = X.copy()
        
        # AIF360 requires numeric values. Map Sex: M=1, F=0. RaceDesc: White=1, Any other=0
        df['Sex'] = protected['Sex'].apply(lambda x: 1 if str(x).strip() == 'M' else 0)
        df['RaceDesc'] = protected['RaceDesc'].apply(lambda x: 1 if str(x).strip() == 'White' else 0)
        
        df['Termd'] = y
        
        return BinaryLabelDataset(
            df=df,
            label_names=['Termd'],
            protected_attribute_names=['Sex', 'RaceDesc'],
            favorable_label=0.0,    # Favorable = Not terminated
            unfavorable_label=1.0   # Unfavorable = Terminated
        )

    # 2. Build AIF360 Datasets
    dataset_train = create_dataset(X_train, y_train, protected_train)
    dataset_test = create_dataset(X_test, y_test, protected_test)
    
    # --- Predictions on Test Set ---
    # We use the original features (without protected attrs) to predict
    y_pred = model.predict(X_test)
    
    # Create dataset based on predictions (same features and protected attrs, but replace labels)
    dataset_pred = dataset_test.copy()
    dataset_pred.labels = y_pred.reshape(-1, 1)
    
    # Define privileged and unprivileged groups
    # We audit separately for Sex and Race
    
    # 5. Evaluate Metrics Before Mitigation
    def evaluate_metric(dataset, pred, attr):
        # 1 means Privileged, 0 means unprivileged
        metric = ClassificationMetric(
            dataset, pred,
            unprivileged_groups=[{attr: 0.0}],
            privileged_groups=[{attr: 1.0}]
        )
        return {
            "disparate_impact": float(metric.disparate_impact()),
            "statistical_parity_difference": float(metric.statistical_parity_difference()),
            "equal_opportunity_difference": float(metric.equal_opportunity_difference())
        }

    metrics_before_sex = evaluate_metric(dataset_test, dataset_pred, 'Sex')
    metrics_before_race = evaluate_metric(dataset_test, dataset_pred, 'RaceDesc')
    
    metrics_before = {
        'Sex': metrics_before_sex,
        'RaceDesc': metrics_before_race
    }
    
    # --- Mitigation Check ---
    # If Disparate Impact < 0.80 OR Statistical Parity Difference > 0.10 for any group, apply Reweighing
    needs_mitigation = (
        metrics_before_sex['disparate_impact'] < 0.80 or
        metrics_before_race['disparate_impact'] < 0.80 or
        abs(metrics_before_sex['statistical_parity_difference']) > 0.10 or
        abs(metrics_before_race['statistical_parity_difference']) > 0.10
    )
    
    metrics_after = {}
    
    if needs_mitigation:
        # Determine which attribute caused the violation (simplification: reweigh both)
        privileged_groups = [{'Sex_bin': 1.0, 'Race_bin': 1.0}]
        unprivileged_groups = [{'Sex_bin': 0.0}, {'Race_bin': 0.0}] 
        # AIF360 Reweighing typical handles one or multiple cleanly if we pass the combination, 
        # but for simplicity we'll reweigh based on the primary violator or just both as a proxy.
        # Let's reweigh using a combined approach or fallback to the worst offender
        
        violator = 'Sex' if metrics_before_sex['disparate_impact'] < metrics_before_race['disparate_impact'] else 'RaceDesc'
        
        RW = Reweighing(
            unprivileged_groups=[{violator: 0.0}],
            privileged_groups=[{violator: 1.0}]
        )
        
        dataset_transf_train = RW.fit_transform(dataset_train)
        
        # Retrain model with sample weights
        sample_weights = dataset_transf_train.instance_weights
        
        # Retrain Best Model (we assume it's Random Forest or XGBoost, both accept sample_weight)
        if best_name == 'RandomForest':
            new_model = joblib.load(model_path) # reload fresh
            new_model.fit(X_train, y_train, sample_weight=sample_weights)
        else:
             new_model = joblib.load(model_path)
             new_model.fit(X_train, y_train, sample_weight=sample_weights)
             
        # New Predictions
        y_pred_new = new_model.predict(X_test)
        dataset_pred_new = dataset_test.copy()
        dataset_pred_new.labels = y_pred_new.reshape(-1, 1)
        
        metrics_after['Sex'] = evaluate_metric(dataset_test, dataset_pred_new, 'Sex')
        metrics_after['RaceDesc'] = evaluate_metric(dataset_test, dataset_pred_new, 'RaceDesc')
        
        # Save the improved model
        joblib.dump(new_model, os.path.join(models_dir, 'mitigated_model.joblib'))
    else:
        metrics_after = metrics_before
        
    # Check final status
    final_di_sex = metrics_after['Sex']['disparate_impact']
    final_di_race = metrics_after['RaceDesc']['disparate_impact']
    
    final_spd_sex = metrics_after['Sex']['statistical_parity_difference']
    final_spd_race = metrics_after['RaceDesc']['statistical_parity_difference']

    if final_di_sex < 0.8 or final_di_race < 0.8 or abs(final_spd_sex) > 0.10 or abs(final_spd_race) > 0.10:
        status = "FAIL"
        rec = "Model exhibits disparate impact or statistical parity violation even after reweighing. Manual review of features required."
    elif final_di_sex < 0.9 or final_di_race < 0.9 or abs(final_spd_sex) > 0.05 or abs(final_spd_race) > 0.05:
        status = "WARN"
        rec = "Model is within legal boundaries but exhibits slight bias. Monitor predictions in production."
    else:
        status = "PASS"
        rec = "The model treats all groups fairly based on disparate impact and statistical parity metrics."

    return {
        "metrics_before": metrics_before,
        "metrics_after": metrics_after,
        "mitigation_applied": needs_mitigation,
        "status": status,
        "recommendation_text": rec
    }

if __name__ == "__main__":
    report = run_bias_audit()
    print(json.dumps(report, indent=4))
