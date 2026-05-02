import React from 'react';
import { useAuth } from './AuthProvider';
import { LogOut, GraduationCap, LayoutDashboard, UserPlus, BookOpen, UserCircle } from 'lucide-react';
import { cn } from '../lib/utils';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export const AppLayout: React.FC<LayoutProps> = ({ children, activeTab, setActiveTab }) => {
  const { profile, logout } = useAuth();

  const isTeacher = profile?.role === 'teacher';

  const menuItems = isTeacher 
    ? [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'students', label: 'Student Directory', icon: UserPlus },
        { id: 'marks', label: 'Marks Entry', icon: BookOpen },
        { id: 'attendance', label: 'Attendance', icon: UserCircle },
      ]
    : [
        { id: 'dashboard', label: 'My Performance', icon: LayoutDashboard },
        { id: 'chatbot', label: 'AI Counselor', icon: GraduationCap },
      ];

  return (
    <div className="flex h-screen overflow-hidden font-sans text-slate-900 bg-[#F3F4F6]">
      {/* Sidebar - High Density Dark Slate */}
      <aside className="w-60 bg-slate-900 text-slate-300 flex flex-col border-r border-slate-800 shrink-0">
        <div className="p-6 border-b border-slate-800">
          <h1 className="text-white font-bold tracking-tighter text-xl flex items-center gap-1">
            VTU<span className="text-blue-500 font-normal">Manage</span>
          </h1>
          <p className="text-[10px] uppercase tracking-widest opacity-50 mt-1">Academic Architect Pro</p>
        </div>

        <nav className="flex-1 py-4 overflow-y-auto">
          <div className="px-6 py-2 text-[11px] uppercase font-semibold text-slate-500 tracking-wider">Navigation</div>
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={cn(
                "w-full flex items-center px-6 py-3 transition-all duration-200 text-sm",
                activeTab === item.id 
                  ? "bg-blue-600 text-white border-r-4 border-white shadow-lg shadow-blue-900/50" 
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              )}
            >
              <item.icon className="w-4 h-4 mr-3 opacity-80" />
              <span className="font-medium">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800 bg-slate-900/50">
          <div className="flex items-center space-x-3 mb-4 px-2">
            <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white font-bold text-xs shadow-inner">
              {profile?.displayName?.[0] || 'U'}
            </div>
            <div className="flex-1 overflow-hidden">
              <p className="text-xs font-semibold text-white truncate leading-tight">{profile?.displayName}</p>
              <p className="text-[10px] text-slate-500 truncate">{isTeacher ? 'Lecturer - Dept. CSE' : 'Student (VTU)'}</p>
            </div>
          </div>
          <button 
            onClick={logout}
            className="w-full flex items-center gap-2 px-2 py-2 text-[11px] font-bold text-red-400 hover:text-red-300 hover:bg-red-400/10 rounded transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>TERMINATE SESSION</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-8 shrink-0">
          <div className="flex items-center space-x-4">
             <div className="text-sm text-slate-500">Academic Year: <span className="font-semibold text-slate-800">2023-24</span></div>
             <div className="h-4 w-[1px] bg-slate-200"></div>
             <div className="text-sm text-slate-500 capitalize">{activeTab.replace('-', ' ')}</div>
          </div>
          
          <div className="flex items-center space-x-4">
            <div className="relative">
               <span className="absolute right-2 top-1.5 px-1.5 py-0.5 bg-slate-200 rounded text-[9px] font-mono text-slate-500">⌘K</span>
               <input 
                type="text" 
                placeholder="Search resources..." 
                className="bg-slate-100 border-none rounded-md px-4 py-1.5 text-xs w-48 focus:w-64 transition-all outline-none focus:ring-1 ring-blue-400"
              />
            </div>
          </div>
        </header>

        <div className="flex-1 p-6 space-y-6 overflow-y-auto">
          {children}
        </div>
      </main>
    </div>
  );
};
