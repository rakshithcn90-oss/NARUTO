import React, { useState, useEffect, useRef } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CollectionReference, collection, query, getDocs, getDoc, addDoc, updateDoc, doc, serverTimestamp, orderBy, where, setDoc, writeBatch, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { StudentProfile, Subject, Marks, Attendance, PerformanceCategory, Timetable, DaySchedule, TimeSlot } from '../types';
import { Search, Plus, Filter, Save, AlertTriangle, CheckCircle2, ChevronRight, User, MoreVertical, BookOpen, UserCircle, LayoutDashboard, Upload, X, FileText, Edit2, Trash2, Calendar, Clock, Download } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { useAuth } from './AuthProvider';
import Papa from 'papaparse';

interface TeacherDashboardProps {
  activeTab: string;
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  }
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ activeTab }) => {
  const { user, profile } = useAuth();
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  
  const translateFirestoreError = (error: any): string => {
    // Map standard Firestore error codes to friendly lecturer-facing advice
    const code = error?.code || (error instanceof Error && (error as any).code);
    
    switch (code) {
      case 'permission-denied':
        return "Access Revoked: Your account does not have permission to modify records for this department/student. Please verify your department assignment in the settings.";
      case 'unavailable':
        return "Network Interruption: The academic database is currently offline. Please wait for a few moments and try your entry again.";
      case 'deadline-exceeded':
        return "Sync Timeout: The request took too long. Check your internet connectivity before trying to save again.";
      case 'resource-exhausted':
        return "Quota Limit Reached: The daily academic record capacity has been reached. Please contact system administration.";
      case 'aborted':
        return "Operation Conflict: The record was modified by another faculty member simultaneously. Please refresh and retry.";
      default:
        // Check for custom business logic errors (like frozen records)
        if (error?.message?.includes('frozen')) {
          return "Immutable Record: This document has been frozen for final submission. You cannot modify it further without HOD authorization.";
        }
        return "Internal Error: An unexpected issue occurred during synchronization. Technical logs have been updated.";
    }
  };
  
  const handleFirestoreError = (error: unknown, operationType: OperationType, path: string | null) => {
    const technicalMessage = error instanceof Error ? error.message : String(error);
    const friendlyMessage = translateFirestoreError(error);

    const errInfo: FirestoreErrorInfo = {
      error: technicalMessage,
      authInfo: {
        userId: user?.uid,
        email: user?.email,
        emailVerified: user?.emailVerified,
      },
      operationType,
      path
    };

    // Log technical data strictly to console for developers
    console.error(`[DB_ERROR] ${operationType} @ ${path}:`, JSON.stringify(errInfo));
    
    // Throw error with the friendly message so UI handles it gracefully
    const userError = new Error(friendlyMessage);
    (userError as any).technical = technicalMessage;
    throw userError;
  };
  
  // Add Student Section
  const [isAddingStudent, setIsAddingStudent] = useState(false);
  const [isEditingStudent, setIsEditingStudent] = useState(false);
  const [studentToEdit, setStudentToEdit] = useState<StudentProfile | null>(null);
  const [newStudent, setNewStudent] = useState<Partial<StudentProfile>>({
    branch: 'CSE',
    semester: 4,
  });

  const [selectedStudent, setSelectedStudent] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [isEnteringMarks, setIsEnteringMarks] = useState(false);
  const [editingMarks, setEditingMarks] = useState<Partial<Marks>>({});
  const [editingAttendance, setEditingAttendance] = useState<Partial<Attendance>>({});

  // Bulk Upload
  const [isBulkUploading, setIsBulkUploading] = useState(false);
  const [isUploadingTimetable, setIsUploadingTimetable] = useState(false);
  const timetableFileInputRef = useRef<HTMLInputElement>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadLogs, setUploadLogs] = useState<{ type: 'success' | 'error', message: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadLoading(true);
    setUploadLogs([]);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const data = results.data as any[];
        const batch = writeBatch(db);
        const logs: { type: 'success' | 'error', message: string }[] = [];
        let successCount = 0;
        let errorCount = 0;

        // Fetch existing USNs to prevent duplicates
        const existingStudents = await getDocs(collection(db, 'students'));
        const existingUsns = new Set(existingStudents.docs.map(d => d.data().usn));

        for (const row of data) {
          const usn = row.USN?.toString().toUpperCase().trim();
          const studentName = row.StudentName?.toString().trim() || row.Name?.toString().trim();
          const branch = row.Branch?.toString().trim();
          const semester = parseInt(row.Semester);
          const parentName = row.ParentName?.toString().trim();
          const parentPhone = row.ParentPhone?.toString().trim();

          // Validation
          if (!usn || !studentName || !branch || isNaN(semester) || !parentName || !parentPhone) {
            logs.push({ type: 'error', message: `Row ${usn || 'Unknown'}: Missing required fields or invalid format.` });
            errorCount++;
            continue;
          }

          if (existingUsns.has(usn)) {
            logs.push({ type: 'error', message: `Row ${usn}: Duplicate USN found in database.` });
            errorCount++;
            continue;
          }

          try {
            const studentRef = doc(db, 'students', usn);
            batch.set(studentRef, {
              uid: usn, // Use USN as initial UID
              usn,
              studentName,
              branch,
              semester,
              parentName,
              parentPhone,
              createdAt: serverTimestamp()
            });
            existingUsns.add(usn); // Prevent duplicates within same file
            successCount++;
          } catch (err) {
            logs.push({ type: 'error', message: `Row ${usn}: Failed to queue for upload.` });
            errorCount++;
          }
        }

        if (successCount > 0) {
          try {
            await batch.commit();
            logs.push({ type: 'success', message: `${successCount} students registered successfully.` });
            fetchInitialData();
          } catch (err) {
            logs.push({ type: 'error', message: "Batch commit failed. Check permissions." });
          }
        } else {
          logs.push({ type: 'error', message: "No valid records were uploaded." });
        }

        setUploadLogs(logs);
        setUploadLoading(false);
      },
      error: (err) => {
        setUploadLogs([{ type: 'error', message: `CSV Parsing Error: ${err.message}` }]);
        setUploadLoading(false);
      }
    });
  };

  const handleTimetableCSVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const data = results.data as any[];
        const newSchedules = days.map(dayName => {
          const daySlots = data
            .filter((row: any) => row.Day?.toLowerCase() === dayName.toLowerCase())
            .map((row: any) => {
              const subject = subjects.find(s => s.code === row.SubjectCode?.toUpperCase());
              return {
                startTime: row.StartTime || '',
                endTime: row.EndTime || '',
                subjectId: subject?.id || ''
              };
            });
          return { day: dayName, slots: daySlots };
        });
        setEditingSchedule(newSchedules);
      },
      error: (error: any) => {
        console.error("CSV Parse Error:", error);
        alert("Failed to parse timetable CSV.");
      }
    });
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      const studentsSnap = await getDocs(query(collection(db, 'students'), orderBy('usn')));
      const subjectsSnap = await getDocs(collection(db, 'subjects'));
      
      let fetchedSubjects = subjectsSnap.docs.map(d => ({ ...d.data(), id: d.id } as any));
      
      // Auto-seed typical subjects if none exist to avoid empty lists for new users
      if (fetchedSubjects.length === 0 && user) {
        try {
          const defaultSubjects = [
            { code: '21CS41', name: 'Analysis of Algorithms', semester: 4 },
            { code: '21CS42', name: 'Software Engineering', semester: 4 },
            { code: '21CS44', name: 'Theory of Computation', semester: 4 },
            { code: '21CS45', name: 'Microcontrollers', semester: 4 },
            { code: '21CS46', name: 'Object Oriented Programming', semester: 4 },
            { code: '21CSL47', name: 'ADA Laboratory', semester: 4 },
            { code: '21CSL48', name: 'Microcontroller Lab', semester: 4 },
            { code: '21MAT41', name: 'Complex Analysis', semester: 4 },
            { code: '21CS31', name: 'Data Structures', semester: 3 },
            { code: '21CS32', name: 'Computer Organization', semester: 3 },
            { code: '21CS33', name: 'Analog & Digital Electronics', semester: 3 },
            { code: '21CS34', name: 'Computer Architecture', semester: 3 },
            { code: '21CS51', name: 'Automata Theory', semester: 5 },
            { code: '21CS52', name: 'Computer Networks', semester: 5 },
            { code: '21CS53', name: 'Database Management', semester: 5 },
            { code: '21CS54', name: 'Artificial Intelligence', semester: 5 },
            { code: '21EC41', name: 'Signal Processing', semester: 4 },
            { code: '21ME41', name: 'Applied Thermodynamics', semester: 4 },
            { code: '21CV41', name: 'Structural Analysis', semester: 4 }
          ];
          const batch = writeBatch(db);
          defaultSubjects.forEach(s => {
            const sRef = doc(collection(db, 'subjects'));
            batch.set(sRef, s);
          });
          await batch.commit();
          const newSnap = await getDocs(collection(db, 'subjects'));
          fetchedSubjects = newSnap.docs.map(d => ({ ...d.data(), id: d.id } as any));
        } catch (e) {
          console.warn("Failed to auto-seed subjects:", e);
        }
      }
      
      setStudents(studentsSnap.docs.map(d => ({ ...d.data(), id: d.id } as any)));
      setSubjects(fetchedSubjects.filter((s: any) => s.code !== 'CS43' && s.code !== '21CS43'));
      
      if (fetchedSubjects.length > 0 && !selectedSubject) {
        setSelectedSubject(fetchedSubjects[0].id);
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
    const usnKey = newStudent.usn.toUpperCase();
    
    try {
      // Check for duplicate USN
      const studentRef = doc(db, 'students', usnKey);
      const dupSnap = await getDoc(studentRef);
      if (dupSnap.exists()) {
        alert(`Duplicate Entry: A student with USN ${usnKey} is already registered.`);
        return;
      }

      const studentData = {
        ...newStudent,
        uid: usnKey, // Initial placeholder UID
        usn: usnKey,
        studentName: newStudent.studentName || '',
        createdAt: serverTimestamp()
      };
      
      try {
        await setDoc(studentRef, studentData);
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `students/${usnKey}`);
      }

      setIsAddingStudent(false);
      fetchInitialData();
      setNewStudent({ branch: 'CSE', semester: 4, parentName: '', parentPhone: '' });
      alert("Student profile registered successfully.");
    } catch (error) {
      alert(error instanceof Error ? error.message : "Failed to register student.");
    }
  };

  const handleUpdateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentToEdit || !studentToEdit.id) return;

    // Basic Validation
    if (!studentToEdit.usn || studentToEdit.usn.length < 5) {
      alert("Please enter a valid USN.");
      return;
    }

    const phoneRegex = /^\+?[\d\s-]{10,}$/;
    if (!studentToEdit.parentPhone.match(phoneRegex)) {
      alert("Please enter a valid parent phone number (at least 10 digits).");
      return;
    }

    try {
      const studentRef = doc(db, 'students', studentToEdit.id);
      
      // Check for duplicate USN if USN was changed
      const originalStudent = students.find(s => s.id === studentToEdit.id);
      if (originalStudent && originalStudent.usn !== studentToEdit.usn.toUpperCase()) {
        const q = query(collection(db, 'students'), where('usn', '==', studentToEdit.usn.toUpperCase()));
        const dupSnap = await getDocs(q);
        if (!dupSnap.empty) {
          alert(`Duplicate Entry: A student with USN ${studentToEdit.usn} is already registered.`);
          return;
        }
      }

      await updateDoc(studentRef, {
        usn: studentToEdit.usn.toUpperCase(),
        studentName: studentToEdit.studentName,
        branch: studentToEdit.branch,
        semester: studentToEdit.semester,
        parentName: studentToEdit.parentName,
        parentPhone: studentToEdit.parentPhone,
        updatedAt: serverTimestamp()
      });

      setIsEditingStudent(false);
      setStudentToEdit(null);
      fetchInitialData();
      alert("Student record updated successfully.");
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `students/${studentToEdit.id}`);
    }
  };

  const openMarksEntry = async (student: StudentProfile) => {
    setSelectedStudent(student.uid);
    setIsEnteringMarks(true);
    
    // Set defaults
    setEditingMarks({
      studentId: student.usn,
      studentName: student.studentName || 'Unregistered',
      subjectId: selectedSubject || '',
      semester: student.semester,
      branch: student.branch,
      ia1: 0, ia2: 0, ia3: 0,
      modules: { m1: 0, m2: 0, m3: 0, m4: 0, m5: 0 },
      isFrozen: false,
      teacherId: profile?.uid || '',
    } as Marks);
    setEditingAttendance({
      studentId: student.usn,
      studentName: student.studentName || 'Unregistered',
      subjectId: selectedSubject || '',
      semester: student.semester,
      branch: student.branch,
      percentage: 0,
      teacherId: profile?.uid || ''
    } as Attendance);

    // Fetch existing if available
    try {
      const stableId = `${student.usn}-${selectedSubject}`;
      const marksDoc = await getDoc(doc(db, 'marks', stableId));
      if (marksDoc.exists()) {
        setEditingMarks(marksDoc.data() as Marks);
      }
      
      const attDoc = await getDoc(doc(db, 'attendance', stableId));
      if (attDoc.exists()) {
        setEditingAttendance(attDoc.data() as Attendance);
      }
    } catch (e) {
      console.error("Error fetching existing records:", e);
    }
  };

  const saveMarks = async () => {
    if (!selectedStudent || !selectedSubject || !user) return;
    const student = students.find(s => s.uid === selectedStudent);
    if (!student) return;

    try {
      const stableId = `${student.usn}-${selectedSubject}`;
      
      // Save Marks
      try {
        const marksPayload = {
          ...editingMarks,
          studentId: student.usn,
          studentName: student.studentName || student.usn || 'Unregistered',
          subjectId: selectedSubject,
          semester: student.semester,
          branch: student.branch,
          teacherId: profile?.uid || user.uid,
          updatedAt: serverTimestamp()
        };
        
        // Remove 'id' and any undefined fields that might break setDoc/rules
        Object.keys(marksPayload).forEach(key => {
          if ((marksPayload as any)[key] === undefined || key === 'id') {
            delete (marksPayload as any)[key];
          }
        });

        await setDoc(doc(db, 'marks', stableId), marksPayload, { merge: true });
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `marks/${stableId}`);
      }

      // Save Attendance
      try {
        const attendancePayload = {
          ...editingAttendance,
          studentId: student.usn,
          studentName: student.studentName || student.usn || 'Unregistered',
          subjectId: selectedSubject,
          semester: student.semester,
          branch: student.branch,
          teacherId: profile?.uid || user.uid,
          updatedAt: serverTimestamp()
        };

        Object.keys(attendancePayload).forEach(key => {
          if ((attendancePayload as any)[key] === undefined || key === 'id') {
            delete (attendancePayload as any)[key];
          }
        });

        await setDoc(doc(db, 'attendance', stableId), attendancePayload, { merge: true });
      } catch (e) {
        handleFirestoreError(e, OperationType.WRITE, `attendance/${stableId}`);
      }

      setIsEnteringMarks(false);
      alert("Academic records synchronized successfully.");
    } catch (error) {
      alert(error instanceof Error ? error.message : "A critical synchronization error occurred.");
    }
  };

  // Subject Management
  const [isAddingSubject, setIsAddingSubject] = useState(false);
  const [newSubjectData, setNewSubjectData] = useState({ code: '', name: '', semester: 4 });

  // Timetable Management
  const [isManagingTimetable, setIsManagingTimetable] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState('CSE');
  const [selectedSemester, setSelectedSemester] = useState(4);
  const [currentTimetable, setCurrentTimetable] = useState<Timetable | null>(null);

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const [editingSchedule, setEditingSchedule] = useState<DaySchedule[]>(days.map(d => ({ day: d, slots: [] })));

  const handleAddSlot = (dayIndex: number) => {
    const newSchedule = [...editingSchedule];
    newSchedule[dayIndex].slots.push({ subjectId: '', startTime: '09:00', endTime: '10:00' });
    setEditingSchedule(newSchedule);
  };

  const handleUpdateSlot = (dayIndex: number, slotIndex: number, field: keyof TimeSlot, value: string) => {
    const newSchedule = [...editingSchedule];
    newSchedule[dayIndex].slots[slotIndex] = { ...newSchedule[dayIndex].slots[slotIndex], [field]: value };
    setEditingSchedule(newSchedule);
  };

  const handleRemoveSlot = (dayIndex: number, slotIndex: number) => {
    const newSchedule = [...editingSchedule];
    newSchedule[dayIndex].slots.splice(slotIndex, 1);
    setEditingSchedule(newSchedule);
  };

  const saveTimetable = async () => {
    try {
      const timetableId = `${selectedBranch}-${selectedSemester}`;
      const timetableRef = doc(db, 'timetables', timetableId);
      await setDoc(timetableRef, {
        branch: selectedBranch,
        semester: selectedSemester,
        schedules: editingSchedule,
        updatedAt: serverTimestamp()
      });
      alert("Timetable synchronized.");
      setIsManagingTimetable(false);
    } catch (error) {
      alert("Permission denied or database error.");
    }
  };

  const fetchTimetable = async () => {
    const timetableId = `${selectedBranch}-${selectedSemester}`;
    const snap = await getDoc(doc(db, 'timetables', timetableId));
    if (snap.exists()) {
      setEditingSchedule(snap.data().schedules);
    } else {
      setEditingSchedule(days.map(d => ({ day: d, slots: [] })));
    }
  };

  const exportAttendancePDF = () => {
    const doc = new jsPDF();
    const subject = subjects.find(s => s.id === selectedSubject);
    
    doc.setFontSize(20);
    doc.text("ATTENDANCE REGISTER", 105, 20, { align: 'center' });
    doc.setFontSize(10);
    doc.text(`${subject?.code}: ${subject?.name}`, 105, 28, { align: 'center' });
    doc.text(`Department: ${branchFilter === 'ALL' ? 'ALL' : branchFilter} | Date: ${new Date().toLocaleDateString()}`, 105, 34, { align: 'center' });

    // This part is tricky because I need to fetch all attendance records for these students
    // For now I'll use the current student list and whatever attendance info I have if I fetch it
    // But usually this view only shows students. I'll just export the student list for now as a registry.
    
    const body = filteredStudents.map(s => [s.usn, s.studentName, s.branch, '']);
    autoTable(doc, {
      startY: 45,
      head: [['USN', 'Student Name', 'Branch', 'Signature / Status']],
      body: body,
      theme: 'grid'
    });

    doc.save(`Attendance_${subject?.code || 'List'}.pdf`);
  };

  useEffect(() => {
    if (isManagingTimetable) {
      fetchTimetable();
    }
  }, [selectedBranch, selectedSemester, isManagingTimetable]);

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectData.code || !newSubjectData.name) return;

    try {
      const subjectRef = doc(collection(db, 'subjects'));
      await setDoc(subjectRef, {
        code: newSubjectData.code.toUpperCase(),
        name: newSubjectData.name,
        semester: newSubjectData.semester
      });
      setIsAddingSubject(false);
      setNewSubjectData({ code: '', name: '', semester: 4 });
      fetchInitialData();
      alert("Subject added to academic catalog.");
    } catch (error) {
      alert("Failed to add subject. Permission denied.");
    }
  };

  const filteredStudents = students.filter(s => {
    const matchesSearch = s.usn.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         (s.studentName && s.studentName.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesBranch = branchFilter === 'ALL' || s.branch === branchFilter;
    return matchesSearch && matchesBranch;
  });

  if (loading) return <div className="flex justify-center items-center h-64">Loading Dashboard...</div>;

  return (
    <div className="space-y-6">
      {/* Modals */}
      <AnimatePresence>
        {isManagingTimetable && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-xl p-6 max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200"
            >
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-lg font-bold text-slate-800 uppercase tracking-tighter flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-blue-500" />
                    Academic Timetable Architect
                  </h3>
                  <div className="flex gap-4 mt-2">
                    <select 
                      className="text-[10px] font-bold uppercase tracking-widest bg-slate-100 px-2 py-1 rounded"
                      value={selectedBranch}
                      onChange={e => setSelectedBranch(e.target.value)}
                    >
                      {['CSE', 'ISE', 'ECE', 'EEE', 'ME', 'CV', 'AI-ML'].map(b => <option key={b} value={b}>{b}</option>)}
                    </select>
                    <select 
                      className="text-[10px] font-bold uppercase tracking-widest bg-slate-100 px-2 py-1 rounded"
                      value={selectedSemester}
                      onChange={e => setSelectedSemester(parseInt(e.target.value))}
                    >
                      {[1,2,3,4,5,6,7,8].map(s => <option key={s} value={s}>Sem {s}</option>)}
                    </select>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <input 
                    type="file" 
                    accept=".csv" 
                    className="hidden" 
                    ref={timetableFileInputRef}
                    onChange={handleTimetableCSVUpload}
                  />
                  <button 
                    onClick={() => timetableFileInputRef.current?.click()}
                    className="px-3 py-1.5 border border-slate-200 text-slate-600 text-[10px] font-bold rounded hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Upload className="w-3 h-3" /> IMPORT CSV
                  </button>
                  <button onClick={() => setIsManagingTimetable(false)} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                    <X className="w-5 h-5 text-slate-400" />
                  </button>
                </div>
              </div>

              <div className="space-y-6">
                {editingSchedule.map((day, dIdx) => (
                  <div key={day.day} className="bg-slate-50 p-4 rounded-lg border border-slate-100">
                    <div className="flex justify-between items-center mb-3">
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-400">{day.day}</h4>
                      <button 
                        onClick={() => handleAddSlot(dIdx)}
                        className="text-[10px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" /> ADD PERIOD
                      </button>
                    </div>
                    
                    <div className="space-y-2">
                      {day.slots.map((slot, sIdx) => (
                        <div key={sIdx} className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-white p-2 rounded border border-slate-200">
                          <select 
                            className="bg-slate-50 border-none text-[10px] font-bold uppercase p-1 rounded"
                            value={slot.subjectId}
                            onChange={e => handleUpdateSlot(dIdx, sIdx, 'subjectId', e.target.value)}
                          >
                            <option value="">Select Subject</option>
                            {subjects.map(s => <option key={s.id} value={s.id}>{s.code}</option>)}
                          </select>
                          <div className="flex items-center gap-2">
                            <Clock className="w-3 h-3 text-slate-300" />
                            <input 
                              type="time" 
                              className="text-[10px] font-mono border-none p-1"
                              value={slot.startTime}
                              onChange={e => handleUpdateSlot(dIdx, sIdx, 'startTime', e.target.value)}
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <Clock className="w-3 h-3 text-slate-300" />
                            <input 
                              type="time" 
                              className="text-[10px] font-mono border-none p-1"
                              value={slot.endTime}
                              onChange={e => handleUpdateSlot(dIdx, sIdx, 'endTime', e.target.value)}
                            />
                          </div>
                          <button 
                            onClick={() => handleRemoveSlot(dIdx, sIdx)}
                            className="text-slate-300 hover:text-red-500 transition-colors flex justify-end"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      {day.slots.length === 0 && (
                        <p className="text-[10px] text-slate-300 italic text-center py-2">No periods scheduled.</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-8 flex gap-3">
                 <button 
                  onClick={() => setIsManagingTimetable(false)}
                  className="flex-1 py-3 text-xs font-bold text-slate-400 hover:text-slate-600 uppercase tracking-widest"
                >
                  Discard Changes
                </button>
                <button 
                  onClick={saveTimetable}
                  className="flex-1 py-3 bg-slate-900 text-white rounded-lg text-xs font-bold shadow-lg hover:bg-black transition-all active:scale-95 uppercase tracking-widest"
                >
                  Commit Timetable
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {isAddingSubject && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-lg p-6 max-w-sm w-full shadow-2xl border border-slate-200"
            >
              <h3 className="text-sm font-bold uppercase tracking-wider mb-6 text-slate-800">Set Making Options</h3>
              <form onSubmit={handleAddSubject} className="space-y-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Subject Code</label>
                  <input 
                    required 
                    placeholder="e.g. CS41"
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:ring-1 ring-blue-400"
                    onChange={e => setNewSubjectData({...newSubjectData, code: e.target.value})}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Subject Name</label>
                  <input 
                    required 
                    placeholder="e.g. Analysis of Algorithms"
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:ring-1 ring-blue-400"
                    onChange={e => setNewSubjectData({...newSubjectData, name: e.target.value})}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Semester</label>
                  <input 
                    type="number"
                    required 
                    defaultValue={4}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:ring-1 ring-blue-400"
                    onChange={e => setNewSubjectData({...newSubjectData, semester: parseInt(e.target.value)})}
                  />
                </div>
                <div className="flex gap-2 pt-4">
                  <button type="button" onClick={() => setIsAddingSubject(false)} className="flex-1 py-2 text-xs font-bold text-slate-400 hover:text-slate-600">CANCEL</button>
                  <button className="flex-1 py-2 bg-slate-900 text-white rounded text-xs font-bold shadow-sm">ADD SUBJECT</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {isBulkUploading && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-lg p-6 max-w-md w-full shadow-2xl border border-slate-200"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800">Bulk Registry Upload</h3>
                <button onClick={() => setIsBulkUploading(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4">
                <div className="p-8 border-2 border-dashed border-slate-200 rounded-lg text-center bg-slate-50 hover:bg-slate-100 transition-all cursor-pointer group" onClick={() => fileInputRef.current?.click()}>
                  <input 
                    type="file" 
                    accept=".csv" 
                    className="hidden" 
                    ref={fileInputRef}
                    onChange={handleBulkUpload}
                  />
                  <Upload className="w-8 h-8 text-slate-400 mx-auto mb-3 group-hover:text-blue-500 transition-colors" />
                  <p className="text-xs font-bold text-slate-600 uppercase tracking-widest">Click to upload CSV</p>
                  <p className="text-[10px] text-slate-400 mt-1">Required Headers: USN, Branch, Semester, ParentName, ParentPhone</p>
                </div>

                {uploadLoading && (
                  <div className="flex items-center justify-center gap-2 text-blue-600 animate-pulse text-[10px] font-bold uppercase">
                    <div className="w-2 h-2 bg-blue-600 rounded-full animate-ping" />
                    Processing Academic Datasheet...
                  </div>
                )}

                {uploadLogs.length > 0 && (
                  <div className="bg-slate-900 rounded p-3 max-h-48 overflow-y-auto space-y-1.5 custom-scrollbar">
                    {uploadLogs.map((log, i) => (
                      <div key={i} className={cn(
                        "text-[9px] font-mono leading-tight flex gap-2",
                        log.type === 'success' ? "text-emerald-400" : "text-rose-400"
                      )}>
                        <span className="shrink-0">[{log.type === 'success' ? 'OK' : 'ERR'}]</span>
                        <span>{log.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-2">
                   <button 
                    disabled={uploadLoading}
                    onClick={() => setIsBulkUploading(false)} 
                    className="flex-1 py-2 text-xs font-bold text-slate-400 hover:text-slate-600 disabled:opacity-50"
                  >
                    CLOSE
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {isEditingStudent && studentToEdit && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-lg p-6 max-w-sm w-full shadow-2xl border border-slate-200"
            >
              <h3 className="text-sm font-bold uppercase tracking-wider mb-6 text-slate-800">Edit Student Record</h3>
              <form onSubmit={handleUpdateStudent} className="space-y-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Full Name</label>
                  <input 
                    required 
                    value={studentToEdit.studentName}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:ring-1 ring-blue-400"
                    onChange={e => setStudentToEdit({...studentToEdit, studentName: e.target.value})}
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">USN (Seat Number)</label>
                  <input 
                    required 
                    value={studentToEdit.usn}
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:ring-1 ring-blue-400"
                    onChange={e => setStudentToEdit({...studentToEdit, usn: e.target.value.toUpperCase()})}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Semester</label>
                    <input 
                      type="number" 
                      value={studentToEdit.semester}
                      className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none"
                      onChange={e => setStudentToEdit({...studentToEdit, semester: parseInt(e.target.value)})}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Branch</label>
                    <select 
                      value={studentToEdit.branch}
                      className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none"
                      onChange={e => setStudentToEdit({...studentToEdit, branch: e.target.value})}
                    >
                      <option value="CSE">Computer Science</option>
                      <option value="ISE">Information Science</option>
                      <option value="ECE">Electronics & Communication</option>
                      <option value="EEE">Electrical & Electronics</option>
                      <option value="ME">Mechanical Engineering</option>
                      <option value="CV">Civil Engineering</option>
                      <option value="AI-ML">AI & Machine Learning</option>
                      <option value="AI-DS">AI & Data Science</option>
                      <option value="BT">Biotechnology</option>
                      <option value="CH">Chemical Engineering</option>
                      <option value="ROB">Robotics & Automation</option>
                      <option value="CYB">Cyber Security</option>
                      <option value="AE">Aeronautical Engineering</option>
                      <option value="AU">Automobile Engineering</option>
                      <option value="MN">Mining Engineering</option>
                      <option value="MR">Marine Engineering</option>
                      <option value="TEX">Textile Engineering</option>
                      <option value="B.Arch">Architecture</option>
                      <option value="IEM">Industrial Engineering & Management</option>
                      <option value="ENV">Environmental Engineering</option>
                      <option value="BME">Biomedical Engineering</option>
                      <option value="IT">Instrumentation Technology</option>
                      <option value="TCE">Telecommunication Engineering</option>
                      <option value="FT">Food Technology</option>
                      <option value="ML">Medical Electronics</option>
                      <option value="CCT">Ceramics & Cement Technology</option>
                      <option value="CSD">Computer Science & Design</option>
                      <option value="CB">Computer Science & Business Systems</option>
                      <option value="PE">Petrochemical Engineering</option>
                      <option value="NT">Nano Technology</option>
                      <option value="SM">Smart Manufacturing</option>
                      <option value="RAI">Robotics & AI</option>
                      <option value="MS">Microbiology</option>
                      <option value="MCA">MCA</option>
                      <option value="MBA">MBA</option>
                      <option value="M.Tech">M.Tech</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Parent Name</label>
                    <input 
                      required
                      value={studentToEdit.parentName}
                      className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:ring-1 ring-blue-400"
                      onChange={e => setStudentToEdit({...studentToEdit, parentName: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Parent Phone</label>
                    <input 
                      required
                      value={studentToEdit.parentPhone}
                      className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:ring-1 ring-blue-400"
                      onChange={e => setStudentToEdit({...studentToEdit, parentPhone: e.target.value})}
                    />
                  </div>
                </div>
                <div className="flex gap-2 pt-4">
                  <button type="button" onClick={() => { setIsEditingStudent(false); setStudentToEdit(null); }} className="flex-1 py-2 text-xs font-bold text-slate-400 hover:text-slate-600">CANCEL</button>
                  <button className="flex-1 py-2 bg-slate-900 text-white rounded text-xs font-bold shadow-sm">UPDATE</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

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
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Student Name</label>
                  <input 
                    required 
                    placeholder="Full Name"
                    className="w-full mt-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded text-xs outline-none focus:ring-1 ring-blue-400"
                    onChange={e => setNewStudent({...newStudent, studentName: e.target.value})}
                  />
                </div>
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
                      <option value="CSE">Computer Science</option>
                      <option value="ISE">Information Science</option>
                      <option value="ECE">Electronics & Communication</option>
                      <option value="EEE">Electrical & Electronics</option>
                      <option value="ME">Mechanical Engineering</option>
                      <option value="CV">Civil Engineering</option>
                      <option value="AI-ML">AI & Machine Learning</option>
                      <option value="AI-DS">AI & Data Science</option>
                      <option value="BT">Biotechnology</option>
                      <option value="CH">Chemical Engineering</option>
                      <option value="ROB">Robotics & Automation</option>
                      <option value="CYB">Cyber Security</option>
                      <option value="AE">Aeronautical Engineering</option>
                      <option value="AU">Automobile Engineering</option>
                      <option value="MN">Mining Engineering</option>
                      <option value="MR">Marine Engineering</option>
                      <option value="TEX">Textile Engineering</option>
                      <option value="B.Arch">Architecture</option>
                      <option value="IEM">Industrial Engineering & Management</option>
                      <option value="ENV">Environmental Engineering</option>
                      <option value="BME">Biomedical Engineering</option>
                      <option value="IT">Instrumentation Technology</option>
                      <option value="TCE">Telecommunication Engineering</option>
                      <option value="FT">Food Technology</option>
                      <option value="ML">Medical Electronics</option>
                      <option value="CCT">Ceramics & Cement Technology</option>
                      <option value="CSD">Computer Science & Design</option>
                      <option value="CB">Computer Science & Business Systems</option>
                      <option value="PE">Petrochemical Engineering</option>
                      <option value="NT">Nano Technology</option>
                      <option value="SM">Smart Manufacturing</option>
                      <option value="RAI">Robotics & AI</option>
                      <option value="MS">Microbiology</option>
                      <option value="MCA">MCA</option>
                      <option value="MBA">MBA</option>
                      <option value="M.Tech">M.Tech</option>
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <div className={cn(
                    "p-3 bg-slate-50 rounded border transition-all",
                    activeTab === 'attendance' ? "opacity-30 scale-95 md:origin-left" : "border-slate-100"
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
                  activeTab === 'attendance' ? "opacity-30 scale-95 md:origin-right" : "border-slate-100"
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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard title="Total Students" value={students.length.toString().padStart(2, '0')} color="blue" />
          <StatCard title="Low Attendance" value={students.length > 5 ? '02' : '00'} color="rose" />
          <StatCard title="Data Status" value="Unfrozen" color="amber" isStatus />
          
          <div className="md:col-span-3 bg-white p-6 border border-slate-200 rounded-xl shadow-sm">
             <div className="flex justify-between items-center mb-6">
               <h3 className="text-xs font-bold text-slate-800 uppercase tracking-widest">Academic Distribution</h3>
               <div className="flex gap-4">
                  <div className="flex items-center gap-1.5">
                    <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                    <span className="text-[10px] text-slate-500 font-bold uppercase">Average IA</span>
                  </div>
               </div>
             </div>
             <div className="flex flex-col md:flex-row gap-8 items-end h-auto md:h-40">
                <div className="w-full h-40 md:h-full bg-slate-50 flex items-end gap-2 px-6 pb-2 border border-slate-100 rounded-lg">
                   {[40, 70, 45, 90, 65, 80, 55, 85].map((h, i) => (
                     <div key={i} style={{ height: `${h}%` }} className="flex-1 bg-blue-500/60 rounded-t-sm hover:bg-blue-600 transition-all cursor-pointer group relative">
                        <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[8px] px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                          {h}%
                        </div>
                     </div>
                   ))}
                </div>
                <div className="w-full md:w-56 space-y-4 border-t md:border-t-0 md:border-l border-slate-100 pt-4 md:pt-0 md:pl-8">
                   <div className="space-y-1">
                     <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Overall Average GPA</p>
                     <p className="text-2xl font-mono text-slate-900 font-bold tracking-tighter">8.42</p>
                   </div>
                   <div className="space-y-1">
                     <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Database Sync</p>
                     <p className="text-sm font-mono text-emerald-600 font-bold">92% COMPLETED</p>
                   </div>
                </div>
             </div>
          </div>
        </div>
      )}

      {(activeTab === 'students' || activeTab === 'marks' || activeTab === 'attendance') && (
        <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between bg-white sticky top-0 z-10 gap-4">
            <div className="flex flex-col md:flex-row md:items-center space-y-3 md:space-y-0 md:space-x-3 flex-1 min-w-0">
               <div className="text-xs font-bold leading-none md:border-r border-slate-200 md:pr-3 text-slate-400 italic font-serif uppercase">
                 {activeTab === 'attendance' ? 'Attendance Registrar' : activeTab === 'marks' ? 'IA Score Interface' : 'Student Registry'}
               </div>
               <div className="relative w-full md:max-w-xs">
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
                 className="w-full md:w-auto px-3 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs font-bold text-slate-700 outline-none"
                 value={selectedSubject || ''}
                 onChange={e => setSelectedSubject(e.target.value)}
               >
                 {subjects.length === 0 && <option value="">No Subjects Formed</option>}
                 {subjects.map(s => <option key={s.id} value={s.id}>{s.code} | {s.name}</option>)}
               </select>
               <button 
                 onClick={() => setIsAddingSubject(true)}
                 className="hidden md:flex p-1.5 bg-slate-100 rounded text-slate-500 hover:bg-slate-200"
                 title="Manage Academic Setup"
               >
                 <Plus className="w-4 h-4" />
               </button>
               <select 
                 className="w-full md:w-auto px-3 py-1.5 bg-slate-50 border border-slate-200 rounded text-xs font-bold text-slate-700 outline-none shadow-sm"
                 value={branchFilter}
                 onChange={e => setBranchFilter(e.target.value)}
               >
                 <option value="ALL">All Departments</option>
                 <option value="CSE">Computer Science</option>
                 <option value="ISE">Information Science</option>
                 <option value="ECE">Electronics & Comm</option>
                 <option value="EEE">Electrical & Elec</option>
                 <option value="ME">Mechanical</option>
                 <option value="CV">Civil</option>
                 <option value="AI-ML">AI & ML</option>
                 <option value="AI-DS">AI & DS</option>
                 <option value="BT">Biotechnology</option>
                 <option value="CH">Chemical</option>
                 <option value="AE">Aeronautical</option>
                 <option value="AU">Automobile</option>
                 <option value="MN">Mining</option>
                 <option value="MR">Marine</option>
                 <option value="TEX">Textile</option>
                 <option value="B.Arch">Architecture</option>
                 <option value="IEM">Industrial Eng & Mgmt</option>
                 <option value="ENV">Environmental</option>
                 <option value="BME">Biomedical</option>
                 <option value="IT">Instrumentation</option>
                 <option value="TCE">Telecommunication</option>
                 <option value="FT">Food Tech</option>
                 <option value="ML">Medical Electronics</option>
                 <option value="CCT">Ceramics</option>
                 <option value="CSD">CS & Design</option>
                 <option value="CB">CS & Business Systems</option>
                 <option value="PE">Petrochemical</option>
                 <option value="NT">Nano Tech</option>
                 <option value="RAI">RAI</option>
                 <option value="AGR">Agricultural</option>
                 <option value="MCA">MCA</option>
                 <option value="MBA">MBA</option>
                 <option value="M.Tech">M.Tech</option>
               </select>
            </div>
            
            <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0 scrollbar-hide">
               {activeTab === 'students' && (
                 <>
                   <button 
                    onClick={() => setIsAddingSubject(true)}
                    className="px-3 py-1.5 bg-white border border-slate-200 text-slate-600 text-[10px] font-bold rounded hover:bg-slate-50 transition-colors uppercase tracking-widest flex items-center gap-2 shrink-0 shadow-sm"
                   >
                     <Plus className="w-3 h-3" />
                     Set Making Options
                   </button>
                   <button 
                    onClick={() => setIsBulkUploading(true)}
                    className="px-3 py-1.5 bg-slate-900 text-white text-[10px] font-bold rounded hover:bg-black transition-colors uppercase tracking-widest flex items-center gap-2 shrink-0"
                   >
                     <Upload className="w-3 h-3" />
                     Bulk Import
                   </button>
                 </>
               )}
               {activeTab === 'marks' && (
                 <button className="px-3 py-1.5 bg-slate-900 text-white text-[10px] font-bold rounded hover:bg-black transition-colors uppercase tracking-widest shrink-0">Export CSV</button>
               )}
                {activeTab === 'attendance' && (
                  <div className="flex gap-2 shrink-0">
                    <button 
                      onClick={() => setIsManagingTimetable(true)}
                      className="px-3 py-1.5 bg-white border border-slate-200 text-slate-600 text-[10px] font-bold rounded hover:bg-slate-50 transition-colors uppercase tracking-widest flex items-center gap-2 shadow-sm"
                    >
                      <Calendar className="w-3 h-3" />
                      Academic Timetable
                    </button>
                    <button 
                      onClick={exportAttendancePDF}
                      className="px-3 py-1.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded hover:bg-slate-200 transition-colors uppercase tracking-widest flex items-center gap-2 border border-slate-200"
                    >
                      <Download className="w-3 h-3" />
                      Download PDF
                    </button>
                    <button className="px-3 py-1.5 bg-emerald-600 text-white text-[10px] font-bold rounded hover:bg-emerald-700 transition-colors uppercase tracking-widest">Mark All Present</button>
                  </div>
                )}
               {activeTab === 'students' && (
                 <button 
                  onClick={() => setIsAddingStudent(true)}
                  className="px-4 py-2 bg-blue-600 text-white rounded text-xs font-bold shadow-sm hover:bg-blue-700 active:scale-95 transition-all text-[10px] uppercase tracking-widest shrink-0"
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
                      <div className="flex flex-col">
                        <span className="font-bold text-blue-600 uppercase tracking-tighter">{student.usn}</span>
                        <span className="text-[9px] text-slate-400 font-sans font-medium uppercase truncate max-w-[120px]">{student.studentName || 'Unregistered Name'}</span>
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-800 font-sans font-medium">{student.branch}</span>
                        <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-500">S-{student.semester}</span>
                      </div>
                    </td>
                    <td className="p-3 text-slate-400 italic">{student.parentPhone}</td>
                    <td className="p-3 text-right pr-6 flex items-center justify-end">
                      {activeTab === 'students' && (
                        <button 
                          onClick={() => { setStudentToEdit(student); setIsEditingStudent(true); }}
                          className="p-1.5 hover:bg-slate-200 rounded text-slate-400 hover:text-slate-600 transition-colors mr-2"
                          title="Edit Profile"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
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
