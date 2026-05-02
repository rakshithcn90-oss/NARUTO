import React, { useState } from 'react';
import { analyzePerformance } from '../services/geminiService';
import { Marks, Attendance, Subject, StudentProfile } from '../types';
import { Sparkles, Send, Bot, User, Loader2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

interface AIChatbotProps {
  marks: Marks[];
  attendance: Attendance[];
  profile: StudentProfile | null;
  subjects: Subject[];
}

export const AIChatbot: React.FC<AIChatbotProps> = ({ marks, attendance, profile, subjects }) => {
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant', content: string }[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const startAnalysis = async () => {
    if (isAnalyzing) return;
    
    setIsAnalyzing(true);
    setMessages([{ role: 'user', content: 'Please analyze my performance and give me suggestions.' }]);
    
    const feedback = await analyzePerformance(marks, attendance, profile, subjects);
    
    setMessages(prev => [...prev, { role: 'assistant', content: feedback }]);
    setIsAnalyzing(false);
  };

  return (
    <div className="max-w-4xl mx-auto h-[calc(100vh-200px)] flex flex-col bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
      <div className="p-6 border-b border-gray-100 bg-gradient-to-r from-blue-600 to-indigo-700 text-white flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-white/20 rounded-lg">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold">AI Academic Counselor</h3>
            <p className="text-xs text-blue-100 italic">Analyzing your VTU progress...</p>
          </div>
        </div>
        {!messages.length && (
           <button 
             onClick={startAnalysis}
             disabled={isAnalyzing}
             className="px-4 py-2 bg-white text-blue-700 rounded-xl font-bold text-sm shadow-lg hover:bg-blue-50 transition-all flex items-center gap-2"
           >
             {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-500" />}
             Start Analysis
           </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/50">
        <AnimatePresence>
          {messages.length === 0 && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center justify-center h-full text-center space-y-4"
            >
              <div className="p-4 bg-blue-50 rounded-full">
                <Sparkles className="w-12 h-12 text-blue-500" />
              </div>
              <div>
                <h4 className="text-xl font-bold text-slate-900">Ready to level up?</h4>
                <p className="text-slate-500 max-w-sm mt-2">
                  Click the button above to get a personalized breakdown of your marks and attendance.
                </p>
              </div>
            </motion.div>
          )}

          {messages.map((msg, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, x: msg.role === 'user' ? 20 : -20 }}
              animate={{ opacity: 1, x: 0 }}
              className={cn(
                "flex gap-4 max-w-[85%]",
                msg.role === 'user' ? "ml-auto flex-row-reverse" : "mr-auto"
              )}
            >
              <div className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-sm",
                msg.role === 'user' ? "bg-slate-800 text-white" : "bg-blue-600 text-white"
              )}>
                {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>
              <div className={cn(
                "p-4 rounded-2xl shadow-sm",
                msg.role === 'user' ? "bg-white border border-gray-100 rounded-tr-none" : "bg-blue-50 border border-blue-100 rounded-tl-none"
              )}>
                <div className="prose prose-sm prose-slate max-w-none">
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>
              </div>
            </motion.div>
          ))}
          {isAnalyzing && messages.length === 1 && (
            <div className="flex gap-4 max-w-[85%] mr-auto">
               <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center animate-pulse">
                <Bot className="w-4 h-4" />
              </div>
              <div className="p-4 bg-blue-50 border border-blue-100 rounded-2xl rounded-tl-none animate-pulse">
                <div className="flex gap-2">
                  <div className="w-2 h-2 bg-blue-300 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <div className="w-2 h-2 bg-blue-300 rounded-full animate-bounce" style={{ animationDelay: '200ms' }} />
                  <div className="w-2 h-2 bg-blue-300 rounded-full animate-bounce" style={{ animationDelay: '400ms' }} />
                </div>
              </div>
            </div>
          )}
        </AnimatePresence>
      </div>

      <div className="p-4 border-t border-gray-100 bg-white">
        <div className="flex gap-2 max-w-3xl mx-auto opacity-50 pointer-events-none">
          <input 
            type="text" 
            placeholder="Follow-up questions (Premium Feature)..." 
            className="flex-1 bg-gray-100 border-none rounded-xl px-4 py-2 outline-none cursor-not-allowed"
            readOnly
          />
          <button className="p-2 bg-blue-600 text-white rounded-xl shadow-md">
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
