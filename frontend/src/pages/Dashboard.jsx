import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { AlertTriangle, Users, Activity, Loader2 } from 'lucide-react';

const API_BASE = 'http://localhost:8000';

const Dashboard = () => {
  const [employees, setEmployees] = useState([]);
  const [deptStats, setDeptStats] = useState([]);
  const [globalImportance, setGlobalImportance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const [empRes, deptRes, impRes] = await Promise.all([
          axios.get(`${API_BASE}/employees`),
          axios.get(`${API_BASE}/department-stats`),
          axios.get(`${API_BASE}/global-importance`)
        ]);
        
        setEmployees(empRes.data.employees);
        setDeptStats(deptRes.data.department_stats);
        setGlobalImportance(impRes.data.top_features);
      } catch (err) {
        setError('Failed to load dashboard data. Ensure backend is running.');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  if (loading) return <div className="flex h-64 items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-blue-500" /></div>;
  if (error) return <div className="p-4 bg-red-100 text-red-700 rounded-lg">{error}</div>;

  const highRiskCount = employees.filter(e => e.risk_score > 70).length;
  const avgRisk = employees.length ? (employees.reduce((acc, curr) => acc + curr.risk_score, 0) / employees.length).toFixed(1) : 0;
  
  const filteredEmployees = employees.filter(e => 
    e.name.toLowerCase().includes(search.toLowerCase()) || 
    e.department.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-slate-800">Retention Dashboard</h1>
        <p className="text-slate-500">Overview of employee attrition risk across the organization</p>
      </header>
      
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="p-3 bg-blue-100 text-blue-600 rounded-lg"><Users className="w-6 h-6" /></div>
          <div>
            <p className="text-sm font-medium text-slate-500">Total Employees</p>
            <p className="text-2xl font-bold text-slate-800">{employees.length}</p>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="p-3 bg-red-100 text-red-600 rounded-lg"><AlertTriangle className="w-6 h-6" /></div>
          <div>
            <p className="text-sm font-medium text-slate-500">High Risk Employees</p>
            <p className="text-2xl font-bold text-slate-800">{highRiskCount}</p>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100 flex items-center gap-4">
          <div className="p-3 bg-amber-100 text-amber-600 rounded-lg"><Activity className="w-6 h-6" /></div>
          <div>
            <p className="text-sm font-medium text-slate-500">Avg Risk Score</p>
            <p className="text-2xl font-bold text-slate-800">{avgRisk}%</p>
          </div>
        </div>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Dept Heatmap */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
          <h2 className="text-lg font-bold mb-4">Department Attrition Trends</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptStats} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="department" axisLine={false} tickLine={false} tick={{fill: '#64748b'}} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b'}} />
                <Tooltip cursor={{fill: '#f8fafc'}} contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}} />
                <Bar dataKey="actual_attrition_rate" name="Historical Attrition %" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="avg_risk_score" name="Avg Predicted Risk %" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Global SHAP */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-100">
          <h2 className="text-lg font-bold mb-4">Top Attrition Drivers (Global)</h2>
          <div className="h-64">
             <ResponsiveContainer width="100%" height="100%">
               <BarChart layout="vertical" data={globalImportance} margin={{ top: 5, right: 30, left: 60, bottom: 5 }}>
                 <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                 <XAxis type="number" axisLine={false} tickLine={false} tick={{fill: '#64748b'}} />
                 <YAxis type="category" dataKey="feature" axisLine={false} tickLine={false} tick={{fill: '#1e293b', fontSize: 12}} width={120} />
                 <Tooltip cursor={{fill: '#f8fafc'}} formatter={(val) => val.toFixed(3)} />
                 <Bar dataKey="importance" name="Abs. SHAP Impact" fill="#1A3C5E" radius={[0, 4, 4, 0]} />
               </BarChart>
             </ResponsiveContainer>
          </div>
        </div>
      </div>
      
      {/* Employee Table */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center">
            <h2 className="text-lg font-bold text-slate-800">Employee Risk Registry</h2>
            <input 
              type="text" 
              placeholder="Search by name or dept..." 
              className="px-4 py-2 border border-slate-200 rounded-lg text-sm w-64 focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-slate-500 uppercase font-medium">
              <tr>
                <th className="px-6 py-4">Employee</th>
                <th className="px-6 py-4">Department</th>
                <th className="px-6 py-4">Risk Bar</th>
                <th className="px-6 py-4 text-center">Risk Level</th>
                <th className="px-6 py-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEmployees.slice(0, 50).map((emp) => ( // Paginate to top 50 for demo
                <tr key={emp.employee_id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4 font-medium text-slate-800">{emp.name}</td>
                  <td className="px-6 py-4">{emp.department}</td>
                  <td className="px-6 py-4">
                     <div className="w-full bg-slate-200 rounded-full h-2.5 max-w-[120px]">
                        <div 
                          className={`h-2.5 rounded-full ${emp.risk_score > 70 ? 'bg-red-500' : emp.risk_score > 30 ? 'bg-amber-500' : 'bg-green-500'}`} 
                          style={{width: `${emp.risk_score}%`}}
                        ></div>
                      </div>
                  </td>
                  <td className="px-6 py-4 text-center">
                     <span className={`px-2.5 py-1 rounded-full text-xs font-semibold
                        ${emp.risk_level === 'High' ? 'bg-red-100 text-red-700' : 
                          emp.risk_level === 'Medium' ? 'bg-amber-100 text-amber-700' : 
                          'bg-green-100 text-green-700'}`}>
                        {emp.risk_level}
                     </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button 
                      onClick={() => navigate(`/employee/${emp.employee_id}`)}
                      className="text-blue-600 hover:text-blue-800 font-medium hover:underline"
                    >
                      View Explanations
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredEmployees.length === 0 && (
             <div className="p-8 text-center text-slate-500">No employees found matching criteria.</div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
