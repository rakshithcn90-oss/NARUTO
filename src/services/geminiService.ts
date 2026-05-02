import { GoogleGenAI } from "@google/genai";
import { Marks, Attendance } from "../types";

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
