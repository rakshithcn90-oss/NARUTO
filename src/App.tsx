import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './components/AuthProvider';
import { AppLayout } from './components/Layout';
import { TeacherDashboard } from './components/TeacherDashboard';
import { StudentDashboard } from './components/StudentDashboard';
import { GraduationCap, ArrowRight, CheckCircle, ShieldCheck, Zap, AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { collection, getDocs, addDoc } from 'firebase/firestore';
import { db } from './lib/firebase';
import { cn } from './lib/utils';

const AppContent: React.FC = () => {
  const { user, profile, loading, signIn, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');

  // Simple seeding for demo purposes
  useEffect(() => {
    const seed = async () => {
      const subSnap = await getDocs(collection(db, 'subjects'));
      if (subSnap.empty) {
        const defaultSubjects = [
          { code: 'CS41', name: 'Analysis of Algorithms', semester: 4 },
          { code: 'CS42', name: 'Software Engineering', semester: 4 },
          { code: 'CS44', name: 'Theory of Computation', semester: 4 },
        ];
        for (const sub of defaultSubjects) {
          await addDoc(collection(db, 'subjects'), sub);
        }
      }
    };
    if (user && profile?.role === 'teacher') seed();
  }, [user, profile]);

  if (loading) {
    return (
      <div className="h-screen w-full flex items-center justify-center bg-slate-950">
        <div className="flex flex-col items-center gap-4">
          <div className="p-4 bg-blue-600/20 rounded-2xl animate-pulse">
            <GraduationCap className="w-12 h-12 text-blue-500" />
          </div>
          <div className="flex gap-1">
            <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
            <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
            <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce"></div>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 text-white font-sans selection:bg-blue-500/30 overflow-hidden relative">
        {/* Background Gradients */}
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-600/10 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2" />
        <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-indigo-600/10 blur-[120px] rounded-full translate-y-1/2 -translate-x-1/2" />

        <div className="relative z-10 container mx-auto px-6 py-24 flex flex-col items-center text-center">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-sm font-semibold mb-8"
          >
            <Zap className="w-4 h-4 fill-current" />
            AI-Powered Student Management
          </motion.div>

          <motion.h1 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-5xl md:text-7xl font-black mb-6 tracking-tight bg-gradient-to-b from-white to-white/60 bg-clip-text text-transparent"
          >
            Revolutionizing VTU <br /> <span className="text-blue-500">Student Success</span>
          </motion.h1>

          <motion.p 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-gray-400 text-lg md:text-xl max-w-2xl mb-12 leading-relaxed"
          >
            A unified platform for lecturers to manage performance and for students to unlock academic excellence through AI-driven insights.
          </motion.p>

          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-2xl"
          >
            <RoleCard 
              title="I am a Lecturer" 
              description="Manage IA marks, attendance, and track student growth patterns."
              onClick={() => signIn('teacher')}
              role="teacher"
            />
            <RoleCard 
              title="I am a Student" 
              description="Get deep performance insights, study tips and tracking."
              onClick={() => signIn('student')}
              role="student"
            />
          </motion.div>

          <div className="mt-24 grid grid-cols-1 md:grid-cols-3 gap-12 text-left max-w-5xl w-full">
             <Feature icon={ShieldCheck} title="Verified Data" text="Freeze marks to ensure data integrity once assessments are finalized." />
             <Feature icon={CheckCircle} title="Smart Alerts" text="Automated communication for low attendance and performance drops." />
             <Feature icon={GraduationCap} title="AI Counseling" text="Personalized GPT-powered feedback for every student based on module data." />
          </div>
        </div>
      </div>
    );
  }

  if (user && !profile) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-slate-950 text-white p-6">
        <div className="max-w-md text-center space-y-6">
           <div className="w-16 h-16 bg-blue-600/20 rounded-full flex items-center justify-center mx-auto">
             <ShieldCheck className="w-8 h-8 text-blue-500" />
           </div>
           <h2 className="text-2xl font-bold uppercase tracking-tight">Finalizing Authentication</h2>
           <p className="text-slate-400 text-sm leading-relaxed">
             We're setting up your workspace. If this takes longer than a few seconds, please try signing in again.
           </p>
           <button 
            onClick={() => window.location.reload()}
            className="px-6 py-2 bg-blue-600 rounded font-bold text-xs uppercase tracking-widest hover:bg-blue-700 transition-all"
           >
             Retry Session
           </button>
        </div>
      </div>
    );
  }

  return (
    <AppLayout activeTab={activeTab} setActiveTab={setActiveTab}>
      {profile?.role === 'teacher' ? (
        <TeacherDashboard activeTab={activeTab} />
      ) : profile?.role === 'student' ? (
        <StudentDashboard activeTab={activeTab} />
      ) : (
        <div className="flex flex-col items-center justify-center h-full space-y-4">
           <AlertCircle className="w-12 h-12 text-amber-500" />
           <div className="text-center">
             <h3 className="text-lg font-bold text-slate-800">Authorization Mismatch</h3>
             <p className="text-sm text-slate-500 max-w-xs mx-auto mt-2">
               Your account is recognized but doesn't have an assigned role. Please try signing in again and selecting your role carefully.
             </p>
           </div>
           <button 
            onClick={() => logout()}
            className="px-6 py-2 bg-slate-900 text-white rounded font-bold text-xs uppercase tracking-widest hover:bg-black transition-all"
           >
             Reset Session
           </button>
        </div>
      )}
    </AppLayout>
  );
};

const RoleCard = ({ title, description, onClick, role }: any) => (
  <button 
    onClick={onClick}
    className="group relative text-left p-8 rounded-lg bg-white/5 border border-white/10 hover:border-blue-500/50 hover:bg-white/10 transition-all duration-300 shadow-xl"
  >
    <div className={cn(
      "w-12 h-12 rounded flex items-center justify-center mb-6 transition-transform group-hover:scale-105",
      role === 'teacher' ? "bg-blue-600 shadow-blue-900/50" : "bg-indigo-600 shadow-indigo-900/50"
    )}>
      {role === 'teacher' ? <ShieldCheck className="w-6 h-6" /> : <GraduationCap className="w-6 h-6" />}
    </div>
    <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500 mb-2 opacity-60">Authentication Required</div>
    <h3 className="text-xl font-bold mb-2 group-hover:text-blue-400 transition-colors uppercase tracking-tight">{title}</h3>
    <p className="text-sm text-gray-400 leading-relaxed font-sans">{description}</p>
    <ArrowRight className="absolute bottom-8 right-8 w-5 h-5 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
  </button>
);

const Feature = ({ icon: Icon, title, text }: any) => (
  <div className="space-y-4">
    <div className="flex items-center gap-3">
      <div className="w-8 h-8 rounded bg-blue-500/10 flex items-center justify-center border border-blue-500/20">
        <Icon className="w-4 h-4 text-blue-400" />
      </div>
      <h4 className="font-bold text-sm uppercase tracking-wider">{title}</h4>
    </div>
    <p className="text-gray-500 leading-relaxed text-xs border-l border-slate-800 pl-4">{text}</p>
  </div>
);

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
