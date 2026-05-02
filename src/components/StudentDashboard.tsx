import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Marks, Attendance, Subject, StudentProfile } from '../types';
import { useAuth } from './AuthProvider';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { MessageSquare, Zap, Target, BookOpen, AlertCircle, TrendingUp, BarChart3 } from 'lucide-react';
import { AIChatbot } from './AIChatbot';
import { motion } from 'motion/react';
import { cn } from '../lib/utils';

export const StudentDashboard: React.FC<{ activeTab: string }> = ({ activeTab }) => {
  const { user, profile } = useAuth();
  const [marks, setMarks] = useState<Marks[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [studentInfo, setStudentInfo] = useState<StudentProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) fetchData();
  }, [user]);

  const fetchData = async () => {
    try {
      const marksSnap = await getDocs(query(collection(db, 'marks'), where('studentId', '==', user?.uid)));
      const attSnap = await getDocs(query(collection(db, 'attendance'), where('studentId', '==', user?.uid)));
      const subSnap = await getDocs(collection(db, 'subjects'));
      const profileSnap = await getDocs(query(collection(db, 'students'), where('uid', '==', user?.uid)));

      setMarks(marksSnap.docs.map(d => ({ ...d.data(), id: d.id } as any)));
      setAttendance(attSnap.docs.map(d => ({ ...d.data(), id: d.id } as any)));
      setSubjects(subSnap.docs.map(d => ({ ...d.data(), id: d.id } as any)));
      
      if (!profileSnap.empty) {
        setStudentInfo(profileSnap.docs[0].data() as StudentProfile);
      }
    } catch (error) {
      console.error("Error student data:", error);
    } finally {
      setLoading(false);
    }
  };

  const chartData = marks.map(m => {
    const subject = subjects.find(s => s.id === m.subjectId);
    return {
      name: subject?.code || 'Sub',
      ia1: m.ia1,
      ia2: m.ia2,
      ia3: m.ia3,
      avg: (m.ia1 + m.ia2 + m.ia3) / 3
    };
  });

  const attendanceData = attendance.map(a => {
    const subject = subjects.find(s => s.id === a.subjectId);
    return {
      name: subject?.code || 'Sub',
      percentage: a.percentage
    };
  });

  const overallIAAvg = chartData.length > 0 
    ? Math.round(chartData.reduce((acc, curr) => acc + curr.avg, 0) / chartData.length)
    : 0;
  
  const overallAttenAvg = attendanceData.length > 0
    ? Math.round(attendanceData.reduce((acc, curr) => acc + curr.percentage, 0) / attendanceData.length)
    : 0;

  if (loading) return <div className="flex justify-center p-12">Loading Performance Data...</div>;

  return (
    <div className="space-y-6">
      {activeTab === 'dashboard' && (
        <div className="grid grid-cols-4 lg:grid-cols-4 gap-4">
           {/* Performance Indices */}
           <div className="col-span-4 bg-white border border-slate-200 rounded-lg p-5 flex items-center justify-between shadow-sm relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-1 opacity-[0.03] scale-[4] pointer-events-none group-hover:scale-[4.5] transition-transform duration-700">
                <Target className="w-24 h-24 text-slate-900" />
              </div>
              <div className="flex items-center gap-12 relative z-10">
                <div className="border-r border-slate-100 pr-12">
                   <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 flex items-center gap-2">
                     <div className="w-1.5 h-1.5 rounded-full bg-blue-500"></div>
                     Aggregated Score
                   </p>
                   <div className="flex items-baseline gap-2">
                      <span className="text-4xl font-mono font-bold text-slate-900 tracking-tighter">{overallIAAvg}%</span>
                      <span className="text-[9px] font-bold text-slate-400 uppercase">Avg IA</span>
                   </div>
                </div>
                <div>
                   <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 flex items-center gap-2">
                     <div className={cn("w-1.5 h-1.5 rounded-full", overallAttenAvg < 75 ? "bg-red-500" : "bg-emerald-500")}></div>
                     Global Attendance
                   </p>
                   <div className="flex items-baseline gap-2">
                      <span className={cn("text-4xl font-mono font-bold tracking-tighter", overallAttenAvg < 75 ? "text-red-500" : "text-slate-900")}>
                        {overallAttenAvg}%
                      </span>
                      <span className="text-[9px] font-bold text-slate-400 uppercase">Registry Status</span>
                   </div>
                </div>
              </div>

              <div className="text-right flex flex-col items-end gap-2">
                <div className={cn(
                  "px-3 py-1 rounded text-[9px] font-bold uppercase tracking-tighter",
                  overallIAAvg >= 75 ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"
                )}>
                  {overallIAAvg >= 75 ? "Elite Standing" : "Standard Standing"}
                </div>
                <p className="text-[9px] text-slate-400 font-medium italic">Computed from {subjects.length} modules</p>
              </div>
           </div>

           {/* Summary Cards - Grid of 4 */}
           <PerformanceCard icon={Target} title="Internal Avg" value={`${overallIAAvg}%`} color="blue" />
           <PerformanceCard icon={BookOpen} title="Credits" value="24" color="purple" />
           <PerformanceCard icon={Zap} title="Attendance" value={`${overallAttenAvg}%`} color="emerald" />
           <PerformanceCard icon={AlertCircle} title="Backlogs" value="00" color="rose" />

          {/* Marks Chart */}
          <div className="lg:col-span-2 bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-4 flex items-center gap-2">
              <BarChart3 className="w-3.5 h-3.5 text-blue-500" />
              IA PROGRESS GRID
            </h3>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} barGap={2}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '4px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '10px' }}
                  />
                  <Bar dataKey="ia1" fill="#3b82f6" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="ia2" fill="#8b5cf6" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Attendance Line Chart */}
          <div className="lg:col-span-2 bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-4 flex items-center gap-2">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
              ATTENDANCE PULSE
            </h3>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={attendanceData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                  <Tooltip 
                    contentStyle={{ borderRadius: '4px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '10px' }}
                  />
                  <Line type="monotone" dataKey="percentage" stroke="#10b981" strokeWidth={2} dot={{ r: 3, fill: '#10b981' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="col-span-4 bg-emerald-50 p-3 rounded border border-emerald-100 flex items-center justify-between">
             <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500 text-white rounded text-xs font-bold font-mono">OK</div>
                <p className="text-[10px] font-bold text-emerald-800 uppercase tracking-tighter">Academic Status: Good Standing. Attendance threshold maintained.</p>
             </div>
             <button onClick={() => fetchData()} className="text-[10px] bg-emerald-600 text-white px-3 py-1 rounded font-bold transition-all hover:bg-emerald-700 uppercase tracking-widest">Refresh Data</button>
          </div>
        </div>
      )}

      {activeTab === 'chatbot' && (
        <AIChatbot marks={marks} attendance={attendance} profile={studentInfo} subjects={subjects} />
      )}
    </div>
  );
};

const PerformanceCard = ({ icon: Icon, title, value, color }: any) => {
  const accentMap: any = {
    blue: "text-blue-500",
    purple: "text-purple-500",
    emerald: "text-emerald-500",
    rose: "text-red-500",
  };
  return (
    <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col justify-between">
      <div className="flex justify-between items-start">
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest leading-none">{title}</p>
        <Icon className={cn("w-3.5 h-3.5 opacity-40", accentMap[color])} />
      </div>
      <div className="mt-4">
        <p className={cn("text-2xl font-mono font-bold leading-none tracking-tighter", accentMap[color])}>{value}</p>
        <div className="h-1 w-full bg-slate-100 mt-3 rounded-full overflow-hidden">
           <div className={cn("h-full w-2/3 rounded-full opacity-60", color === 'blue' ? 'bg-blue-500' : color === 'purple' ? 'bg-purple-500' : color === 'rose' ? 'bg-red-500' : 'bg-emerald-500')}></div>
        </div>
      </div>
    </div>
  );
};
