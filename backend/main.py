import os
import json
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from typing import List, Dict, Any

from model.predict import load_resources, predict_all
from model.bias_audit import run_bias_audit

app = FastAPI(title="HR Compass API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173", "*"], # Allow typical vite / CRA dev ports
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global State
_data = None
_predictions = None
_employee_dict = {}

@app.on_event("startup")
def startup_event():
    global _data, _predictions, _employee_dict
    print("Loading AI Resources...")
    
    # Pre-load data and compute everything to make APIs fast
    # Load dataset
    csv_path = os.path.join(os.path.dirname(__file__), 'model', 'HRDataset_v14.csv')
    try:
        _data = pd.read_csv(csv_path)
    except FileNotFoundError:
        try:
             csv_path = os.path.join(os.path.dirname(__file__), '..', 'HRDataset_v14.csv')
             _data = pd.read_csv(csv_path)
        except FileNotFoundError:
            print(f"Failed to load dataset at {csv_path}")
            return
            
    # Load models
    success = load_resources()
    if not success:
        print("Models not found. Did you run train.py first?")
        return
        
    print("Computing all predictions & SHAP explanations (this might take a bit)...")
    _predictions = predict_all(_data)
    
    # Store in a dict for fast employee lookups
    for p in _predictions:
        _employee_dict[str(p['employee_id'])] = p
        
    print("Precomputation finished.")

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.get("/employees")
def get_employees():
    """Returns all employees with risk scores, sorted descending"""
    if not _predictions:
        raise HTTPException(status_code=500, detail="Predictions not loaded")
    
    # Sort by risk_score descending
    sorted_preds = sorted(_predictions, key=lambda x: x['risk_score'], reverse=True)
    return {"employees": sorted_preds}

@app.get("/employee/{emp_id}")
def get_employee(emp_id: str):
    """Returns individual profile + SHAP waterfall data"""
    if not _employee_dict:
         raise HTTPException(status_code=500, detail="Data not available")
         
    if emp_id not in _employee_dict:
        raise HTTPException(status_code=404, detail=f"Employee {emp_id} not found")
        
    # We fetch basic profile stuff too to enrich the basic prediction json
    row = _data[_data['EmpID'].astype(str) == emp_id].iloc[0]
    
    profile = {
        **_employee_dict[emp_id],
        "position": str(row.get("Position", "Staff")),
        "salary": int(row.get("Salary", 0)),
        "tenure_days": int((pd.to_datetime('today') - pd.to_datetime(row.get('DateofHire'))).days)
    }
    
    return {"employee": profile}

@app.get("/bias-audit")
def get_bias_audit():
    """Returns full AIF360 audit report"""
    # Running this on request might be slow, but ok for a demo
    # Better to precompute, but we just run on demand here
    report = run_bias_audit()
    if "error" in report:
        raise HTTPException(status_code=500, detail=report["error"])
    return report

@app.get("/model-comparison")
def get_model_comparison():
    """Returns RF vs XGBoost metrics comparison"""
    models_dir = os.path.join(os.path.dirname(__file__), 'models')
    comp_path = os.path.join(models_dir, 'comparison.json')
    if not os.path.exists(comp_path):
        raise HTTPException(status_code=404, detail="Comparison not found. Train models.")
        
    with open(comp_path, 'r') as f:
        comp = json.load(f)
    return {"comparison": comp}

@app.get("/global-importance")
def get_global_importance():
    """Returns global SHAP feature importance (top 10) by aggregating local SHAP impacts"""
    if not _predictions:
        raise HTTPException(status_code=500, detail="Predictions not loaded")
        
    importance_map = {}
    for p in _predictions:
        for f in p['top_factors']:
            feat = f['feature']
            if feat not in importance_map:
                importance_map[feat] = 0
            importance_map[feat] += f['abs_impact']
            
    # Sort and slice top 10
    sorted_feats = sorted([{'feature': k, 'importance': v} for k, v in importance_map.items()], 
                          key=lambda x: x['importance'], reverse=True)
                          
    return {"top_features": sorted_feats[:10]}

@app.get("/department-stats")
def get_department_stats():
    """Returns attrition rate and avg risk by department"""
    if not _predictions or _data is None:
        raise HTTPException(status_code=500, detail="Data not loaded")
        
    dept_stats = {}
    
    # Add actual term rates from original df
    for dept in _data['Department'].unique():
        dept_rows = _data[_data['Department'] == dept]
        term_rate = dept_rows['Termd'].mean() * 100
        dept_stats[str(dept)] = {
            "department": str(dept),
            "actual_attrition_rate": float(term_rate),
            "avg_risk_score": 0.0,
            "count": len(dept_rows)
        }
        
    # Aggregate risks
    for p in _predictions:
        dept = p['department']
        if dept in dept_stats:
             dept_stats[dept]['avg_risk_score'] += p['risk_score']
             
    for dept in dept_stats:
        if dept_stats[dept]['count'] > 0:
            dept_stats[dept]['avg_risk_score'] = dept_stats[dept]['avg_risk_score'] / dept_stats[dept]['count']

    return {"department_stats": list(dept_stats.values())}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
