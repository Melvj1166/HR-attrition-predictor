import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Legend, Tooltip } from 'recharts';
import { Trophy, Clock, Target, Loader2 } from 'lucide-react';

const API_BASE = 'http://localhost:8000';

const ModelCompare = () => {
  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchComparison = async () => {
      try {
        setLoading(true);
        const res = await axios.get(`${API_BASE}/model-comparison`);
        setComparison(res.data.comparison);
      } catch (err) {
        setError('Failed to load model comparison. Ensure models are trained.');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchComparison();
  }, []);

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="w-10 h-10 animate-spin text-blue-500" /></div>;
  if (error || !comparison) return <div className="p-4 bg-red-100 text-red-700 m-8 rounded-lg">{error || 'Unknown error'}</div>;

  const rfMetrics = comparison['RandomForest'];
  const xgbMetrics = comparison['XGBoost'];
  
  const rfWin = (rfMetrics['AUC-ROC'] || 0) > (xgbMetrics['AUC-ROC'] || 0);

  // Formatting for Radar chart
  const metricsList = ['AUC-ROC', 'F1 Score', 'Precision', 'Recall'];
  const radarData = metricsList.map(m => ({
    metric: m,
    RandomForest: rfMetrics[m] || 0,
    XGBoost: xgbMetrics[m] || 0
  }));

  const ModelCard = ({ name, metrics, isWinner }) => (
    <div className={`relative bg-white p-8 rounded-2xl shadow-sm border ${isWinner ? 'border-blue-400 ring-2 ring-blue-100' : 'border-slate-100'}`}>
      {isWinner && (
        <div className="absolute -top-4 -right-4 bg-yellow-400 text-yellow-900 px-4 py-1 rounded-full font-bold shadow-lg flex items-center gap-2 transform rotate-12">
          <Trophy className="w-4 h-4" /> Winner
        </div>
      )}
      <h2 className="text-2xl font-bold text-slate-800 mb-6">{name}</h2>
      
      <div className="space-y-4">
        {metricsList.map(m => (
          <div key={m} className="flex justify-between items-center pb-3 border-b border-slate-50 last:border-0">
             <span className="text-slate-500 font-medium flex items-center gap-2">
                 {m === 'AUC-ROC' && <Target className="w-4 h-4 text-slate-400" />}
                 {m}
             </span>
             <span className="font-bold text-lg text-slate-800">{metrics[m]?.toFixed(4)}</span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-slate-800">Model Evaluation</h1>
        <p className="text-slate-500 mt-2">Comparison of candidate architectures for the attrition predictor</p>
      </header>

      {/* Narrative recommendation */}
      <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100 mb-8 flex gap-4 items-start">
         <div className="p-3 bg-blue-100 rounded-full text-blue-600 mt-1">
             <Target className="w-6 h-6" />
         </div>
         <div>
             <h3 className="text-lg font-bold text-blue-900 mb-2">Recommendation</h3>
             <p className="text-blue-800 leading-relaxed">
                 We evaluated both <strong>Random Forest</strong> and <strong>XGBoost</strong> classifiers. 
                 The winning model was selected based primarily on the <strong>AUC-ROC</strong> score, which balances the trade-off between True Positive Rate (catching attrition risks) and False Positive Rate (false alarms). 
                 Both models provide robust feature importance vectors via SHAP TreeExplainer, ensuring transparency regardless of the chosen architecture.
             </p>
         </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
        <ModelCard name="Random Forest" metrics={rfMetrics} isWinner={rfWin} />
        <ModelCard name="XGBoost" metrics={xgbMetrics} isWinner={!rfWin} />
      </div>

      <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-100 flex flex-col items-center">
         <h3 className="text-xl font-bold mb-6 w-full text-center">Performance Radar</h3>
         
         <div className="w-full max-w-2xl h-80">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                <PolarGrid stroke="#e2e8f0" />
                <PolarAngleAxis dataKey="metric" tick={{ fill: '#475569', fontSize: 13, fontWeight: 500 }} />
                <PolarRadiusAxis angle={30} domain={[0, 1]} tick={{fill: '#94a3b8'}} />
                <Tooltip 
                   formatter={(value) => value.toFixed(4)}
                   contentStyle={{borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}} 
                />
                <Legend wrapperStyle={{paddingTop: '20px'}} />
                <Radar name="Random Forest" dataKey="RandomForest" stroke="#94a3b8" fill="#cbd5e1" fillOpacity={0.5} />
                <Radar name="XGBoost" dataKey="XGBoost" stroke="#1A3C5E" fill="#3b82f6" fillOpacity={0.6} />
              </RadarChart>
            </ResponsiveContainer>
         </div>
      </div>
    </div>
  );
};

export default ModelCompare;
