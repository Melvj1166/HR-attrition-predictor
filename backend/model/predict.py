import os
import json
import joblib
import pandas as pd
import shap
from typing import List, Dict, Any
from model.preprocess import load_and_preprocess

# Global cache
_models = {}
_feature_names = []
_best_model_name = None
_explainer = None

def _get_models_dir():
    return os.path.join(os.path.dirname(__file__), '..', 'models')

def load_resources():
    global _models, _feature_names, _best_model_name, _explainer
    
    models_dir = _get_models_dir()
    
    # Load comparison to find best
    comp_path = os.path.join(models_dir, 'comparison.json')
    if not os.path.exists(comp_path):
        return False
        
    with open(comp_path, 'r') as f:
        comparison = json.load(f)
        
    # Highest AUC-ROC
    _best_model_name = max(comparison, key=lambda k: comparison[k].get('AUC-ROC', 0))
    
    # Load best model
    model_path = os.path.join(models_dir, f'{_best_model_name.lower()}_model.joblib')
    if os.path.exists(model_path):
         _models[_best_model_name] = joblib.load(model_path)
    
    # Load feature names
    feat_path = os.path.join(models_dir, 'feature_names.json')
    if os.path.exists(feat_path):
        with open(feat_path, 'r') as f:
            _feature_names = json.load(f)

    # Initialize Explainer
    if _models.get(_best_model_name):
        _explainer = shap.TreeExplainer(_models[_best_model_name])
            
    return True

