import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { ArrowLeft, User, Briefcase, Calendar, DollarSign, Loader2, AlertCircle } from 'lucide-react';

const API_BASE = 'http://localhost:8000';

const EmployeeDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchEmployee = async () => {
      try {
        setLoading(true);
        const res = await axios.get(`${API_BASE}/employee/${id}`);
        setEmployee(res.data.employee);
      } catch (err) {
        setError('Employee not found or server error.');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchEmployee();
  }, [id]);

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="w-10 h-10 animate-spin text-blue-500" /></div>;
  if (error || !employee) return (
    <div className="p-8 max-w-2xl mx-auto mt-10 bg-red-50 rounded-xl border border-red-200 text-center">
      <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
      <h2 className="text-xl font-bold text-red-700 mb-2">Error</h2>
      <p className="text-red-600 mb-6">{error || 'Unknown error'}</p>
      <button onClick={() => navigate('/')} className="px-4 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700">
        Return to Dashboard
      </button>
    </div>
  );

  const getRiskColor = (score) => score > 70 ? 'text-red-600' : score > 30 ? 'text-amber-500' : 'text-green-500';
  const getRiskBg = (score) => score > 70 ? 'bg-red-500' : score > 30 ? 'bg-amber-500' : 'bg-green-500';

  // Format SHAP data for a waterfall-like view. 
  // For a basic bar chart: positive impact pushes towards termination (red), negative towards staying (green)
  const shapData = employee.top_factors.map(f => ({
      name: f.feature,
      impact: f.shap_impact,
      reason: f.reason,
      direction: f.direction
  }));

  // Recommender logic
  const getRecommendations = (factors) => {
    return factors.map(f => {
       const fname = f.feature.toLowerCase();
       if (fname.includes('satisfaction') || fname.includes('engagement')) {
           return "Schedule a 1:1 to discuss career growth and address concerns.";
       } else if (fname.includes('salary') || fname.includes('compensation')) {
           return "Review compensation band against market rates for this role.";
       } else if (fname.includes('project') || fname.includes('absences')) {
           return "Assess workload balance and offer wellness or PTO resources.";
       } else if (fname.includes('performance')) {
           return "Initiate a performance support plan or targeted training.";
       }
       return `Monitor ${f.feature} trend and discuss during next check-in.`;
    });
  };
  
  const recommendations = getRecommendations(employee.top_factors);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <button 
        onClick={() => navigate('/')}
        className="flex items-center gap-2 text-slate-500 hover:text-slate-800 transition-colors mb-4"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Directory
      </button>

      {/* Header Profile */}
      <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-100 flex flex-col md:flex-row justify-between items-center gap-8">
        <div className="flex items-center gap-6">
          <div className="w-20 h-20 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-3xl font-bold">
            {employee.name.charAt(0)}
          </div>
          <div>
            <h1 className="text-3xl font-bold text-slate-800">{employee.name}</h1>
            <p className="text-slate-500 text-lg">{employee.position} • {employee.department}</p>
            <div className="flex gap-4 mt-3 text-sm text-slate-500">
               <span className="flex items-center gap-1"><Calendar className="w-4 h-4"/> {Math.floor(employee.tenure_days / 365)} yrs tenure</span>
               <span className="flex items-center gap-1"><DollarSign className="w-4 h-4"/> {employee.salary.toLocaleString()} /yr</span>
            </div>
          </div>
        </div>
        
        {/* Risk Gauge */}
        <div className="text-center flex flex-col items-center min-w-[200px]">
           <p className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-2">Predicted Attrition Risk</p>
           <div className={`text-6xl font-black ${getRiskColor(employee.risk_score)}`}>
             {employee.risk_score}%
           </div>
           <p className={`mt-2 font-medium px-3 py-1 rounded-full text-sm
                 ${employee.risk_level === 'High' ? 'bg-red-100 text-red-700' : 
                   employee.risk_level === 'Medium' ? 'bg-amber-100 text-amber-700' : 
                   'bg-green-100 text-green-700'}`}>
                {employee.risk_level} Risk
           </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full">
        {/* SHAP Explanation Chart */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
          <h2 className="text-xl font-bold mb-1 text-slate-800">Why this score?</h2>
          <p className="text-sm text-slate-500 mb-6">Top AI-identified risk factors (SHAP values)</p>
          
          <div className="h-64">
             <ResponsiveContainer width="100%" height="100%">
               <BarChart data={shapData} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                 <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#f1f5f9" />
                 <XAxis type="number" hide />
                 <YAxis dataKey="name" type="category" width={120} tick={{fill: '#475569', fontSize: 13}} axisLine={false} tickLine={false} />
                 <Tooltip 
                    cursor={{fill: '#f8fafc'}}
                    content={({ active, payload }) => {
                       if (active && payload && payload.length) {
                         const data = payload[0].payload;
                         return (
                           <div className="bg-slate-800 text-white p-3 rounded-lg shadow-xl text-sm max-w-[200px]">
                             <p className="font-bold mb-1">{data.name}</p>
                             <p>{data.reason}</p>
                           </div>
                         );
                       }
                       return null;
                    }} 
                 />
                 <Bar dataKey="impact" barSize={32} radius={4}>
                   {shapData.map((entry, index) => (
                     <Cell key={`cell-${index}`} fill={entry.impact > 0 ? '#ef4444' : '#10b981'} />
                   ))}
                 </Bar>
               </BarChart>
             </ResponsiveContainer>
          </div>
          
          <div className="mt-4 space-y-3">
             {shapData.map((factor, i) => (
                <div key={i} className="flex items-start gap-3 text-sm p-3 bg-slate-50 rounded-lg border border-slate-100">
                   <div className={`mt-0.5 w-2 h-2 rounded-full flex-shrink-0 ${factor.impact > 0 ? 'bg-red-500' : 'bg-green-500'}`} />
                   <p className="text-slate-700">{factor.reason}</p>
                </div>
             ))}
          </div>
        </div>

        {/* HR Action Panel */}
        <div className="bg-[#1A3C5E] text-white p-6 rounded-2xl shadow-sm">
          <h2 className="text-xl font-bold mb-1">Recommended HR Actions</h2>
          <p className="text-blue-200 text-sm mb-6">Based on predicted factors</p>
          
          <div className="space-y-4">
             {recommendations.map((rec, i) => (
                <div key={i} className="flex gap-4 p-4 bg-white/10 rounded-xl backdrop-blur-sm border border-white/5">
                   <div className="w-8 h-8 rounded-full bg-blue-400/20 flex items-center justify-center font-bold text-blue-300 flex-shrink-0">
                      {i + 1}
                   </div>
                   <p className="text-blue-50 leading-relaxed font-medium">
                      {rec}
                   </p>
                </div>
             ))}
             
             {recommendations.length === 0 && (
                <div className="text-center p-6 text-blue-200">No specific actions recommended at this time.</div>
             )}
          </div>
          
          <button className="w-full mt-8 bg-blue-500 hover:bg-blue-600 text-white py-3 rounded-xl font-bold transition-colors shadow-lg shadow-blue-500/30">
             Log HR Intervention
          </button>
        </div>
      </div>
    </div>
  );
};

export default EmployeeDetail;
