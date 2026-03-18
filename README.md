# HR Compass

HR Compass is an AI-powered employee retention tool designed for Human Resources to predict attrition risk and facilitate proactive engagement. Built for a hackathon, this solution emphasizes **Explainable AI** and **Ethical AI**.

## Overview
- **Predictive Analytics:** Uses ensemble methods (Random Forest / XGBoost) to classify attrition risk.
- **Explainable AI (XAI):** Uses SHAP `TreeExplainer` to identify the top 3 contributing factors to an employee's risk score, formatted for human readability.
- **Ethical AI:** Uses AIF360 to compute disparate impact and apply `Reweighing` mitigations if the model fails the 80% rule for protected groups (Sex, Race).
- **Privacy First:** Strips PII before training and anonymizes employee names in the UI.

## Architecture

```text
+-------------------+       +-----------------------+       +-------------------+
|      Frontend     |       |       Backend API     |       |      ML Core      |
|  (React 18, Vite) | <---> |  (FastAPI, Uvicorn)   | <---> | (scikit, xgboost, |
|                   | JSON  |                       |       |   shap, aif360)   |
+-------------------+       +-----------------------+       +-------------------+
          |                             |                             |
    Tailwind CSS,                Global Precomputation          /models (RF, XGB)
    Recharts                 Endpoints (risk, shap, bias)      /preprocess.py
```

## Setup Instructions

### 1. Prerequisites
- Python 3.11+
- Node.js 18+

### 2. Backend Setup
Navigate to the root directory and install Python dependencies.
```bash
pip install -r backend/requirements.txt
```

Train the models (creates the `models/` directory, saves metrics and SHAP explainers):
```bash
cd backend
python model/train.py
```

Start the FastAPI server:
```bash
cd backend
uvicorn main:app --port 8000
```
The API will be available at `http://localhost:8000`.

### 3. Frontend Setup
In a new terminal, navigate to the `frontend` directory:
```bash
cd frontend
npm install
```

Start the React development server:
```bash
npm run dev
```
The web app will run at `http://localhost:5173`.

## Constraints Addressed
1. **Protected Attributes:** Sex and RaceDesc are removed from training features in `preprocess.py` and used solely in `bias_audit.py`.
2. **Readable Constraints:** SHAP explanations are parsed and presented as natural language sentences.
3. **Anonymization:** API endpoints anonymize names (e.g., "John D.") and remove raw PII fields.
4. **Graceful Errors:** FastAPI returns 404 definitions and frontend handles missing states.
5. **Loading States:** React pages display loading spinners and error banners.
6. **Responsiveness:** Tailwind classes ensure charts and tables adapt up to 1280px.