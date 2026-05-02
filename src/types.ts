export type UserRole = 'teacher' | 'student';

export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  displayName: string;
}

export interface StudentProfile {
  uid: string;
  usn: string;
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
  subjectId: string;
  semester: number;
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
  subjectId: string;
  semester: number;
  percentage: number;
  updatedAt: any; // Firestore Timestamp
}

export type PerformanceCategory = 'Fast Learner' | 'Average Learner' | 'Slow Learner';
