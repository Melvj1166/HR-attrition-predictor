import pandas as pd
from sklearn.model_selection import train_test_split
import os

def load_and_preprocess(csv_path='HRDataset_v14.csv'):
    # Check if file exists, fallback to parent directory if needed
    if not os.path.exists(csv_path):
        fallback_path = os.path.join(os.path.dirname(__file__), '..', '..', 'HRDataset_v14.csv')
        if os.path.exists(fallback_path):
            csv_path = fallback_path
        else:
            raise FileNotFoundError(f"Dataset not found at {csv_path} or {fallback_path}")

    # Load CSV
    df = pd.read_csv(csv_path)

    # Ensure dates are parsed
    df['DateofHire'] = pd.to_datetime(df['DateofHire'], errors='coerce')
    df['DOB'] = pd.to_datetime(df['DOB'], errors='coerce')
    
    # Handle missing values: Fill numeric with median, categorical with mode
    num_cols = df.select_dtypes(include=['number']).columns
    cat_cols = df.select_dtypes(include=['object']).columns
    
    # Avoid filling Termd if we don't want to mess up the target, but it shouldn't be null
    df[num_cols] = df[num_cols].fillna(df[num_cols].median())
    for col in cat_cols:
        if not df[col].mode().empty:
            df[col] = df[col].fillna(df[col].mode()[0])

    # Engineer: Tenure = days since DateofHire, Age from DOB
    today = pd.to_datetime('today')
    df['Tenure'] = (today - df['DateofHire']).dt.days
    df['Age'] = (today - df['DOB']).dt.days // 365

    # Safe fallback if Age or Tenure is still null
    df['Tenure'] = df['Tenure'].fillna(0)
    df['Age'] = df['Age'].fillna(30)

    # Save Sex and RaceDesc as protected_attrs BEFORE encoding
    protected_attrs = df[['Sex', 'RaceDesc']].copy()

    # Drop PII
    pii_cols = ['Employee_Name', 'EmpID', 'DOB', 'Zip', 'ManagerName']
    df = df.drop(columns=[col for col in pii_cols if col in df.columns], errors='ignore')

    # Target
    target_col = 'Termd'
    if target_col not in df.columns:
        raise ValueError(f"Target column '{target_col}' not found in dataset.")
    
    y = df[target_col]
    X = df.drop(columns=[target_col])

    # Do NOT include Sex or RaceDesc in model training features
    X = X.drop(columns=['Sex', 'RaceDesc'], errors='ignore')
    
    # Drop date columns and target leakage variables (TermReason, EmploymentStatus, EmpStatusID)
    leakage_cols = ['DateofHire', 'DateofTermination', 'LastPerformanceReview_Date', 'TermReason', 'EmploymentStatus', 'EmpStatusID']
    X = X.drop(columns=[c for c in leakage_cols if c in X.columns], errors='ignore')

    # One-hot encode: Department, RecruitmentSource, PerformanceScore, MaritalDesc, EmploymentStatus, CitizenDesc, HispanicLatino
    encode_cols = ['Department', 'RecruitmentSource', 'PerformanceScore', 'MaritalDesc', 'EmploymentStatus', 'CitizenDesc', 'HispanicLatino']
    encode_cols = [c for c in encode_cols if c in X.columns]
    
    X = pd.get_dummies(X, columns=encode_cols, drop_first=True)
    
    # Encode any remaining categorical columns to prevent model crashes
    remaining_cat = X.select_dtypes(include=['object']).columns
    if len(remaining_cat) > 0:
        X = pd.get_dummies(X, columns=remaining_cat, drop_first=True)

    feature_names = X.columns.tolist()

    # Split: Return X_train, X_test, y_train, y_test, protected_train, protected_test, feature_names
    X_train, X_test, y_train, y_test, protected_train, protected_test = train_test_split(
        X, y, protected_attrs, test_size=0.2, random_state=42, stratify=y
    )

    return X_train, X_test, y_train, y_test, protected_train, protected_test, feature_names

if __name__ == "__main__":
    try:
        data = load_and_preprocess()
        print("Preprocessing successful. Feature count:", len(data[-1]))
    except Exception as e:
        print("Preprocessing error:", e)
