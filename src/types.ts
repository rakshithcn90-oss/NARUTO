export type UserRole = 'teacher' | 'student';

export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  displayName: string;
}

export interface StudentProfile {
  id?: string;
  uid: string;
  usn: string;
  studentName: string;
  branch: string;
  semester: number;
  parentPhone: string;
  parentName: string;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  semester: number;
}

export interface Marks {
  id: string;
  studentId: string;
  studentName: string;
  subjectId: string;
  semester: number;
  branch: string;
  ia1: number;
  ia2: number;
  ia3: number;
  modules: {
    m1: number;
    m2: number;
    m3: number;
    m4: number;
    m5: number;
  };
  isFrozen: boolean;
  teacherId: string;
  updatedAt: any; // Firestore Timestamp
}

export interface Attendance {
  id: string;
  studentId: string;
  studentName: string;
  subjectId: string;
  branch: string;
  semester: number;
  percentage: number;
  teacherId: string;
  updatedAt: any; // Firestore Timestamp
}

export interface TimeSlot {
  subjectId: string;
  startTime: string; // "09:00"
  endTime: string;   // "10:00"
}

export interface DaySchedule {
  day: string; // "Monday", etc.
  slots: TimeSlot[];
}

export interface Timetable {
  id?: string;
  studentId?: string; // Optional: individual
  branch: string;     // Branch level
  semester: number;   // Semester level
  schedules: DaySchedule[];
  updatedAt?: any;
}

export type PerformanceCategory = 'Fast Learner' | 'Average Learner' | 'Slow Learner';
