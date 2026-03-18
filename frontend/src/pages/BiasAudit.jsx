import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { ShieldCheck, AlertOctagon, Loader2, Info } from 'lucide-react';

const API_BASE = 'http://localhost:8000';

const BiasAudit = () => {
  const [audit, setAudit] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchAudit = async () => {
      try {
        setLoading(true);
        const res = await axios.get(`${API_BASE}/bias-audit`);
        setAudit(res.data);
      } catch (err) {
        setError('Failed to load fairness audit. Train models first.');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchAudit();
  }, []);

  if (loading) return <div className="flex h-screen items-center justify-center"><Loader2 className="w-10 h-10 animate-spin text-blue-500" /></div>;
  if (error || !audit) return <div className="p-4 bg-red-100 text-red-700 m-8 rounded-lg">{error || 'Unknown error'}</div>;

  const statusColor = audit.status === 'PASS' ? 'text-green-600 bg-green-100 border-green-200' : 
                      audit.status === 'WARN' ? 'text-amber-600 bg-amber-100 border-amber-200' : 
                                                'text-red-600 bg-red-100 border-red-200';
  const Icon = audit.status === 'PASS' ? ShieldCheck : AlertOctagon;

  // Formatting chart data
  const sexData = [
    {
      metric: 'Disparate Impact',
      before: audit.metrics_before.Sex.disparate_impact,
      after: audit.metrics_after.Sex.disparate_impact,
      threshold: 0.8
    },
    {
      metric: 'Equal Opp. Diff.',
      before: audit.metrics_before.Sex.equal_opportunity_difference,
      after: audit.metrics_after.Sex.equal_opportunity_difference,
      threshold: 0
    }
  ];

  const raceData = [
    {
      metric: 'Disparate Impact',
      before: audit.metrics_before.RaceDesc.disparate_impact,
      after: audit.metrics_after.RaceDesc.disparate_impact,
      threshold: 0.8
    },
    {
      metric: 'Equal Opp. Diff.',
      before: audit.metrics_before.RaceDesc.equal_opportunity_difference,
      after: audit.metrics_after.RaceDesc.equal_opportunity_difference,
      threshold: 0
    }
  ];

  const MetricTable = ({ metrics_before, metrics_after, title }) => (
    <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden mb-6">
      <div className="p-4 border-b border-slate-100 bg-slate-50">
        <h3 className="font-bold text-slate-800">{title}</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50/50 text-slate-500 uppercase font-medium text-xs">
            <tr>
              <th className="px-6 py-3">Metric</th>
              <th className="px-6 py-3">Before Mitigation</th>
              <th className="px-6 py-3">After Mitigation</th>
              <th className="px-6 py-3">Threshold</th>
              <th className="px-6 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {Object.entries(metrics_before).map(([key, val]) => {
              const valAfter = metrics_after[key];
              const isDI = key === 'disparate_impact';
              const threshold = isDI ? '> 0.80' : '~ 0.00';
              const passed = isDI ? valAfter >= 0.80 : Math.abs(valAfter) <= 0.1;
              return (
                <tr key={key} className="hover:bg-slate-50">
                  <td className="px-6 py-4 font-medium capitalize text-slate-700">{key.replace(/_/g, ' ')}</td>
                  <td className="px-6 py-4">{val.toFixed(4)}</td>
                  <td className={`px-6 py-4 font-bold ${passed ? 'text-green-600' : 'text-red-500'}`}>{valAfter.toFixed(4)}</td>
                  <td className="px-6 py-4 text-slate-400">{threshold}</td>
                  <td className="px-6 py-4">
                     {passed ? (
                       <span className="px-2 py-1 bg-green-100 text-green-700 rounded-md text-xs font-bold">PASS</span>
                     ) : (
                       <span className="px-2 py-1 bg-red-100 text-red-700 rounded-md text-xs font-bold">FAIL</span>
                     )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <header className="mb-8">
        <div className="flex items-center gap-4">
           <h1 className="text-3xl font-bold text-slate-800">Fairness & Bias Audit</h1>
           <div className={`flex items-center gap-2 px-4 py-1.5 rounded-full border border-2 font-bold ${statusColor}`}>
              <Icon className="w-5 h-5" />
              {audit.status}
           </div>
        </div>
        <p className="text-slate-500 mt-2">AIF360 demographic parity, equal opportunity, and disparate impact metrics.</p>
      </header>

      {/* Main summary */}
      <div className="bg-slate-800 text-white rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="relative z-10 w-full md:w-2/3">
           <h2 className="text-xl font-bold mb-2 flex items-center gap-2">
             <Info className="text-blue-400" /> Executive Summary
           </h2>
           <p className="text-slate-300 text-lg leading-relaxed mb-4">
             {audit.recommendation_text}
           </p>
           {audit.mitigation_applied && (
             <div className="bg-blue-900/40 border border-blue-400/30 p-4 rounded-xl">
               <span className="font-bold text-blue-300">Reweighing Mitigation Applied.</span> The initial model failed the 80% rule for disparate impact. 
               We automatically adjusted sample weights targeting the underprivileged groups to achieve mathematical fairness before finalizing the model.
             </div>
           )}
        </div>
        <ShieldCheck className="absolute -right-8 -bottom-16 w-64 h-64 text-slate-700 opacity-30" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mt-8">
        <div className="space-y-6">
           <h2 className="text-xl font-bold border-b pb-2">Protected Attribute: Sex</h2>
           <MetricTable metrics_before={audit.metrics_before.Sex} metrics_after={audit.metrics_after.Sex} title="Metrics Table (Sex)" />
           
           <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 h-72">
             <h3 className="text-md font-bold text-slate-600 mb-4">Disparate Impact Shift (Sex)</h3>
             <ResponsiveContainer width="100%" height="100%">
               <BarChart data={sexData} margin={{top: 5, right: 30, left: 0, bottom: 5}}>
                 <CartesianGrid strokeDasharray="3 3" vertical={false} />
                 <XAxis dataKey="metric" axisLine={false} tickLine={false} />
                 <YAxis axisLine={false} tickLine={false} />
                 <Tooltip cursor={{fill: '#f1f5f9'}} />
                 <Legend />
                 <Bar dataKey="before" name="Before Mitigation" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                 <Bar dataKey="after" name="After Mitigation" fill="#1A3C5E" radius={[4, 4, 0, 0]} />
               </BarChart>
             </ResponsiveContainer>
           </div>
        </div>

        <div className="space-y-6">
           <h2 className="text-xl font-bold border-b pb-2">Protected Attribute: Race</h2>
           <MetricTable metrics_before={audit.metrics_before.RaceDesc} metrics_after={audit.metrics_after.RaceDesc} title="Metrics Table (RaceDesc)" />
           
            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 h-72">
             <h3 className="text-md font-bold text-slate-600 mb-4">Disparate Impact Shift (Race)</h3>
             <ResponsiveContainer width="100%" height="100%">
               <BarChart data={raceData} margin={{top: 5, right: 30, left: 0, bottom: 5}}>
                 <CartesianGrid strokeDasharray="3 3" vertical={false} />
                 <XAxis dataKey="metric" axisLine={false} tickLine={false} />
                 <YAxis axisLine={false} tickLine={false} />
                 <Tooltip cursor={{fill: '#f1f5f9'}} />
                 <Legend />
                 <Bar dataKey="before" name="Before Mitigation" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                 <Bar dataKey="after" name="After Mitigation" fill="#1A3C5E" radius={[4, 4, 0, 0]} />
               </BarChart>
             </ResponsiveContainer>
           </div>
        </div>
      </div>
    </div>
  );
};

export default BiasAudit;
