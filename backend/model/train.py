import os
import json
import joblib
from sklearn.ensemble import RandomForestClassifier
from xgboost import XGBClassifier
from sklearn.metrics import roc_auc_score, f1_score, precision_score, recall_score, confusion_matrix
from preprocess import load_and_preprocess

def train_and_evaluate():
    # Load constraints
    try:
        X_train, X_test, y_train, y_test, protected_train, protected_test, feature_names = load_and_preprocess()
    except Exception as e:
        print(f"Error loading data: {e}")
        return

    # Train RandomForestClassifier
    print("Training RandomForest...")
    rf_model = RandomForestClassifier(n_estimators=100, random_state=42)
    rf_model.fit(X_train, y_train)

    # Train XGBClassifier
    print("Training XGBoost...")
    xgb_model = XGBClassifier(
        n_estimators=100, 
        use_label_encoder=False, 
        eval_metric='logloss', 
        random_state=42
    )
    xgb_model.fit(X_train, y_train)

    # Evaluate both
    models = {'RandomForest': rf_model, 'XGBoost': xgb_model}
    comparison = {}
    
    # Save directory
    save_dir = os.path.join(os.path.dirname(__file__), '..', 'models')
    os.makedirs(save_dir, exist_ok=True)

    for name, model in models.items():
        y_pred = model.predict(X_test)
        y_prob = model.predict_proba(X_test)[:, 1] if hasattr(model, 'predict_proba') else y_pred
        
        auc = roc_auc_score(y_test, y_prob)
        f1 = f1_score(y_test, y_pred)
        precision = precision_score(y_test, y_pred)
        recall = recall_score(y_test, y_pred)
        cm = confusion_matrix(y_test, y_pred).tolist()

        comparison[name] = {
            'AUC-ROC': auc,
            'F1 Score': f1,
            'Precision': precision,
            'Recall': recall,
            'Confusion Matrix': cm
        }
        
        # Save model
        joblib.dump(model, os.path.join(save_dir, f'{name.lower()}_model.joblib'))

    # Save features list
    feature_path = os.path.join(save_dir, 'feature_names.json')
    with open(feature_path, 'w') as f:
        json.dump(feature_names, f)

    # Save comparison dict
    comp_path = os.path.join(save_dir, 'comparison.json')
    with open(comp_path, 'w') as f:
        json.dump(comparison, f, indent=4)

    # Print clear comparison table to console
    print("\n--- Model Comparison ---")
    print(f"{'Metric':<15} | {'RandomForest':<15} | {'XGBoost':<15}")
    print("-" * 50)
    for metric in ['AUC-ROC', 'F1 Score', 'Precision', 'Recall']:
        rf_val = comparison['RandomForest'].get(metric, 0)
        xgb_val = comparison['XGBoost'].get(metric, 0)
        print(f"{metric:<15} | {rf_val:<15.4f} | {xgb_val:<15.4f}")

    print("\nModels saved to backend/models/")

if __name__ == "__main__":
    train_and_evaluate()