def predict_all(df: pd.DataFrame) -> List[Dict[str, Any]]:
    """Returns list of dicts: employee_id, name, department, risk_score, risk_level, top_factors"""
    global _models, _best_model_name, _explainer, _feature_names
    
    if not _best_model_name or not _models.get(_best_model_name):
        load_resources()
        
    if not _best_model_name:
        raise RuntimeError("Models not loaded properly.")

    model = _models[_best_model_name]
    
    # Prepare features for prediction
    # Assuming df is the RAW DataFrame (before dropping PII) because we need EmpID, Name, Dept
    
    # 1. We must run the same feature engineering
    # We will use the same logic as preprocess, but adapted for inference on new data.
    # To keep this robust and simple based on the constraints:
    
    results = []
    
    # Note: To correctly process, we need the exact feature set. 
    # For predicting ALL employees from the original dataset:
    # We'll just load the preprocessed data to match features exactly, and map back to the original df
    
    try:
        X_train, X_test, y_train, y_test, protected_train, protected_test, _ = load_and_preprocess()
        X_all = pd.concat([X_train, X_test])
        # Reorder to match original df order based on index if possible, 
        # but train_test_split shuffles. So it's better to preprocess the entire df at once for inference.
    except:
        pass

    # A more robust inference preprocessing:
    today = pd.to_datetime('today')
    
    # Iterate through original dataframe to extract PII + features
    for idx, row in df.iterrows():
        try:
             # Basic info
             emp_id = row.get('EmpID', idx)
             raw_name = row.get('Employee_Name', f'Emp_{idx}')
             
             # Anonymize Name string (John D.)
             parts = str(raw_name).split(',')
             if len(parts) == 2:
                 # format is usually Last, First
                 first = parts[1].strip()
                 last = parts[0].strip()
                 name = f"{first} {last[0]}." if last else first
             else:
                 parts = str(raw_name).split()
                 if len(parts) >= 2:
                     name = f"{parts[0]} {parts[-1][0]}."
                 else:
                     name = str(raw_name)

             dept = row.get('Department', 'Unknown')
             
             # Extract features to match '_feature_names' exactly
             # This requires building a 1-row dataframe that matches the training X
             row_df = pd.DataFrame([row])
             
             # Engineer Features
             row_df['DateofHire'] = pd.to_datetime(row_df['DateofHire'], errors='coerce')
             row_df['DOB'] = pd.to_datetime(row_df['DOB'], errors='coerce')
             row_df['Tenure'] = (today - row_df['DateofHire']).dt.days.fillna(0)
             row_df['Age'] = ((today - row_df['DOB']).dt.days // 365).fillna(30)
             
             # Drop PII / Protected
             drop_cols = ['Employee_Name', 'EmpID', 'DOB', 'Zip', 'ManagerName', 'Sex', 'RaceDesc', 'Termd', 'DateofHire', 'DateofTermination', 'LastPerformanceReview_Date']
             row_df = row_df.drop(columns=[c for c in drop_cols if c in row_df.columns], errors='ignore')
             
             # Create dummy variables exactly matching training features
             # We initialize a zero dataframe with the training columns
             inference_features = pd.DataFrame(0, index=[0], columns=_feature_names)
             
             # Fill in the values we have
             for col in row_df.columns:
                 val = row_df.iloc[0][col]
                 if pd.api.types.is_numeric_dtype(type(val)):
                     if col in inference_features.columns:
                         inference_features.at[0, col] = val
                 else:
                     # It's categorical, try to map to dummy column
                     dummy_col = f"{col}_{val}"
                     if dummy_col in inference_features.columns:
                         inference_features.at[0, dummy_col] = 1
             
             # Predict
             # Ensure correct column order
             inference_features = inference_features[_feature_names]
             
             prob = model.predict_proba(inference_features)[0][1]
             risk_score = int(prob * 100)
             
             if risk_score > 70:
                 risk_level = "High"
             elif risk_score > 30:
                 risk_level = "Medium"
             else:
                 risk_level = "Low"
                 
             # Generate explanation for this one row
             shap_vals = _explainer(inference_features)
             # Handle list of TreeExplainer output for RFC vs single for XGBoost
             if isinstance(shap_vals.values, list):
                 val_array = shap_vals.values[1][0] # class 1 (terminated)
             else:
                 # Check if the explainer outputs 2D (samples x features x classes) or 1D
                 if len(shap_vals.values.shape) == 3:
                     val_array = shap_vals.values[0, :, 1]
                 else:
                     val_array = shap_vals.values[0]
                 
             # Top 3 factors
             factors = []
             for i, feature_name in enumerate(_feature_names):
                 # Safely convert numpy float to python float, replacing NaNs
                 raw_val_numpy = inference_features.iloc[0, i]
                 raw_val = float(raw_val_numpy) if not pd.isna(raw_val_numpy) else 0.0
                 impact_numpy = val_array[i]
                 impact = float(impact_numpy) if not pd.isna(impact_numpy) else 0.0
                 
                 # Human readable feature name
                 clean_fname = feature_name.replace('_', ' ')
                 direction = "increases" if impact > 0 else "decreases"
                 
                 # Format human-readable reason strings
                 if raw_val == 1.0 and '_' in feature_name: # likely a dummy variable
                     reason = f"{clean_fname} {direction} risk"
                 else:
                     reason = f"{clean_fname} ({raw_val:.1f}) {direction} risk"
                 
                 factors.append({
                     'feature': clean_fname,
                     'raw_value': raw_val,
                     'shap_impact': impact,
                     'abs_impact': abs(impact),
                     'direction': direction,
                     'reason': reason
                 })
                 
             # Sort by magnitude of impact
             factors.sort(key=lambda x: x['abs_impact'], reverse=True)
             top_factors = factors[:3]
             
             results.append({
                 'employee_id': emp_id,
                 'name': name,
                 'department': dept,
                 'risk_score': risk_score,
                 'risk_level': risk_level,
                 'top_factors': top_factors
             })
             
        except Exception as e:
            print(f"Error predicting for row {idx}: {e}")
            continue
            
    return results

def predict_one(employee_row: pd.Series) -> Dict[str, Any]:
    """Single prediction proxy using the bulk prediction logic for consistency."""
    df_single = pd.DataFrame([employee_row])
    results = predict_all(df_single)
    if results:
        return results[0]
    return {}

if __name__ == "__main__":
    if load_resources():
        print(f"Loaded best model: {_best_model_name}")
    else:
        print("Could not load resources. Make sure to train models first.")
