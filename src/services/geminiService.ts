import { GoogleGenAI } from "@google/genai";
import { Marks, Attendance, Subject } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export async function analyzePerformance(
  marks: Marks[], 
  attendance: Attendance[], 
  studentProfile: any,
  subjects: any[]
) {
  const dataContext = {
    profile: studentProfile,
    academicRecords: marks.map(m => ({
      subject: subjects.find(s => s.id === m.subjectId)?.name || m.subjectId,
      ia1: m.ia1,
      ia2: m.ia2,
      ia3: m.ia3,
      modules: m.modules
    })),
    attendance: attendance.map(a => ({
      subject: subjects.find(s => s.id === a.subjectId)?.name || a.subjectId,
      percentage: a.percentage
    }))
  };

  const prompt = `
    You are a professional academic counselor for VTU (Visvesvaraya Technological University) students.
    Analyze the following student performance data and provide a constructive, encouraging, and actionable summary.
    
    Data: ${JSON.stringify(dataContext)}

    Requirements:
    1. Categorize the student as "Fast Learner", "Average Learner", or "Slow Learner".
    2. Provide a subject-wise deep dive highlight.
    3. Give exactly 3 specific study strategies or improvement tips based on the module-wise performance.
    4. Keep it concise but professional.
    5. Use Markdown for formatting.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text || "No analysis generated.";
  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    return "I'm sorry, I couldn't analyze your performance right now. Please try again later.";
  }
}

export async function analyzeSubject(
  subject: Subject,
  marks: Marks | undefined,
  attendance: Attendance | undefined
) {
  if (!marks) return "No academic records available for this subject yet.";

  const prompt = `
    Subject: ${subject.name} (${subject.code})
    Internal Assessment Scores: IA1: ${marks.ia1}/20, IA2: ${marks.ia2}/20, IA3: ${marks.ia3}/20
    Weighted Module Scores: Mod1: ${marks.modules.m1}, Mod2: ${marks.modules.m2}, Mod3: ${marks.modules.m3}, Mod4: ${marks.modules.m4}, Mod5: ${marks.modules.m5} (Max 20 each)
    Attendance: ${attendance?.percentage || 0}%

    Task: Provide a 2-sentence tactical academic advice for this specific subject.
    Focus on whether the student needs to improve attendance, focus on specific modules based on scores, or maintain current performance.
    Format: Return ONLY the advice text.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text || "No specific advice available.";
  } catch (error) {
    return "Advice currently unavailable.";
  }
}
