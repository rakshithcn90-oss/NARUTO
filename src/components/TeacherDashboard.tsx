import React, { useState, useEffect } from 'react';
import { collection, query, getDocs, addDoc, updateDoc, doc, serverTimestamp, orderBy, where, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { StudentProfile, Subject, Marks, Attendance, PerformanceCategory } from '../types';
import { Search, Plus, Filter, Save, AlertTriangle, CheckCircle2, ChevronRight, User, MoreVertical, BookOpen, UserCircle, LayoutDashboard } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { useAuth } from './AuthProvider';

interface TeacherDashboardProps {
  activeTab: string;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ activeTab }) => {
  const { profile } = useAuth();
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Add Student Section
  const [isAddingStudent, setIsAddingStudent] = useState(false);
  const [newStudent, setNewStudent] = useState<Partial<StudentProfile>>({
    branch: 'Computer Science',
    semester: 4,
  });

  const [selectedStudent, setSelectedStudent] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [isEnteringMarks, setIsEnteringMarks] = useState(false);
  const [editingMarks, setEditingMarks] = useState<Partial<Marks>>({});
  const [editingAttendance, setEditingAttendance] = useState<Partial<Attendance>>({});

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      const studentsSnap = await getDocs(query(collection(db, 'students'), orderBy('usn')));
      const subjectsSnap = await getDocs(collection(db, 'subjects'));
      
      setStudents(studentsSnap.docs.map(d => ({ ...d.data(), id: d.id } as any)));
      setSubjects(subjectsSnap.docs.map(d => ({ ...d.data(), id: d.id } as any)));
      
      if (subjectsSnap.docs.length > 0) {
        setSelectedSubject(subjectsSnap.docs[0].id);
      }
    } catch (error) {
      console.error("Error fetching data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudent.usn) return;
    try {
      // For demo, we use USN as UID link if they sign in later, 
      // but usually we create a skeleton student record
      await addDoc(collection(db, 'students'), {
        ...newStudent,
        uid: Math.random().toString(36).substr(2, 9), // Placeholder UID for demo
        createdAt: serverTimestamp()
      });
      setIsAddingStudent(false);
      fetchInitialData();
      setNewStudent({ branch: 'Computer Science', semester: 4 });
    } catch (error) {
      console.error("Error adding student:", error);
    }
  };

  const openMarksEntry = (student: StudentProfile) => {
    setSelectedStudent(student.uid);
    setIsEnteringMarks(true);
    setEditingMarks({
      studentId: student.uid,
      subjectId: selectedSubject || '',
      semester: student.semester,
      ia1: 0, ia2: 0, ia3: 0,
      modules: { m1: 0, m2: 0, m3: 0, m4: 0, m5: 0 },
      isFrozen: false,
      teacherId: profile?.uid,
    });
    setEditingAttendance({
      studentId: student.uid,
      subjectId: selectedSubject || '',
      semester: student.semester,
      percentage: 0
    });
  };

  const saveMarks = async () => {
    if (!selectedStudent || !selectedSubject) return;
    try {
      const stableId = `${selectedStudent}_${selectedSubject}`;
      
      // Save Marks
      await setDoc(doc(db, 'marks', stableId), {
        ...editingMarks,
        updatedAt: serverTimestamp()
      }, { merge: true });

      // Save Attendance
      await setDoc(doc(db, 'attendance', stableId), {
        ...editingAttendance,
        updatedAt: serverTimestamp()
      }, { merge: true });

      setIsEnteringMarks(false);
      alert("Academic records synchronized successfully.");
    } catch (error) {
      console.error("Error saving records:", error);
      alert("Synchronization failed. Check connectivity and permissions.");
    }
  };

  const filteredStudents = students.filter(s => 
    s.usn.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) return <div className="flex justify-center items-center h-64">Loading Dashboard...</div>;

  return (
    <div className="space-y-6">
      {/* Modals */}
      <AnimatePresence>
        {isAddingStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-lg p-6 max-w-sm w-full shadow-2xl border border-slate-200"
            >
              <h3 className="text-sm font-bold uppercase tracking-wider mb-6 text-slate-800">Student Entry</h3>
              <form onSubmit={handleAddStudent} className="space-y-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">USN (Seat Number)</label>
                  <input 
                    required 
                    placeholder="1VTXXCSXXX"
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:ring-1 ring-blue-400"
                    onChange={e => setNewStudent({...newStudent, usn: e.target.value.toUpperCase()})}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Semester</label>
                    <input 
                      type="number" 
                      defaultValue={4}
                      className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none"
                      onChange={e => setNewStudent({...newStudent, semester: parseInt(e.target.value)})}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Branch</label>
                    <select 
                      className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none"
                      onChange={e => setNewStudent({...newStudent, branch: e.target.value})}
                    >
                      <option>Computer Science</option>
                      <option>Electronics</option>
                      <option>Mechanical</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Parent Name</label>
                    <input 
                      required
                      placeholder="Full Name"
                      className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:ring-1 ring-blue-400"
                      onChange={e => setNewStudent({...newStudent, parentName: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Parent Phone</label>
                    <input 
                      required
                      placeholder="+91..."
                      className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:ring-1 ring-blue-400"
                      onChange={e => setNewStudent({...newStudent, parentPhone: e.target.value})}
                    />
                  </div>
                </div>
                <div className="flex gap-2 pt-4">
                  <button type="button" onClick={() => setIsAddingStudent(false)} className="flex-1 py-2 text-xs font-bold text-slate-400 hover:text-slate-600">CANCEL</button>
                  <button className="flex-1 py-2 bg-blue-600 text-white rounded text-xs font-bold shadow-sm">REGISTER</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {isEnteringMarks && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-lg p-6 max-w-2xl w-full shadow-2xl border border-slate-200"
            >
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">Academic Payload Entry</h3>
                  <p className="text-[10px] text-slate-400 font-mono">TARGET: {students.find(s => s.uid === selectedStudent)?.usn}</p>
                </div>
                <button onClick={() => setIsEnteringMarks(false)} className="text-slate-400 hover:text-red-500 font-mono text-[10px]">ESC</button>
              </div>

              <div className="grid grid-cols-2 gap-8">
                <div className="space-y-4">
                  <div className={cn(
                    "p-3 bg-slate-50 rounded border transition-all",
                    activeTab === 'attendance' ? "opacity-30 scale-95 origin-left" : "border-slate-100"
                  )}>
                    <h4 className="text-[10px] font-bold text-slate-500 mb-3 border-b border-slate-200 pb-1 uppercase tracking-widest">Assessments (IA)</h4>
                    <div className="grid grid-cols-3 gap-2">
                      {['ia1', 'ia2', 'ia3'].map(ia => (
                        <div key={ia}>
                          <label className="text-[9px] font-mono font-bold text-slate-400 uppercase">{ia}</label>
                          <input 
                            type="number" max="20"
                            disabled={activeTab === 'attendance'}
                            className="w-full p-1.5 bg-white border border-slate-200 rounded text-xs font-mono"
                            onChange={e => setEditingMarks({...editingMarks, [ia]: parseInt(e.target.value)})}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                  
                  <div className={cn(
                    "p-3 rounded border transition-all",
                    activeTab === 'attendance' ? "bg-emerald-50 border-emerald-200 ring-2 ring-emerald-500/20" : "bg-slate-50 border-slate-100"
                  )}>
                    <h4 className="text-[10px] font-bold text-emerald-600 mb-3 border-b border-emerald-100 pb-1 uppercase tracking-widest flex justify-between">
                      Attendance 
                      {activeTab === 'attendance' && <span className="text-[8px] animate-pulse">ACTIVE FIELD</span>}
                    </h4>
                    <div className="relative">
                      <input 
                        type="number" max="100" placeholder="0 - 100"
                        autoFocus={activeTab === 'attendance'}
                        className="w-full p-2 bg-white border border-slate-200 rounded text-lg font-mono font-bold text-emerald-700 outline-none focus:ring-1 ring-emerald-500 pr-8"
                        onChange={e => setEditingAttendance({...editingAttendance, percentage: parseInt(e.target.value)})}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-300 font-bold font-mono">%</span>
                    </div>
                  </div>
                </div>

                <div className={cn(
                  "p-3 bg-slate-50 rounded border transition-all",
                  activeTab === 'attendance' ? "opacity-30 scale-95 origin-right" : "border-slate-100"
                )}>
                  <h4 className="text-[10px] font-bold text-indigo-600 mb-3 border-b border-indigo-100 pb-1 uppercase tracking-widest">Module Weightage (0-20)</h4>
                  <div className="space-y-2">
                    {[1, 2, 3, 4, 5].map(m => (
                      <div key={m} className="flex items-center gap-3">
                        <span className="text-[9px] font-mono font-bold text-slate-400 w-12">MOD {m}</span>
                        <input 
                          type="range" min="0" max="20"
                          disabled={activeTab === 'attendance'}
                          className="flex-1 accent-indigo-600 h-1"
                          onChange={e => setEditingMarks({
                            ...editingMarks, 
                            modules: { ...editingMarks.modules, [`m${m}`]: parseInt(e.target.value) } as any
                          })}
                        />
                        <span className="text-[10px] font-mono font-bold w-6 text-right">
                          {(editingMarks as any).modules?.[`m${m}`] || 0}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-slate-100 flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer group">
                  <input 
                    type="checkbox" 
                    className="w-3.5 h-3.5 accent-amber-500 rounded border-slate-300"
                    onChange={e => setEditingMarks({...editingMarks, isFrozen: e.target.checked})}
                  />
                  <div className="leading-tight">
                    <p className="text-[10px] font-bold text-slate-700 uppercase tracking-tighter">Freeze Record Block</p>
                    <p className="text-[9px] text-slate-400">Lock for immutable persistence.</p>
                  </div>
                </label>
                <button 
                  onClick={saveMarks}
                  className="px-6 py-2 bg-slate-900 text-white rounded text-xs font-bold hover:bg-black transition-all shadow-md active:scale-95"
                >
                  SAVE DATA PACK
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {activeTab === 'dashboard' && (
        <div className="grid grid-cols-4 gap-4">
          <StatCard title="Total Students" value={students.length.toString().padStart(2, '0')} color="blue" />
          <StatCard title="Low Attendance" value={students.length > 5 ? '02' : '00'} color="rose" />
          <StatCard title="Fast Learners" value="12" color="emerald" />
          <StatCard title="Data Status" value="Unfrozen" color="amber" isStatus />
          
          <div className="col-span-4 bg-white p-4 border border-slate-200 rounded-lg shadow-sm">
             <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4">Academic Distribution</h3>
             <div className="flex gap-4">
                <div className="flex-1 h-32 bg-slate-50 flex items-end gap-1 px-4 pb-2 border border-slate-100 rounded">
                   {[40, 70, 45, 90, 65, 80].map((h, i) => (
                     <div key={i} style={{ height: `${h}%` }} className="flex-1 bg-blue-500 opacity-60 rounded-t hover:opacity-100 transition-opacity"></div>
                   ))}
                </div>
                <div className="w-48 space-y-2">
                   <div className="flex justify-between text-[10px] items-center">
                     <span className="text-slate-500 font-bold">AVG GPA</span>
                     <span className="font-mono text-slate-800 font-bold">8.42</span>
                   </div>
                   <div className="flex justify-between text-[10px] items-center">
                     <span className="text-slate-500 font-bold">COMPLETION</span>
                     <span className="font-mono text-emerald-600 font-bold">92%</span>
                   </div>
                </div>
             </div>
          </div>
        </div>
      )}

      {(activeTab === 'students' || activeTab === 'marks' || activeTab === 'attendance') && (
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-white sticky top-0 z-10">
            <div className="flex items-center space-x-3 flex-1 min-w-0">
               <div className="text-xs font-bold leading-none border-r border-slate-200 pr-3 text-slate-400 italic font-serif uppercase">
                 {activeTab === 'attendance' ? 'Attendance Registrar' : activeTab === 'marks' ? 'IA Score Interface' : 'Student Registry'}
               </div>
               <div className="relative flex-1 max-w-xs">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input 
                    type="text" 
                    placeholder="Search USN..." 
                    className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:ring-1 ring-blue-400 font-mono"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
               </div>
               <select 
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs font-bold text-slate-700"
                value={selectedSubject || ''}
                onChange={e => setSelectedSubject(e.target.value)}
              >
                {subjects.map(s => <option key={s.id} value={s.id}>{s.code} | {s.name}</option>)}
              </select>
            </div>
            
            <div className="flex items-center gap-2">
               {activeTab === 'marks' && (
                 <button className="px-3 py-1.5 bg-slate-900 text-white text-[10px] font-bold rounded hover:bg-black transition-colors uppercase tracking-widest">CSV Import</button>
               )}
               {activeTab === 'attendance' && (
                 <button className="px-3 py-1.5 bg-emerald-600 text-white text-[10px] font-bold rounded hover:bg-emerald-700 transition-colors uppercase tracking-widest">Mark All Present</button>
               )}
               {activeTab === 'students' && (
                 <button 
                  onClick={() => setIsAddingStudent(true)}
                  className="px-4 py-2 bg-blue-600 text-white rounded text-xs font-bold shadow-sm hover:bg-blue-700 active:scale-95 transition-all text-[10px] uppercase tracking-widest"
                >
                  Register Student
                </button>
               )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50">
                <tr className="text-[10px] uppercase text-slate-500 tracking-wider border-b border-slate-200 font-bold">
                  <th className="p-3 pl-6">University Seat (USN)</th>
                  <th className="p-3">Department & Semester</th>
                  <th className="p-3">Contact</th>
                  <th className="p-3 text-right pr-6">Commands</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {filteredStudents.map((student) => (
                  <tr key={student.uid} className="hover:bg-slate-50/50 transition-colors">
                    <td className="p-3 pl-6">
                      <span className="font-bold text-blue-600 uppercase tracking-tighter">{student.usn}</span>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-800 font-sans font-medium">{student.branch}</span>
                        <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-500">S-{student.semester}</span>
                      </div>
                    </td>
                    <td className="p-3 text-slate-400 italic">{student.parentPhone}</td>
                    <td className="p-3 text-right pr-6">
                      <button 
                        onClick={() => openMarksEntry(student)}
                        className={cn(
                          "px-3 py-1 bg-white border rounded text-[10px] font-bold transition-all uppercase tracking-tighter",
                          activeTab === 'attendance' 
                            ? "border-emerald-200 text-emerald-600 hover:bg-emerald-600 hover:text-white"
                            : "border-slate-200 text-slate-600 hover:bg-slate-900 hover:text-white hover:border-slate-900"
                        )}
                      >
                        {activeTab === 'attendance' ? 'Record Attendance' : 'Enter Scores'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

const StatCard = ({ title, value, color, isStatus }: any) => {
  const colorMap: any = {
    blue: "bg-blue-500",
    emerald: "bg-emerald-500",
    rose: "bg-red-500",
    amber: "bg-amber-400",
  };

  const textMap: any = {
    blue: "text-blue-600",
    emerald: "text-emerald-600",
    rose: "text-red-600",
    amber: "text-amber-500",
  };

  return (
    <div className="bg-white p-4 border border-slate-200 rounded-lg shadow-sm">
      <p className="text-[10px] text-slate-400 uppercase font-bold tracking-widest leading-none">{title}</p>
      <div className="mt-2 flex items-baseline gap-2">
        <p className={cn("text-2xl font-mono font-bold leading-none", textMap[color])}>{value}</p>
      </div>
      {isStatus ? (
         <div className="flex mt-3 items-center space-x-1">
            <span className={cn("w-2 h-2 rounded-full animate-pulse", colorMap[color])}></span>
            <span className={cn("text-[9px] font-bold uppercase", textMap[color])}>Draft Mode Active</span>
         </div>
      ) : (
        <div className="h-1 w-full bg-slate-100 mt-4 rounded-full overflow-hidden">
          <div className={cn("h-full rounded-full w-2/3", colorMap[color])}></div>
        </div>
      )}
    </div>
  );
};
