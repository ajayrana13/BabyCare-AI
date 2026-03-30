/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { motion, AnimatePresence } from "motion/react";
import { 
  Mic, Square, Loader2, Baby, Info, RefreshCw, Heart, AlertCircle, 
  ClipboardList, Camera, Music, Trophy, MessageSquare, Plus, Trash2, 
  Clock, Droplets, Moon, ChevronRight, Send, Sparkles, Play, Pause
} from 'lucide-react';
import Markdown from 'react-markdown';

// Initialize Gemini AI
const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

// --- Types ---

type Tab = 'interpreter' | 'tracker' | 'analyzer' | 'lullaby' | 'milestones' | 'chat' | 'profile';

interface BabyProfile {
  name: string;
  birthDate: string;
  gender: string;
  weight: string;
}

interface AnalysisResult {
  meaning: string;
  confidence: number;
  explanation: string;
  tips: string[];
}

interface LogEntry {
  id: string;
  type: 'feeding' | 'diaper' | 'sleep';
  timestamp: number;
  details: string;
}

interface Milestone {
  id: string;
  title: string;
  date: string;
  note: string;
}

interface ChatMessage {
  role: 'user' | 'model';
  content: string;
}

// --- Main Component ---

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('interpreter');
  
  // Shared State
  const [error, setError] = useState<string | null>(null);

  // 0. Profile State
  const [babyProfile, setBabyProfile] = useState<BabyProfile>(() => {
    const saved = localStorage.getItem('baby_profile');
    return saved ? JSON.parse(saved) : { name: '', birthDate: '', gender: '', weight: '' };
  });

  // 1. Interpreter State
  const [isRecording, setIsRecording] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [cryResult, setCryResult] = useState<AnalysisResult | null>(null);
  const [recordingTime, setRecordingTime] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // 2. Tracker State
  const [logs, setLogs] = useState<LogEntry[]>(() => {
    const saved = localStorage.getItem('baby_logs');
    return saved ? JSON.parse(saved) : [];
  });

  // 3. Analyzer State
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isAnalyzingPoop, setIsAnalyzingPoop] = useState(false);
  const [poopResult, setPoopResult] = useState<any | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // 4. Lullaby State
  const [isPlayingWhiteNoise, setIsPlayingWhiteNoise] = useState(false);
  const [isGeneratingLullaby, setIsGeneratingLullaby] = useState(false);
  const [generatedLullaby, setGeneratedLullaby] = useState<string | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const noiseNodeRef = useRef<AudioNode | null>(null);

  // 5. Milestones State
  const [milestones, setMilestones] = useState<Milestone[]>(() => {
    const saved = localStorage.getItem('baby_milestones');
    return saved ? JSON.parse(saved) : [];
  });

  // 6. Chat State
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);

  // Persistence
  useEffect(() => {
    localStorage.setItem('baby_logs', JSON.stringify(logs));
  }, [logs]);

  useEffect(() => {
    localStorage.setItem('baby_milestones', JSON.stringify(milestones));
  }, [milestones]);

  useEffect(() => {
    localStorage.setItem('baby_profile', JSON.stringify(babyProfile));
  }, [babyProfile]);

  // --- 0. Profile Logic ---

  const calculateAge = (birthDate: string) => {
    if (!birthDate) return null;
    const birth = new Date(birthDate);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - birth.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays < 30) return `${diffDays} days old`;
    const diffMonths = Math.floor(diffDays / 30.44);
    if (diffMonths < 12) return `${diffMonths} months old`;
    const diffYears = Math.floor(diffMonths / 12);
    return `${diffYears} years old`;
  };

  const getFeedingGuide = (birthDate: string) => {
    if (!birthDate) return "Set birth date in profile for feeding guide.";
    const birth = new Date(birthDate);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - birth.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const diffMonths = Math.floor(diffDays / 30.44);

    if (diffDays <= 7) return "Newborns usually take 30-60 ml every 2-3 hours.";
    if (diffDays <= 30) return "At this age, babies typically take 60-90 ml every 2-3 hours.";
    if (diffMonths <= 2) return "Try 120-150 ml every 3-4 hours.";
    if (diffMonths <= 4) return "Most babies take 150-180 ml every 3-4 hours.";
    if (diffMonths <= 6) return "180-240 ml every 4-5 hours. Watch for signs of readiness for solids!";
    if (diffMonths <= 9) return "Solids 2-3 times a day + 700-950 ml of breastmilk/formula.";
    return "Three meals of solids + 470-700 ml of milk/formula.";
  };

  // --- 1. Interpreter Logic ---

  const startRecording = async () => {
    try {
      setError(null);
      setCryResult(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        analyzeCry(blob);
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => setRecordingTime((prev) => prev + 1), 1000);
    } catch (err) {
      setError("Microphone access denied.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  const analyzeCry = async (blob: Blob) => {
    setIsAnalyzing(true);
    try {
      const reader = new FileReader();
      reader.readAsDataURL(blob);
      reader.onloadend = async () => {
        const base64Audio = (reader.result as string).split(',')[1];
        const response = await genAI.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: [{
            parts: [
              { text: "Analyze this baby's cry and return JSON with: meaning, confidence (0-1), explanation, tips (array)." },
              { inlineData: { mimeType: "audio/webm", data: base64Audio } }
            ]
          }],
          config: { responseMimeType: "application/json" }
        });
        setCryResult(JSON.parse(response.text));
      };
    } catch (err) {
      setError("Analysis failed.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  // --- 2. Tracker Logic ---

  const addLog = (type: LogEntry['type'], details: string) => {
    const newLog: LogEntry = {
      id: Date.now().toString(),
      type,
      timestamp: Date.now(),
      details
    };
    setLogs([newLog, ...logs]);
  };

  const deleteLog = (id: string) => {
    setLogs(logs.filter(l => l.id !== id));
  };

  // --- 3. Analyzer Logic ---

  const startCamera = async () => {
    setIsCameraOpen(true);
    setPoopResult(null);
    setCapturedImage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (err) {
      setError("Camera access denied.");
    }
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const context = canvasRef.current.getContext('2d');
      if (context) {
        canvasRef.current.width = videoRef.current.videoWidth;
        canvasRef.current.height = videoRef.current.videoHeight;
        context.drawImage(videoRef.current, 0, 0);
        const dataUrl = canvasRef.current.toDataURL('image/jpeg');
        setCapturedImage(dataUrl);
        setPoopResult(null);
        stopCamera();
        analyzePoop(dataUrl);
      }
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      setIsCameraOpen(false);
    }
  };

  const analyzePoop = async (dataUrl: string) => {
    setIsAnalyzingPoop(true);
    try {
      const base64Image = dataUrl.split(',')[1];
      const response = await genAI.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [{
          parts: [
            { text: "Analyze this baby diaper photo for health. Return JSON: status (Normal/Warning), colorDescription, consistency, advice, isEmergency (boolean)." },
            { inlineData: { mimeType: "image/jpeg", data: base64Image } }
          ]
        }],
        config: { responseMimeType: "application/json" }
      });
      setPoopResult(JSON.parse(response.text));
    } catch (err) {
      setError("Image analysis failed.");
    } finally {
      setIsAnalyzingPoop(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        setCapturedImage(dataUrl);
        setPoopResult(null);
        analyzePoop(dataUrl);
      };
      reader.readAsDataURL(file);
    }
  };

  // --- 4. Lullaby Logic ---

  const toggleWhiteNoise = () => {
    if (isPlayingWhiteNoise) {
      noiseNodeRef.current?.disconnect();
      setIsPlayingWhiteNoise(false);
    } else {
      if (!audioContextRef.current) audioContextRef.current = new AudioContext();
      const bufferSize = 2 * audioContextRef.current.sampleRate;
      const noiseBuffer = audioContextRef.current.createBuffer(1, bufferSize, audioContextRef.current.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) output[i] = Math.random() * 2 - 1;

      const whiteNoise = audioContextRef.current.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;
      whiteNoise.connect(audioContextRef.current.destination);
      whiteNoise.start();
      noiseNodeRef.current = whiteNoise;
      setIsPlayingWhiteNoise(true);
    }
  };

  const generateLullaby = async () => {
    setIsGeneratingLullaby(true);
    try {
      const response = await genAI.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: "Write a short, soothing 4-line lullaby for a newborn baby. Keep it sweet and simple."
      });
      setGeneratedLullaby(response.text);
    } catch (err) {
      setError("Lullaby generation failed.");
    } finally {
      setIsGeneratingLullaby(false);
    }
  };

  // --- 5. Milestones Logic ---

  const addMilestone = (title: string, note: string) => {
    const newMilestone: Milestone = {
      id: Date.now().toString(),
      title,
      date: new Date().toLocaleDateString(),
      note
    };
    setMilestones([newMilestone, ...milestones]);
  };

  // --- 6. Chat Logic ---

  const handleSendMessage = async () => {
    if (!chatInput.trim()) return;
    const userMsg: ChatMessage = { role: 'user', content: chatInput };
    setChatHistory([...chatHistory, userMsg]);
    setChatInput('');
    setIsChatLoading(true);

    const babyContext = babyProfile.name ? `The baby's name is ${babyProfile.name}. They are ${calculateAge(babyProfile.birthDate) || 'a newborn'}.` : '';

    try {
      const response = await genAI.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [...chatHistory, userMsg].map(m => ({
          role: m.role,
          parts: [{ text: m.content }]
        })),
        config: {
          systemInstruction: `You are a helpful, reassuring pediatric assistant for new parents. ${babyContext} Provide evidence-based advice but always remind them to consult a doctor for medical emergencies.`
        }
      });
      setChatHistory(prev => [...prev, { role: 'model', content: response.text }]);
    } catch (err) {
      setError("Chat failed.");
    } finally {
      setIsChatLoading(false);
    }
  };

  // --- UI Helpers ---

  const NavItem = ({ id, icon: Icon, label }: { id: Tab, icon: any, label: string }) => (
    <button
      onClick={() => setActiveTab(id)}
      className={`flex flex-col items-center gap-1 p-2 transition-all ${
        activeTab === id ? 'text-[#FFB7B2]' : 'text-[#BDB2A7]'
      }`}
    >
      <Icon className={`w-6 h-6 ${activeTab === id ? 'fill-current' : ''}`} />
      <span className="text-[10px] font-bold uppercase tracking-wider">{label}</span>
    </button>
  );

  return (
    <div className="min-h-screen bg-[#FDF6F0] text-[#4A4A4A] font-sans flex flex-col">
      {/* Header */}
      <header className="bg-white px-6 py-4 flex items-center justify-between shadow-sm sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <Baby className="w-8 h-8 text-[#FFB7B2]" />
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              {babyProfile.name ? `${babyProfile.name}'s Care` : 'BabyCare AI'}
            </h1>
            {babyProfile.birthDate && (
              <p className="text-[10px] font-bold text-[#BDB2A7] uppercase tracking-wider">
                {calculateAge(babyProfile.birthDate)}
              </p>
            )}
          </div>
        </div>
        <button 
          onClick={() => setActiveTab('profile')}
          className="bg-[#FDF6F0] p-2 rounded-full hover:bg-[#F5EBE0] transition-colors"
        >
          <Plus className="w-5 h-5 text-[#FFB7B2]" />
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 p-4 md:p-8 max-w-2xl mx-auto w-full pb-24">
        
        {error && (
          <div className="mb-6 bg-red-50 border border-red-100 p-3 rounded-xl flex items-center gap-2 text-red-500 text-sm">
            <AlertCircle className="w-4 h-4" />
            {error}
            <button onClick={() => setError(null)} className="ml-auto font-bold">×</button>
          </div>
        )}

        <AnimatePresence mode="wait">
          
          {/* TAB: PROFILE */}
          {activeTab === 'profile' && (
            <motion.div key="profile" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-6">
              <div className="bg-white rounded-3xl p-8 shadow-xl border border-[#F5EBE0]">
                <h2 className="text-lg font-bold mb-6 flex items-center gap-2">
                  <Baby className="w-5 h-5 text-[#FFB7B2]" />
                  Baby Profile
                </h2>
                
                <div className="space-y-4">
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-widest text-[#8E8E8E] mb-1 block">Baby's Name</label>
                    <input 
                      type="text" 
                      value={babyProfile.name}
                      onChange={(e) => setBabyProfile({...babyProfile, name: e.target.value})}
                      placeholder="Enter name"
                      className="w-full bg-[#FDF6F0] border border-[#F5EBE0] rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-[#FFB7B2]"
                    />
                  </div>
                  
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-widest text-[#8E8E8E] mb-1 block">Birth Date</label>
                    <input 
                      type="date" 
                      value={babyProfile.birthDate}
                      onChange={(e) => setBabyProfile({...babyProfile, birthDate: e.target.value})}
                      className="w-full bg-[#FDF6F0] border border-[#F5EBE0] rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-[#FFB7B2]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest text-[#8E8E8E] mb-1 block">Gender</label>
                      <select 
                        value={babyProfile.gender}
                        onChange={(e) => setBabyProfile({...babyProfile, gender: e.target.value})}
                        className="w-full bg-[#FDF6F0] border border-[#F5EBE0] rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-[#FFB7B2]"
                      >
                        <option value="">Select</option>
                        <option value="Boy">Boy</option>
                        <option value="Girl">Girl</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest text-[#8E8E8E] mb-1 block">Birth Weight</label>
                      <input 
                        type="text" 
                        value={babyProfile.weight}
                        onChange={(e) => setBabyProfile({...babyProfile, weight: e.target.value})}
                        placeholder="e.g. 3.5kg"
                        className="w-full bg-[#FDF6F0] border border-[#F5EBE0] rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-[#FFB7B2]"
                      />
                    </div>
                  </div>
                </div>

                <button 
                  onClick={() => setActiveTab('interpreter')}
                  className="w-full mt-8 bg-[#FFB7B2] text-white py-4 rounded-2xl font-bold shadow-lg shadow-[#FFB7B2]/30 hover:bg-[#FFA49E] transition-all"
                >
                  Save Profile
                </button>
              </div>
            </motion.div>
          )}

          {/* TAB: INTERPRETER */}
          {activeTab === 'interpreter' && (
            <motion.div key="interpreter" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-6">
              <div className="bg-white rounded-3xl p-8 shadow-xl shadow-[#E8DED4]/50 flex flex-col items-center border border-[#F5EBE0]">
                <h2 className="text-lg font-bold mb-2">Cry Interpreter</h2>
                <p className="text-sm text-[#8E8E8E] text-center mb-8">Record your baby's cry for 5-10 seconds.</p>
                
                <div className="relative mb-8">
                  {isRecording && (
                    <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1.5, opacity: 0.2 }} exit={{ scale: 0.8, opacity: 0 }} transition={{ repeat: Infinity, duration: 1.5 }} className="absolute inset-0 bg-[#FFB7B2] rounded-full" />
                  )}
                  <button
                    onClick={isRecording ? stopRecording : startRecording}
                    disabled={isAnalyzing}
                    className={`relative z-10 w-24 h-24 rounded-full flex items-center justify-center transition-all ${
                      isRecording ? 'bg-[#FF6B6B]' : 'bg-[#FFB7B2]'
                    } shadow-lg shadow-[#FFB7B2]/30`}
                  >
                    {isRecording ? <Square className="w-8 h-8 text-white fill-current" /> : <Mic className="w-10 h-10 text-white" />}
                  </button>
                </div>

                <div className="text-center">
                  {isRecording ? (
                    <div className="flex flex-col items-center gap-1">
                      <span className="text-2xl font-mono text-[#FF6B6B]">{recordingTime}s</span>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[#FF6B6B] animate-pulse">Recording...</span>
                    </div>
                  ) : isAnalyzing ? (
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="w-6 h-6 text-[#FFB7B2] animate-spin" />
                      <span className="text-xs text-[#8E8E8E]">Analyzing sound patterns...</span>
                    </div>
                  ) : <span className="text-xs text-[#8E8E8E]">Tap to start</span>}
                </div>
              </div>

              {cryResult && (
                <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl p-6 shadow-lg border border-[#F5EBE0]">
                  <div className="flex justify-between items-start mb-4">
                    <h3 className="text-2xl font-bold text-[#FFB7B2] capitalize">{cryResult.meaning}</h3>
                    <span className="text-[10px] font-bold bg-[#FDF6F0] px-2 py-1 rounded-lg text-[#8E8E8E]">{Math.round(cryResult.confidence * 100)}% Match</span>
                  </div>
                  <p className="text-sm text-[#6B6B6B] mb-6">{cryResult.explanation}</p>
                  <div className="space-y-2">
                    {cryResult.tips.map((tip, i) => (
                      <div key={i} className="flex gap-3 bg-[#FDF6F0] p-3 rounded-xl text-sm">
                        <div className="w-5 h-5 rounded-full bg-white flex items-center justify-center text-[10px] font-bold text-[#FFB7B2] shrink-0">{i+1}</div>
                        {tip}
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </motion.div>
          )}

          {/* TAB: TRACKER */}
          {activeTab === 'tracker' && (
            <motion.div key="tracker" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-6">
              {/* Feeding Guide Card */}
              <div className="bg-[#FFB7B2]/10 border border-[#FFB7B2]/20 p-4 rounded-2xl flex items-start gap-3">
                <Info className="w-5 h-5 text-[#FFB7B2] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-[10px] font-bold uppercase tracking-widest text-[#FFB7B2] mb-1">Feeding Guide</h4>
                  <p className="text-xs text-[#4A4A4A] leading-relaxed">
                    {getFeedingGuide(babyProfile.birthDate)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <button onClick={() => addLog('feeding', 'Bottle - 120ml')} className="bg-white p-4 rounded-2xl shadow-sm border border-[#F5EBE0] flex flex-col items-center gap-2">
                  <Droplets className="w-6 h-6 text-blue-300" />
                  <span className="text-[10px] font-bold uppercase">Feed</span>
                </button>
                <button onClick={() => addLog('diaper', 'Wet & Dirty')} className="bg-white p-4 rounded-2xl shadow-sm border border-[#F5EBE0] flex flex-col items-center gap-2">
                  <Baby className="w-6 h-6 text-yellow-500" />
                  <span className="text-[10px] font-bold uppercase">Diaper</span>
                </button>
                <button onClick={() => addLog('sleep', 'Nap started')} className="bg-white p-4 rounded-2xl shadow-sm border border-[#F5EBE0] flex flex-col items-center gap-2">
                  <Moon className="w-6 h-6 text-purple-300" />
                  <span className="text-[10px] font-bold uppercase">Sleep</span>
                </button>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-widest text-[#8E8E8E]">Recent Activity</h3>
                {logs.length === 0 ? (
                  <div className="text-center py-12 text-[#BDB2A7] text-sm italic">No logs yet. Start tracking above!</div>
                ) : (
                  logs.map(log => (
                    <div key={log.id} className="bg-white p-4 rounded-2xl shadow-sm border border-[#F5EBE0] flex items-center gap-4">
                      <div className={`p-2 rounded-xl ${
                        log.type === 'feeding' ? 'bg-blue-50 text-blue-400' :
                        log.type === 'diaper' ? 'bg-yellow-50 text-yellow-600' : 'bg-purple-50 text-purple-400'
                      }`}>
                        {log.type === 'feeding' ? <Droplets className="w-5 h-5" /> :
                         log.type === 'diaper' ? <Baby className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
                      </div>
                      <div className="flex-1">
                        <div className="text-sm font-bold capitalize">{log.type}</div>
                        <div className="text-xs text-[#8E8E8E]">{log.details}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-bold text-[#BDB2A7]">{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                        <button onClick={() => deleteLog(log.id)} className="text-red-300 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {/* TAB: ANALYZER */}
          {activeTab === 'analyzer' && (
            <motion.div key="analyzer" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-6">
              <div className="bg-white rounded-3xl p-6 shadow-xl border border-[#F5EBE0] flex flex-col items-center">
                <h2 className="text-lg font-bold mb-2">Health Analyzer</h2>
                <p className="text-xs text-[#8E8E8E] text-center mb-6">Analyze diaper contents for health indicators.</p>
                
                {isCameraOpen ? (
                  <div className="relative w-full aspect-square bg-black rounded-2xl overflow-hidden mb-4">
                    <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
                    <button onClick={capturePhoto} className="absolute bottom-4 left-1/2 -translate-x-1/2 w-16 h-16 bg-white rounded-full border-4 border-[#FFB7B2] flex items-center justify-center shadow-lg">
                      <Camera className="w-8 h-8 text-[#FFB7B2]" />
                    </button>
                    <button onClick={stopCamera} className="absolute top-4 right-4 bg-black/50 text-white p-2 rounded-full">×</button>
                  </div>
                ) : capturedImage ? (
                  <div className="relative w-full aspect-square rounded-2xl overflow-hidden mb-4 border-2 border-[#FFB7B2]">
                    <img src={capturedImage} className="w-full h-full object-cover" />
                    {!poopResult && (
                      <button 
                        onClick={() => {
                          setCapturedImage(null);
                          setIsAnalyzingPoop(false);
                        }}
                        className="absolute top-2 right-2 bg-black/50 text-white w-8 h-8 rounded-full flex items-center justify-center"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4 w-full mb-4">
                    <button onClick={startCamera} className="aspect-square bg-[#FDF6F0] rounded-2xl border-2 border-dashed border-[#E8DED4] flex flex-col items-center justify-center gap-3 text-[#BDB2A7] hover:border-[#FFB7B2] hover:text-[#FFB7B2] transition-colors">
                      <Camera className="w-8 h-8" />
                      <span className="text-[10px] font-bold uppercase tracking-widest">Open Camera</span>
                    </button>
                    <label className="aspect-square bg-[#FDF6F0] rounded-2xl border-2 border-dashed border-[#E8DED4] flex flex-col items-center justify-center gap-3 text-[#BDB2A7] cursor-pointer hover:border-[#FFB7B2] hover:text-[#FFB7B2] transition-colors">
                      <Plus className="w-8 h-8" />
                      <span className="text-[10px] font-bold uppercase tracking-widest">Upload Photo</span>
                      <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                    </label>
                  </div>
                )}

                {isAnalyzingPoop && (
                  <div className="flex items-center gap-2 text-[#FFB7B2] font-bold animate-pulse">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Analyzing...
                  </div>
                )}

                {poopResult && (
                  <div className={`w-full p-4 rounded-2xl border ${poopResult.isEmergency ? 'bg-red-50 border-red-100' : 'bg-green-50 border-green-100'}`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className={`text-xs font-bold uppercase tracking-widest ${poopResult.isEmergency ? 'text-red-500' : 'text-green-600'}`}>
                        Status: {poopResult.status}
                      </span>
                      {poopResult.isEmergency && <AlertCircle className="w-5 h-5 text-red-500" />}
                    </div>
                    <div className="text-sm font-bold mb-1">{poopResult.colorDescription}</div>
                    <p className="text-xs text-[#6B6B6B] mb-3">{poopResult.advice}</p>
                    <button 
                      onClick={() => {
                        setPoopResult(null);
                        setCapturedImage(null);
                      }} 
                      className="text-[10px] font-bold uppercase text-[#8E8E8E] underline"
                    >
                      Retake Photo
                    </button>
                  </div>
                )}
              </div>
              <canvas ref={canvasRef} className="hidden" />
            </motion.div>
          )}

          {/* TAB: LULLABY */}
          {activeTab === 'lullaby' && (
            <motion.div key="lullaby" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-6">
              <div className="bg-white rounded-3xl p-8 shadow-xl border border-[#F5EBE0] flex flex-col items-center">
                <div className="w-20 h-20 bg-[#FDF6F0] rounded-full flex items-center justify-center mb-6">
                  <Music className="w-10 h-10 text-[#FFB7B2]" />
                </div>
                <h2 className="text-lg font-bold mb-6">Soothing Sounds</h2>
                
                <button 
                  onClick={toggleWhiteNoise}
                  className={`w-full py-4 rounded-2xl flex items-center justify-center gap-3 transition-all ${
                    isPlayingWhiteNoise ? 'bg-[#FFB7B2] text-white' : 'bg-[#FDF6F0] text-[#4A4A4A]'
                  } font-bold shadow-sm`}
                >
                  {isPlayingWhiteNoise ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                  {isPlayingWhiteNoise ? 'Stop White Noise' : 'Play White Noise'}
                </button>

                <div className="w-full h-px bg-[#F5EBE0] my-8" />

                <h3 className="text-sm font-bold uppercase tracking-widest text-[#8E8E8E] mb-4">AI Lullaby Generator</h3>
                {isGeneratingLullaby ? (
                  <Loader2 className="w-8 h-8 text-[#FFB7B2] animate-spin" />
                ) : generatedLullaby ? (
                  <div className="w-full bg-[#FDF6F0] p-6 rounded-2xl text-center italic text-[#6B6B6B] relative">
                    <Sparkles className="absolute top-2 right-2 w-4 h-4 text-[#FFB7B2]" />
                    "{generatedLullaby}"
                    <button onClick={generateLullaby} className="block mt-4 text-[10px] font-bold uppercase text-[#FFB7B2] underline">Generate New</button>
                  </div>
                ) : (
                  <button onClick={generateLullaby} className="flex items-center gap-2 text-[#FFB7B2] font-bold">
                    <Sparkles className="w-5 h-5" />
                    Create a Custom Lullaby
                  </button>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB: MILESTONES */}
          {activeTab === 'milestones' && (
            <motion.div key="milestones" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Baby Book</h2>
                <button onClick={() => addMilestone('First Smile', 'Baby smiled today!')} className="bg-[#FFB7B2] text-white p-2 rounded-xl shadow-md">
                  <Plus className="w-5 h-5" />
                </button>
              </div>

              <div className="grid gap-4">
                {milestones.length === 0 ? (
                  <div className="text-center py-12 text-[#BDB2A7] italic">No milestones recorded yet.</div>
                ) : (
                  milestones.map(m => (
                    <div key={m.id} className="bg-white p-5 rounded-3xl shadow-sm border border-[#F5EBE0] relative overflow-hidden">
                      <div className="absolute top-0 left-0 w-1 h-full bg-[#FFB7B2]" />
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="font-bold text-[#FFB7B2]">{m.title}</h4>
                        <span className="text-[10px] font-bold text-[#BDB2A7]">{m.date}</span>
                      </div>
                      <p className="text-sm text-[#6B6B6B]">{m.note}</p>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {/* TAB: CHAT */}
          {activeTab === 'chat' && (
            <motion.div key="chat" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="flex flex-col h-[60vh]">
              <div className="flex-1 overflow-y-auto space-y-4 mb-4 pr-2 custom-scrollbar">
                {chatHistory.length === 0 && (
                  <div className="text-center py-12 text-[#BDB2A7]">
                    <MessageSquare className="w-12 h-12 mx-auto mb-4 opacity-20" />
                    <p className="text-sm italic">Ask me anything about your baby's health or care.</p>
                  </div>
                )}
                {chatHistory.map((msg, i) => (
                  <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] p-4 rounded-2xl text-sm ${
                      msg.role === 'user' ? 'bg-[#FFB7B2] text-white rounded-tr-none' : 'bg-white border border-[#F5EBE0] rounded-tl-none'
                    }`}>
                      <Markdown>{msg.content}</Markdown>
                    </div>
                  </div>
                ))}
                {isChatLoading && (
                  <div className="flex justify-start">
                    <div className="bg-white p-4 rounded-2xl rounded-tl-none border border-[#F5EBE0]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#FFB7B2]" />
                    </div>
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                <input 
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                  placeholder="Ask a question..."
                  className="flex-1 bg-white border border-[#F5EBE0] rounded-2xl px-4 py-3 text-sm focus:outline-none focus:border-[#FFB7B2]"
                />
                <button onClick={handleSendMessage} className="bg-[#FFB7B2] text-white p-3 rounded-2xl shadow-md">
                  <Send className="w-5 h-5" />
                </button>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-[#F5EBE0] px-4 py-2 flex justify-between items-center z-50">
        <NavItem id="interpreter" icon={Mic} label="Cry" />
        <NavItem id="tracker" icon={ClipboardList} label="Track" />
        <NavItem id="analyzer" icon={Camera} label="Health" />
        <NavItem id="lullaby" icon={Music} label="Sleep" />
        <NavItem id="milestones" icon={Trophy} label="Book" />
        <NavItem id="chat" icon={MessageSquare} label="Ask" />
      </nav>

      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #F5EBE0; border-radius: 10px; }
      `}} />
    </div>
  );
}
