import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { Users, Scale, LayoutDashboard, Database } from 'lucide-react';
import Dashboard from './pages/Dashboard';
import EmployeeDetail from './pages/EmployeeDetail';
import BiasAudit from './pages/BiasAudit';
import ModelCompare from './pages/ModelCompare';

const Sidebar = () => {
  const location = useLocation();

  const navItems = [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/bias-audit', label: 'Fairness Audit', icon: Scale },
    { path: '/model-compare', label: 'Models', icon: Database },
  ];

  return (
    <div className="w-64 bg-[#1A3C5E] text-white min-h-screen flex flex-col shadow-xl">
      <div className="p-6 border-b border-white/10 flex items-center gap-3">
        <Users className="w-8 h-8 text-blue-300" />
        <h1 className="text-2xl font-bold tracking-tight">HR Compass</h1>
      </div>
      
      <nav className="flex-1 p-4 space-y-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path || (item.path !== '/' && location.pathname.startsWith(item.path));
          
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200 ${
                isActive 
                  ? 'bg-white/10 text-white font-medium border-l-4 border-blue-400' 
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      
      <div className="p-6 border-t border-white/10 text-sm text-slate-400 text-center">
        Responsible AI Engine v1.0
      </div>
    </div>
  );
};

function App() {
  return (
    <Router>
      <div className="flex bg-slate-50 min-h-screen font-sans text-slate-800">
        <Sidebar />
        <main className="flex-1 p-8 overflow-y-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/employee/:id" element={<EmployeeDetail />} />
            <Route path="/bias-audit" element={<BiasAudit />} />
            <Route path="/model-compare" element={<ModelCompare />} />
          </Routes>
        </main>
      </div>
    </Router>
  );
}

export default App;
