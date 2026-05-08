import React from 'react';
import { useAuth } from './AuthProvider';
import { LogOut, GraduationCap, LayoutDashboard, UserPlus, BookOpen, UserCircle, Calendar } from 'lucide-react';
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
        { id: 'timetable', label: 'My Timetable', icon: Calendar },
        { id: 'chatbot', label: 'AI Counselor', icon: GraduationCap },
      ];

  return (
    <div className="flex flex-col md:flex-row h-screen overflow-hidden font-sans text-slate-900 bg-[#F3F4F6]">
      {/* Sidebar - Desktop Only */}
      <aside className="hidden md:flex w-60 bg-slate-900 text-slate-300 flex-col border-r border-slate-800 shrink-0">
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

      {/* Bottom Navigation - Mobile Only */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 flex justify-around items-center z-40 px-2 pt-2 pb-safe">
        {menuItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={cn(
              "flex flex-col items-center gap-1 p-2 min-w-[70px]",
              activeTab === item.id ? "text-blue-400" : "text-slate-500"
            )}
          >
            <item.icon className={cn("w-5 h-5", activeTab === item.id && "animate-pulse")} />
            <span className="text-[10px] font-bold uppercase tracking-tighter">{item.label.split(' ')[0]}</span>
            {activeTab === item.id && <div className="w-1 h-1 bg-blue-400 rounded-full mt-0.5" />}
          </button>
        ))}
        <button 
          onClick={logout}
          className="flex flex-col items-center gap-1 p-2 min-w-[70px] text-rose-500"
        >
          <LogOut className="w-5 h-5" />
          <span className="text-[10px] font-bold uppercase tracking-tighter">Exit</span>
        </button>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        <header className="h-14 md:h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 md:px-8 shrink-0">
          <div className="flex items-center space-x-2 md:space-x-4">
             <h1 className="md:hidden text-slate-900 font-black tracking-tight text-lg mr-2">VTU</h1>
             <div className="text-[10px] md:text-sm text-slate-500">
               <span className="hidden sm:inline">Year:</span> <span className="font-semibold text-slate-800">23-24</span>
             </div>
             <div className="h-3 md:h-4 w-[1px] bg-slate-200"></div>
             <div className="text-[10px] md:text-sm text-slate-500 capitalize truncate max-w-[100px]">{activeTab.replace('-', ' ')}</div>
          </div>
          
          <div className="flex items-center space-x-4">
            <div className="relative hidden sm:block">
               <span className="absolute right-2 top-1.5 px-1.5 py-0.5 bg-slate-200 rounded text-[9px] font-mono text-slate-500">⌘K</span>
               <input 
                type="text" 
                placeholder="Search..." 
                className="bg-slate-100 border-none rounded-md px-4 py-1.5 text-xs w-32 md:w-48 focus:w-64 transition-all outline-none focus:ring-1 ring-blue-400"
              />
            </div>
            <div className="w-8 h-8 md:hidden rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-xs">
              {profile?.displayName?.[0]}
            </div>
          </div>
        </header>

        <div className="flex-1 p-4 md:p-6 space-y-6 overflow-y-auto custom-scrollbar">
          {children}
        </div>
      </main>
    </div>
  );
};
