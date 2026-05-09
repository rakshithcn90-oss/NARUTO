import React, { useState, useEffect } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CollectionReference, collection, query, where, getDocs, doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Marks, Attendance, Subject, StudentProfile, Timetable } from '../types';
import { useAuth } from './AuthProvider';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { MessageSquare, Zap, Target, BookOpen, AlertCircle, TrendingUp, BarChart3, ChevronDown, ChevronUp, Sparkles, Activity, ShieldCheck, ArrowRight, Download, Calendar, Clock } from 'lucide-react';
import { AIChatbot } from './AIChatbot';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { analyzeSubject } from '../services/geminiService';

export const StudentDashboard: React.FC<{ activeTab: string }> = ({ activeTab }) => {
  const { user, profile } = useAuth();
  const [marks, setMarks] = useState<Marks[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [studentInfo, setStudentInfo] = useState<StudentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedSubject, setExpandedSubject] = useState<string | null>(null);
  const [subjectInsights, setSubjectInsights] = useState<Record<string, string>>({});
  const [insightLoading, setInsightLoading] = useState<Record<string, boolean>>({});
  const [timetable, setTimetable] = useState<Timetable | null>(null);

  const [linkingUSN, setLinkingUSN] = useState('');
  const [isLinking, setIsLinking] = useState(false);

  useEffect(() => {
    if (user) fetchData();
  }, [user]);

  const fetchData = async () => {
    try {
      setError(null);
      // 1. Find profile by UID
      const profileSnap = await getDocs(query(collection(db, 'students'), where('uid', '==', user?.uid)));
      
      if (!profileSnap.empty) {
        const studentProfile = { ...profileSnap.docs[0].data(), id: profileSnap.docs[0].id } as StudentProfile;
        setStudentInfo(studentProfile);

        // 2. Query marks and attendance by USN
        const marksSnap = await getDocs(query(collection(db, 'marks'), where('studentId', '==', studentProfile.usn)));
        const attSnap = await getDocs(query(collection(db, 'attendance'), where('studentId', '==', studentProfile.usn)));
        const subSnap = await getDocs(collection(db, 'subjects'));
        
        setMarks(marksSnap.docs.map(d => ({ ...d.data(), id: d.id } as any)));
        setAttendance(attSnap.docs.map(d => ({ ...d.data(), id: d.id } as any)));
        
        const allSubjects = subSnap.docs.map(d => ({ ...d.data(), id: d.id } as any));
        setSubjects(allSubjects.filter((s: any) => s.code !== 'CS43' && s.code !== '21CS43'));

        // 3. Fetch Timetable
        const timetableId = `${studentProfile.branch}-${studentProfile.semester}`;
        const timeSnap = await getDoc(doc(db, 'timetables', timetableId));
        if (timeSnap.exists()) {
          setTimetable(timeSnap.data() as Timetable);
        }
      } else {
        // No linked profile found
        setStudentInfo(null);
      }
    } catch (err: any) {
      console.error("Error student data:", err);
      if (err?.message?.includes('permission') || err?.message?.includes('Missing or insufficient')) {
        setError("Lacking access to academic registry. Please ensure your identity is linked correctly.");
      } else {
        setError("Connectivity issues detected. Please check your network.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLinkProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !linkingUSN) return;
    
    setIsLinking(true);
    try {
      const usnUpper = linkingUSN.toUpperCase();
      const studentSnap = await getDocs(query(collection(db, 'students'), where('usn', '==', usnUpper)));
      
      if (studentSnap.empty) {
        alert("Seat Number (USN) not found in registry. Please contact your lecturer.");
        return;
      }

      const docRef = doc(db, 'students', studentSnap.docs[0].id);
      const studentData = studentSnap.docs[0].data();

      // Check if already linked to someone else (unless it's just the initial state where uid == usn)
      if (studentData.uid !== usnUpper && studentData.uid !== user.uid) {
        alert("This record is already linked to another account.");
        return;
      }

      await setDoc(docRef, {
        uid: user.uid,
        updatedAt: serverTimestamp()
      }, { merge: true });

      alert("Profile successfully linked!");
      fetchData();
    } catch (error) {
      console.error("Linking Error:", error);
      alert("Failed to link profile. Please try again.");
    } finally {
      setIsLinking(false);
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

  const getInsight = async (subject: Subject, sMarks: Marks | undefined, sAtt: Attendance | undefined) => {
    if (subjectInsights[subject.id] || insightLoading[subject.id]) return;
    
    setInsightLoading(prev => ({ ...prev, [subject.id]: true }));
    try {
      const insight = await analyzeSubject(subject, sMarks, sAtt);
      setSubjectInsights(prev => ({ ...prev, [subject.id]: insight }));
    } catch (error) {
      console.error("Error generating insight:", error);
    } finally {
      setInsightLoading(prev => ({ ...prev, [subject.id]: false }));
    }
  };

  const exportPDF = () => {
    const doc = new jsPDF();
    
    // Styled Header
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(0, 0, 210, 40, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.text("ACADEMIC PERFORMANCE REPORT", 105, 20, { align: 'center' });
    
    doc.setFontSize(10);
    doc.text(`${studentInfo?.studentName} | ${studentInfo?.usn} | ${studentInfo?.branch} Semester ${studentInfo?.semester}`, 105, 30, { align: 'center' });
    
    // Metrics 
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(14);
    doc.text("OVERALL METRICS", 14, 55);
    
    autoTable(doc, {
      startY: 60,
      head: [['Metric', 'Score']],
      body: [
        ['Overall IA Average', `${overallIAAvg}%`],
        ['Global Attendance', `${overallAttenAvg}%`],
        ['Registry Standing', overallIAAvg >= 75 ? 'ELITE' : 'STANDARD'],
      ],
      theme: 'striped',
      headStyles: { fillColor: [59, 130, 246] }
    });

    // Detailed Breakdown
    doc.text("SUBJECT-WISE ANALYSIS", 14, (doc as any).lastAutoTable.finalY + 15);
    
    const subjectDetails = subjects.map(s => {
      const sMarks = marks.find(m => m.subjectId === s.id);
      const sAtt = attendance.find(a => a.subjectId === s.id);
      const avg = sMarks ? (sMarks.ia1 + sMarks.ia2 + sMarks.ia3) / 3 : 0;
      return [
        s.code,
        s.name,
        avg.toFixed(1),
        `${sAtt?.percentage || 0}%`
      ];
    });

    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 20,
      head: [['Code', 'Subject Name', 'IA Avg', 'Attendance']],
      body: subjectDetails,
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42] }
    });

    // Timetable mention
    if (timetable) {
      doc.addPage();
      doc.text("ACADEMIC TIMETABLE", 14, 20);
      
      const timetableData: any[] = [];
      const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      
      days.forEach(dayName => {
        const daySchedule = timetable.schedules.find(s => s.day === dayName);
        if (daySchedule && daySchedule.slots.length > 0) {
          daySchedule.slots.forEach(slot => {
            const sub = subjects.find(s => s.id === slot.subjectId);
            timetableData.push([dayName, `${slot.startTime} - ${slot.endTime}`, sub?.code || '---', sub?.name || '---']);
          });
        }
      });

      autoTable(doc, {
        startY: 30,
        head: [['Day', 'Time', 'Code', 'Subject']],
        body: timetableData,
        theme: 'striped'
      });
    }

    doc.save(`VTU_Report_${studentInfo?.usn}.pdf`);
  };

  if (loading) return (
    <div className="h-64 flex flex-col items-center justify-center gap-4">
      <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      <p className="text-xs font-bold text-slate-400">SYNCHRONIZING ACADEMIC RECORDS...</p>
    </div>
  );

  if (error) return (
    <div className="max-w-md mx-auto mt-12 p-8 bg-white rounded-2xl shadow-xl border border-rose-100 text-center">
       <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8 text-rose-500" />
       </div>
       <h3 className="text-lg font-bold text-slate-900">Synchronization Failed</h3>
       <p className="text-sm text-slate-500 mt-2">{error}</p>
       <button 
        onClick={() => fetchData()}
        className="mt-6 px-6 py-2 bg-slate-900 text-white rounded-lg font-bold text-xs uppercase tracking-widest hover:bg-black transition-all"
       >
         Retry Connection
       </button>
    </div>
  );

  if (!studentInfo && !loading) {
    return (
      <div className="max-w-md mx-auto mt-12 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden">
        <div className="p-8 bg-gradient-to-br from-slate-900 to-slate-800 text-white text-center">
          <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-white/10">
            <ShieldCheck className="w-8 h-8 text-blue-400" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Access Control</h2>
          <p className="text-slate-400 text-sm mt-2">Unrecognized biometric or identity token.</p>
        </div>
        <div className="p-8 space-y-6">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-tight">Identity Verification Required</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Your account is signed in but your university records are not linked. Provide your official USN to establish a secure link.
            </p>
          </div>
          
          <form onSubmit={handleLinkProfile} className="space-y-4">
             <div className="space-y-1.5">
               <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">University Seat Number (USN)</label>
               <div className="relative">
                  <Target className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input 
                    type="text" 
                    placeholder="1VT20CS001"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:ring-2 ring-blue-500/20 outline-none transition-all"
                    value={linkingUSN}
                    onChange={e => setLinkingUSN(e.target.value)}
                    required
                  />
               </div>
             </div>
             <button 
              disabled={isLinking}
              className={cn(
                "w-full py-4 bg-blue-600 text-white rounded-xl font-bold text-sm shadow-lg shadow-blue-900/20 hover:bg-blue-700 active:scale-[0.98] transition-all flex items-center justify-center gap-2",
                isLinking && "opacity-50 cursor-not-allowed"
              )}
             >
                {isLinking ? "Verifying..." : "Establish Secure Link"}
                {!isLinking && <ArrowRight className="w-4 h-4" />}
             </button>
          </form>

          <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 flex gap-3">
             <AlertCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
             <p className="text-[10px] text-slate-500 leading-loose uppercase tracking-tighter">
               Manual verification by the department administrator may be required if the data mismatch persists beyond 24 hours.
             </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {activeTab === 'dashboard' && (
        <div className="space-y-8">
          {/* Performance Overview Hero */}
           <div className="bg-white border border-slate-200 rounded-2xl p-4 md:p-8 flex flex-col md:flex-row items-center justify-between shadow-sm relative overflow-hidden group">
              <div className="absolute -top-12 -right-12 opacity-[0.03] scale-[2.5] pointer-events-none transition-transform duration-700 group-hover:rotate-12">
                <Target className="w-64 h-64 text-slate-900" />
              </div>

              <div className="flex flex-col md:flex-row items-center gap-12 relative z-10 w-full">
                <div className="flex-1 space-y-4 text-center md:text-left">
                   <div className="space-y-1">
                     <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tighter leading-none">{studentInfo?.studentName}</h1>
                     <p className="text-[10px] font-mono font-bold text-blue-600 tracking-[0.2em]">{studentInfo?.usn} | {studentInfo?.branch} | SEM {studentInfo?.semester}</p>
                   </div>
                   
                   <div className="pt-4 border-t border-slate-100">
                     <h2 className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-3">Academic Index</h2>
                     <div className="flex flex-col md:flex-row items-center md:items-end gap-3 justify-center md:justify-start">
                        <span className="text-6xl font-mono font-bold text-slate-900 tracking-tighter leading-none">{overallIAAvg}%</span>
                        <div className="flex flex-col items-center md:items-start">
                          <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">Aggregate Score</span>
                          <div className={cn(
                            "mt-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-widest",
                            overallIAAvg >= 75 ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"
                          )}>
                            {overallIAAvg >= 75 ? "Elite Standing" : "Standard Standing"}
                          </div>
                        </div>
                     </div>
                   </div>
                </div>

                <div className="flex-1 space-y-2 text-center md:text-left border-t md:border-t-0 md:border-l border-slate-100 pt-8 md:pt-0 md:pl-12">
                   <h2 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-4">Registry Compliance</h2>
                   <div className="flex flex-col md:flex-row items-center md:items-end gap-3 justify-center md:justify-start">
                      <span className={cn("text-6xl font-mono font-bold tracking-tighter leading-none", overallAttenAvg < 75 ? "text-rose-500" : "text-slate-900")}>
                        {overallAttenAvg}%
                      </span>
                      <div className="flex flex-col items-center md:items-start">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">Global Attendance</span>
                        <div className={cn(
                          "mt-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-widest",
                          overallAttenAvg < 75 ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
                        )}>
                          {overallAttenAvg < 75 ? "Attendance Warning" : "Attendance Met"}
                        </div>
                      </div>
                   </div>
                </div>
              </div>
           </div>

           {/* Summary Grid */}
           <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
             <PerformanceCard icon={Target} title="Internal Avg" value={`${overallIAAvg}%`} color="blue" />
             <PerformanceCard icon={BookOpen} title="Credits" value="24" color="purple" />
             <PerformanceCard icon={Zap} title="Attendance" value={`${overallAttenAvg}%`} color="emerald" />
             <PerformanceCard icon={AlertCircle} title="Backlogs" value="0" color="rose" />
           </div>

           {/* Comparative Analysis */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-widest text-slate-800 mb-8 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-500" />
                Score Distribution
              </h3>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} barGap={4}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8', fontWeight: 600 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8', fontWeight: 600 }} />
                    <Tooltip 
                      cursor={{ fill: '#f8fafc' }}
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontSize: '11px', fontWeight: 600 }}
                    />
                    <Bar dataKey="ia1" fill="#3b82f6" radius={[4, 4, 0, 0]} barSize={12} />
                    <Bar dataKey="ia2" fill="#8b5cf6" radius={[4, 4, 0, 0]} barSize={12} />
                    <Bar dataKey="ia3" fill="#ec4899" radius={[4, 4, 0, 0]} barSize={12} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-widest text-slate-800 mb-8 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-500" />
                Attendance Vector
              </h3>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={attendanceData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8', fontWeight: 600 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8', fontWeight: 600 }} />
                    <Tooltip 
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontSize: '11px', fontWeight: 600 }}
                    />
                    <Line type="monotone" dataKey="percentage" stroke="#10b981" strokeWidth={3} dot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-1 space-y-6">
             <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-100 flex items-center justify-between shadow-sm">
                <div className="flex items-center gap-4">
                   <div className="w-10 h-10 bg-emerald-500 text-white rounded-lg flex items-center justify-center font-bold text-xs ring-4 ring-emerald-500/10">OK</div>
                   <div>
                     <p className="text-[10px] font-bold text-emerald-800 uppercase tracking-widest">Academic Status</p>
                     <p className="text-xs text-emerald-700 font-medium">Good Standing. High registry engagement.</p>
                   </div>
                </div>
                <div className="flex gap-2">
                   <button onClick={() => fetchData()} className="text-[10px] bg-emerald-600 text-white px-4 py-2 rounded-lg font-bold transition-all hover:bg-emerald-700 shadow-md shadow-emerald-600/20 uppercase tracking-widest leading-none">Refresh</button>
                   <button 
                    onClick={exportPDF} 
                    className="text-[10px] bg-slate-900 text-white px-4 py-2 rounded-lg font-bold transition-all hover:bg-black shadow-md uppercase tracking-widest leading-none flex items-center gap-2"
                   >
                     <Download className="w-3 h-3" />
                     Export PDF
                   </button>
                </div>
             </div>
          </div>

          {/* Detailed Subject Breakdown */}
          <div className="col-span-4 space-y-3">
             <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-2 flex items-center gap-2">
               <Activity className="w-3.5 h-3.5 text-indigo-500" />
               Curriculum Breakdown</h3>
             <div className="grid grid-cols-1 gap-3">
                {subjects.map(subject => {
                  const sMarks = marks.find(m => m.subjectId === subject.id);
                  const sAtt = attendance.find(a => a.subjectId === subject.id);
                  const isExpanded = expandedSubject === subject.id;
                  const avg = sMarks ? (sMarks.ia1 + sMarks.ia2 + sMarks.ia3) / 3 : 0;

                  return (
                    <div key={subject.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden transition-all shadow-sm hover:shadow-md">
                      <button 
                        onClick={() => {
                          setExpandedSubject(isExpanded ? null : subject.id);
                          if (!isExpanded) getInsight(subject, sMarks, sAtt);
                        }}
                        className="w-full flex flex-col md:flex-row md:items-center justify-between p-4 md:p-6 hover:bg-slate-50/50 transition-colors gap-4"
                      >
                        <div className="flex items-center gap-5">
                          <div className="w-12 h-12 bg-slate-900 rounded-xl flex items-center justify-center font-mono font-bold text-sm text-white shrink-0">
                             {subject.code}
                          </div>
                          <div className="text-left">
                            <h4 className="text-sm font-extrabold text-slate-800 uppercase tracking-tight">{subject.name}</h4>
                            <div className="flex items-center gap-3 mt-1">
                              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-[0.1em]">Semester {subject.semester}</span>
                              <span className="w-1 h-1 bg-slate-200 rounded-full"></span>
                              <span className="text-[10px] text-indigo-500 font-bold uppercase tracking-[0.1em]">Engineering Core</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between md:justify-end gap-12 border-t md:border-t-0 pt-4 md:pt-0 border-slate-100">
                           <div className="text-right">
                              <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">IA Performance</p>
                              <div className="flex items-center gap-2">
                                <span className={cn("text-lg font-mono font-bold", avg >= 15 ? "text-emerald-600" : "text-slate-900")}>{Math.round(avg)}</span>
                                <span className="text-[10px] text-slate-300 font-bold">/ 20</span>
                              </div>
                           </div>
                           <div className="text-right">
                              <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Attendance</p>
                              <div className="flex items-center gap-2">
                                <span className={cn("text-lg font-mono font-bold", (sAtt?.percentage || 0) < 75 ? "text-rose-500" : "text-emerald-600")}>{sAtt?.percentage || 0}%</span>
                                {!isExpanded && <ChevronDown className="w-4 h-4 text-slate-400 ml-2" />}
                                {isExpanded && <ChevronUp className="w-4 h-4 text-slate-400 ml-2" />}
                              </div>
                           </div>
                        </div>
                      </button>

                      <AnimatePresence>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="border-t border-slate-100 bg-slate-50/30 overflow-hidden"
                          >
                            <div className="p-4 md:p-8 grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-10">
                               {/* IA Breakdown */}
                               <div className="space-y-3">
                                  <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] mb-4">IA Breakdown</h5>
                                  <div className="grid grid-cols-3 gap-2">
                                     {['ia1', 'ia2', 'ia3'].map(ia => (
                                       <div key={ia} className="bg-white p-2 rounded border border-slate-100 text-center">
                                          <p className="text-[9px] font-bold text-slate-400 uppercase">{ia}</p>
                                          <p className="text-xs font-mono font-bold">{(sMarks as any)?.[ia] || 0}</p>
                                       </div>
                                     ))}
                                  </div>
                               </div>

                               {/* Module Breakdown */}
                               <div className="space-y-3">
                                  <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Module Health</h5>
                                      <span className="text-[9px] font-bold text-slate-400">Total 100pts</span>
                                  <div className="flex items-center gap-1.5 h-8">
                                     {[1, 2, 3, 4, 5].map(m => {
                                       const val = sMarks?.modules?.[`m${m}` as keyof typeof sMarks.modules] || 0;
                                       const height = (val / 20) * 100;
                                       return (
                                          <div key={m} className="flex-1 bg-slate-200 rounded-sm relative group overflow-hidden">
                                             <div 
                                              style={{ height: `${height}%` }}
                                              className="absolute bottom-0 left-0 w-full bg-indigo-500 transition-all duration-500"
                                             />
                                             <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-indigo-600/90 transition-opacity">
                                                <span className="text-[8px] font-mono text-white font-bold">{val}</span>
                                             </div>
                                          </div>
                                       );
                                     })}
                                  </div>
                                  <div className="flex justify-between px-1">
                                     {[1, 2, 3, 4, 5].map(m => <span key={m} className="text-[8px] font-mono text-slate-400 font-bold">M{m}</span>)}
                                  </div>
                               </div>

                               {/* AI Insights */}
                               <div className="space-y-3">
                                  <div className="flex items-center gap-1.5">
                                     <Sparkles className="w-3 h-3 text-amber-500 fill-amber-500/20" />
                                     <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">AI Performance Advisor</h5>
                                  </div>
                                  <div className="bg-white/80 p-3 rounded border border-slate-100 min-h-[60px] flex items-center">
                                     {insightLoading[subject.id] ? (
                                       <div className="flex items-center gap-2 text-slate-400 text-[10px] animate-pulse italic">
                                          Calculating performance vectors...
                                       </div>
                                     ) : (
                                       <p className="text-[10px] text-slate-600 leading-relaxed italic font-medium">
                                          {subjectInsights[subject.id] || "Request internal verification to generate latest advice."}
                                       </p>
                                     )}
                                  </div>
                               </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
             </div>
          </div>
        </div>
      )}

      {activeTab === 'timetable' && (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
             <div>
                <h2 className="text-xl font-bold text-slate-900 uppercase tracking-tighter">Academic Timetable</h2>
                <p className="text-xs text-slate-500">Scheduled periods for {studentInfo?.branch} Semester {studentInfo?.semester}</p>
             </div>
             <button 
              onClick={exportPDF}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all uppercase tracking-widest shrink-0"
             >
               <Download className="w-4 h-4" /> Download Timetable
             </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(dayName => {
              const schedule = timetable?.schedules.find(s => s.day === dayName);
              return (
                <div key={dayName} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                   <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                      <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-800">{dayName}</h3>
                      <Calendar className="w-4 h-4 text-slate-400" />
                   </div>
                   <div className="p-4 space-y-3">
                      {schedule && schedule.slots.length > 0 ? (
                        schedule.slots.map((slot, idx) => {
                          const sub = subjects.find(s => s.id === slot.subjectId);
                          return (
                            <div key={idx} className="flex gap-4 items-start group">
                               <div className="flex flex-col items-center gap-1 pt-1 opacity-40 group-hover:opacity-100 transition-opacity">
                                  <Clock className="w-3 h-3" />
                                  <div className="w-[1px] h-8 bg-slate-200"></div>
                               </div>
                               <div className="flex-1">
                                  <p className="text-[10px] font-mono font-bold text-slate-400 leading-none">{slot.startTime} - {slot.endTime}</p>
                                  <div className="mt-1">
                                     <p className="text-xs font-bold text-slate-800 uppercase tracking-tight">{sub?.name || 'Unknown Subject'}</p>
                                     <p className="text-[9px] font-bold text-blue-600 tracking-widest">{sub?.code || '---'}</p>
                                  </div>
                               </div>
                            </div>
                          );
                        })
                      ) : (
                        <p className="text-[10px] text-slate-400 italic py-4 text-center">No periods scheduled.</p>
                      )}
                   </div>
                </div>
              );
            })}
          </div>

          {!timetable && (
            <div className="p-12 text-center bg-white rounded-2xl border-2 border-dashed border-slate-200">
               <Calendar className="w-12 h-12 text-slate-200 mx-auto mb-4" />
               <h3 className="text-sm font-bold text-slate-800 uppercase tracking-widest">No Timetable Detected</h3>
               <p className="text-[10px] text-slate-400 mt-1 uppercase">Please contact your department administrator to synchronize the academic schedule.</p>
            </div>
          )}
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
    blue: "text-blue-600 border-blue-100 bg-blue-50/30",
    purple: "text-purple-600 border-purple-100 bg-purple-50/30",
    emerald: "text-emerald-600 border-emerald-100 bg-emerald-50/30",
    rose: "text-rose-600 border-rose-100 bg-rose-50/30",
  };
  
  const barMap: any = {
    blue: "bg-blue-600",
    purple: "bg-purple-600",
    emerald: "bg-emerald-600",
    rose: "bg-rose-600",
  };

  return (
    <div className={cn("p-6 rounded-2xl border flex flex-col justify-between transition-all hover:scale-[1.02] active:scale-[0.98]", accentMap[color])}>
      <div className="flex justify-between items-start">
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.1em]">{title}</p>
        <Icon className="w-4 h-4 opacity-40 shrink-0" />
      </div>
      <div className="mt-6 space-y-4">
        <p className="text-3xl font-mono font-bold leading-none tracking-tighter text-slate-900">{value}</p>
        <div className="h-1.5 w-full bg-slate-200/50 rounded-full overflow-hidden">
           <motion.div 
            initial={{ width: 0 }}
            animate={{ width: parseInt(value) > 0 ? `${parseInt(value)}%` : '10%' }}
            className={cn("h-full rounded-full", barMap[color])}
           />
        </div>
      </div>
    </div>
  );
};
