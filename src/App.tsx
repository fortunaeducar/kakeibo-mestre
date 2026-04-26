/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useReducer } from 'react';
import { 
  PiggyBank, 
  Trash2, 
  Plus, 
  ArrowRight, 
  BookOpen, 
  Coffee, 
  HelpCircle, 
  ChefHat, 
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Award,
  AlertTriangle,
  History,
  LayoutDashboard,
  LogOut,
  User as UserIcon,
  X,
  Bell,
  Download
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell 
} from 'recharts';
import { ExpenseCategory, MonthData, Expense, Revenue, FixedExpense } from './types';
import { getMentorFeedback, getProactiveTips } from './services/geminiService';

// --- State Management ---

type Action = 
  | { type: 'SET_MONTH_DATA', payload: MonthData }
  | { type: 'ADD_REVENUE', payload: Revenue }
  | { type: 'ADD_FIXED', payload: FixedExpense }
  | { type: 'ADD_EXPENSE', payload: Expense }
  | { type: 'REMOVE_EXPENSE', payload: string }
  | { type: 'UPDATE_GOAL', payload: { savingsGoal: number, promises: string[] } }
  | { type: 'SUBMIT_REFLECTION', payload: MonthData['reflection'] };

const initialState: MonthData = {
  id: Date.now().toString(),
  month: new Date().getMonth(),
  year: new Date().getFullYear(),
  revenues: [],
  fixedExpenses: [],
  savingsGoal: 0,
  promises: [],
  dailyExpenses: [],
};

function monthReducer(state: MonthData, action: Action): MonthData {
  switch (action.type) {
    case 'SET_MONTH_DATA': return action.payload;
    case 'ADD_REVENUE': return { ...state, revenues: [...state.revenues, action.payload] };
    case 'ADD_FIXED': return { ...state, fixedExpenses: [...state.fixedExpenses, action.payload] };
    case 'ADD_EXPENSE': return { ...state, dailyExpenses: [...state.dailyExpenses, action.payload] };
    case 'REMOVE_EXPENSE': return { ...state, dailyExpenses: state.dailyExpenses.filter(e => e.id !== action.payload) };
    case 'UPDATE_GOAL': return { ...state, savingsGoal: action.payload.savingsGoal, promises: action.payload.promises };
    case 'SUBMIT_REFLECTION': return { ...state, reflection: action.payload };
    default: return state;
  }
}

// --- Icons / Assets ---

const CategoryIcon = ({ category }: { category: ExpenseCategory }) => {
  switch (category) {
    case ExpenseCategory.SURVIVAL: return <ChefHat className="w-4 h-4" />;
    case ExpenseCategory.LEISURE: return <Coffee className="w-4 h-4" />;
    case ExpenseCategory.CULTURE: return <BookOpen className="w-4 h-4" />;
    case ExpenseCategory.EXTRAS: return <HelpCircle className="w-4 h-4" />;
  }
};

// --- Components ---

export default function App() {
  const [state, dispatch] = useReducer(monthReducer, initialState);
  const [history, setHistory] = useState<MonthData[]>([]);
  const [view, setView] = useState<'setup' | 'dashboard' | 'reflection' | 'history'>('setup');
  const [selectedHistoryMonth, setSelectedHistoryMonth] = useState<MonthData | null>(null);
  const [showDecisionFlow, setShowDecisionFlow] = useState<Expense | null>(null);
  const [isMentorLoading, setIsMentorLoading] = useState(false);
  const [proactiveTip, setProactiveTip] = useState<string>("");

  // Totals
  const totalRevenue = state.revenues.reduce((acc, r) => acc + r.amount, 0);
  const totalFixed = state.fixedExpenses.reduce((acc, f) => acc + f.amount, 0);
  const wallet = totalRevenue - totalFixed;
  const currentExpenses = state.dailyExpenses.reduce((acc, e) => acc + e.amount, 0);
  const balance = wallet - currentExpenses;
  const overPlanned = currentExpenses > (wallet - state.savingsGoal);

  useEffect(() => {
    const savedCurrent = localStorage.getItem('kakebo_mestre_current');
    const savedHistory = localStorage.getItem('kakebo_mestre_history');
    
    if (savedHistory) {
      setHistory(JSON.parse(savedHistory));
    }

    if (savedCurrent) {
      const parsed = JSON.parse(savedCurrent);
      const now = new Date();
      // If it's the same month/year, load it as current
      if (parsed.month === now.getMonth() && parsed.year === now.getFullYear()) {
        dispatch({ type: 'SET_MONTH_DATA', payload: parsed });
        if (parsed.revenues.length > 0) setView('dashboard');
      } else {
        // If it's a different month, archive it to history if it has data
        if (parsed.dailyExpenses.length > 0 || parsed.revenues.length > 0) {
          setHistory(prev => {
            const updated = [...prev, parsed];
            localStorage.setItem('kakebo_mestre_history', JSON.stringify(updated));
            return updated;
          });
        }
        // Start fresh for the new month
        const fresh = { ...initialState, month: now.getMonth(), year: now.getFullYear(), id: Date.now().toString() };
        dispatch({ type: 'SET_MONTH_DATA', payload: fresh });
        localStorage.setItem('kakebo_mestre_current', JSON.stringify(fresh));
      }
    }
  }, []);

  const [lastLoggedCount, setLastLoggedCount] = useState(state.dailyExpenses.length);

  useEffect(() => {
    localStorage.setItem('kakebo_mestre_current', JSON.stringify(state));
    
    // Proactive Tips Fetching - Trigger when count changes and is a multiple of 3
    if (view === 'dashboard' && state.dailyExpenses.length > 0 && state.dailyExpenses.length !== lastLoggedCount && state.dailyExpenses.length % 3 === 0) {
      const fetchTip = async () => {
        const tip = await getProactiveTips(state);
        setProactiveTip(tip);
        setLastLoggedCount(state.dailyExpenses.length);
      };
      fetchTip();
    } else if (state.dailyExpenses.length !== lastLoggedCount) {
      setLastLoggedCount(state.dailyExpenses.length);
    }
  }, [state, view, lastLoggedCount]);

  const [activePromise, setActivePromise] = useState<string | null>(null);

  useEffect(() => {
    if (view === 'dashboard' && state.promises.length > 0) {
      const interval = setInterval(() => {
        const randomPromise = state.promises[Math.floor(Math.random() * state.promises.length)];
        setActivePromise(randomPromise);
        
        // Browser notification if permitted
        if (Notification.permission === 'granted' && Math.random() > 0.5) {
          new Notification("Mensagem do Mentor", {
            body: `Lembre-se da sua promessa: ${randomPromise}`,
            icon: "/favicon.ico"
          });
        }
      }, 1000 * 60 * 5); // Change every 5 minutes
      
      // Set initial
      setActivePromise(state.promises[Math.floor(Math.random() * state.promises.length)]);
      
      return () => clearInterval(interval);
    }
  }, [view, state.promises]);

  const requestNotificationPermission = () => {
    if ('Notification' in window) {
      Notification.requestPermission();
    }
  };

  const exportToPDF = (data: MonthData) => {
    const doc = new jsPDF();
    const monthNames = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
    const monthStr = monthNames[data.month];
    
    // Header
    doc.setFontSize(22);
    doc.setTextColor(74, 74, 53); // brand-primary
    doc.text(`Balanço Kakeibo - ${monthStr} ${data.year}`, 14, 20);
    
    doc.setFontSize(12);
    doc.setTextColor(100, 100, 100);
    doc.text(`Gerado em: ${new Date().toLocaleDateString('pt-BR')}`, 14, 30);

    const totalRevenue = data.revenues.reduce((acc, r) => acc + r.amount, 0);
    const totalFixed = data.fixedExpenses.reduce((acc, f) => acc + f.amount, 0);
    const totalDaily = data.dailyExpenses.reduce((acc, d) => acc + d.amount, 0);
    const totalExpenses = totalFixed + totalDaily;
    const balance = totalRevenue - totalExpenses;

    // Summary Table
    autoTable(doc, {
      startY: 40,
      head: [['Resumo Financeiro', 'Valor']],
      body: [
        ['Renda Total', `R$ ${totalRevenue.toFixed(2)}`],
        ['Despesas Fixas', `R$ ${totalFixed.toFixed(2)}`],
        ['Despesas Diárias', `R$ ${totalDaily.toFixed(2)}`],
        ['Saldo Final', `R$ ${balance.toFixed(2)}`],
        ['Meta de Economia', `R$ ${data.savingsGoal.toFixed(2)}`],
      ],
      theme: 'striped',
      headStyles: { fillColor: [74, 74, 53] }
    });

    // Daily Expenses Table
    if (data.dailyExpenses.length > 0) {
      doc.text("Despesas Diárias", 14, (doc as any).lastAutoTable.finalY + 15);
      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 20,
        head: [['Data', 'Descrição', 'Categoria', 'Valor']],
        body: data.dailyExpenses.map(e => [
          new Date(e.date).toLocaleDateString('pt-BR'),
          e.description,
          e.category,
          `R$ ${e.amount.toFixed(2)}`
        ]),
        theme: 'grid',
        headStyles: { fillColor: [74, 74, 53] }
      });
    }

    // Reflection & Feedback
    if (data.reflection) {
      const lastY = (doc as any).lastAutoTable.finalY || 40;
      let finalY = lastY + 15;

      if (finalY > 250) {
        doc.addPage();
        finalY = 20;
      }

      doc.setFontSize(14);
      doc.setTextColor(74, 74, 53);
      doc.text("Reflexão e Feedback do Mentor", 14, finalY);
      
      doc.setFontSize(10);
      doc.setTextColor(50, 50, 50);
      
      let currentY = finalY + 10;
      
      if (data.reflection.mentorFeedback) {
        doc.setFont("helvetica", "bolditalic");
        doc.text("Feedback do Mentor:", 14, currentY);
        doc.setFont("helvetica", "italic");
        const feedbackLines = doc.splitTextToSize(`"${data.reflection.mentorFeedback}"`, 180);
        doc.text(feedbackLines, 14, currentY + 5);
        currentY += (feedbackLines.length * 5) + 10;
      }

      doc.setFont("helvetica", "bold");
      doc.text("Sucessos e Aprendizados:", 14, currentY);
      doc.setFont("helvetica", "normal");
      const successLines = doc.splitTextToSize(data.reflection.successes || 'N/A', 180);
      doc.text(successLines, 14, currentY + 5);
    }

    doc.save(`Kakeibo_${monthStr}_${data.year}.pdf`);
  };

  const handleFinishSetup = () => {
    if (totalRevenue > 0) setView('dashboard');
  };

  const handleLogExpense = (expense: Expense) => {
    setShowDecisionFlow(expense);
  };

  const confirmExpense = () => {
    if (showDecisionFlow) {
      dispatch({ type: 'ADD_EXPENSE', payload: showDecisionFlow });
      setShowDecisionFlow(null);
    }
  };

  const calculateReflection = async () => {
    setIsMentorLoading(true);
    const feedback = await getMentorFeedback(state);
    dispatch({ 
      type: 'SUBMIT_REFLECTION', 
      payload: { 
        successes: state.reflection?.successes || "", 
        failures: state.reflection?.failures || "", 
        nextMonthImprovement: state.reflection?.nextMonthImprovement || "",
        mentorFeedback: feedback 
      } 
    });
    setIsMentorLoading(false);
    setView('reflection');
  };

  return (
    <div className="min-h-screen bg-paper text-text-body font-sans selection:bg-brand-primary/10 italic-serif">
      {/* Header */}
      <header className="fixed top-0 w-full z-40 bg-paper/80 backdrop-blur-md px-4 md:px-6 py-3 md:py-4 flex items-center justify-between border-b border-organic-border">
        <div className="flex items-center gap-2 md:gap-3">
          <div className="w-8 h-8 md:w-10 md:h-10 bg-brand-primary rounded-full flex items-center justify-center text-white shadow-lg">
            <PiggyBank className="w-5 h-5 md:w-6 md:h-6" />
          </div>
          <div className="hidden sm:block">
            <h1 className="font-serif text-lg md:text-xl font-bold tracking-tight text-brand-primary leading-none">Kakeibo Mestre</h1>
            <p className="text-[9px] md:text-[10px] uppercase tracking-widest text-brand-muted font-bold">Plano de finanças</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3 md:gap-6">
          {history.length > 0 && (
            <button 
              onClick={() => { setView('history'); setSelectedHistoryMonth(null); }}
              className={`text-[10px] md:text-xs font-bold uppercase tracking-widest transition-colors flex items-center gap-1 ${view === 'history' ? 'text-brand-primary' : 'text-brand-muted hover:text-brand-primary'}`}
            >
              <History className="w-3 h-3 md:w-4 md:h-4" /> <span className="hidden xs:inline">Histórico</span>
            </button>
          )}

          {view === 'dashboard' && 'Notification' in window && Notification.permission === 'default' && (
            <button 
              onClick={requestNotificationPermission}
              className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-brand-accent hover:text-brand-primary transition-colors flex items-center gap-1 animate-pulse"
            >
              <Bell className="w-3 h-3 md:w-4 md:h-4" /> <span className="hidden xs:inline">Alertas</span>
            </button>
          )}

          {view !== 'setup' && view !== 'history' && (
            <button 
              onClick={() => setView('setup')}
              className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-brand-muted hover:text-brand-primary transition-colors flex items-center gap-1"
            >
              <span className="hidden xs:inline">Configurar</span> <ChevronRight className="w-3 h-3 md:w-4 md:h-4" />
            </button>
          )}
          
          {(view === 'history' || view === 'reflection') && (
            <button 
              onClick={() => setView('dashboard')}
              className="text-[10px] md:text-xs font-bold uppercase tracking-widest text-brand-muted hover:text-brand-primary transition-colors flex items-center gap-1"
            >
              <span className="hidden xs:inline">Dashboard</span> <LayoutDashboard className="w-3 h-3 md:w-4 md:h-4" />
            </button>
          )}
        </div>
      </header>

      <main className="pt-24 md:pt-28 pb-32 px-4 md:px-6 max-w-2xl mx-auto">
        <AnimatePresence mode="wait">
          {view === 'setup' && (
            <motion.div 
              key="setup"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-12"
            >
              <section>
                <h2 className="font-serif text-3xl mb-8 leading-tight italic text-brand-primary">Prepare seu planejamento mensal.</h2>
                
                {/* Revenues */}
                <div className="space-y-4 mb-10">
                  <h3 className="text-xs uppercase tracking-widest font-bold text-brand-muted">Rendas & Salários</h3>
                  <div className="grid gap-3">
                    {state.revenues.map(r => (
                      <div key={r.id} className="bg-white p-4 rounded-[1.5rem] flex justify-between items-center shadow-sm border border-organic-border">
                        <span className="font-medium text-text-body">{r.description}</span>
                        <span className="font-mono text-brand-primary">R$ {r.amount.toFixed(2)}</span>
                      </div>
                    ))}
                    <AddSetupItem 
                      placeholder="Ex: Salário Base" 
                      onAdd={(d, a) => dispatch({ type: 'ADD_REVENUE', payload: { id: Date.now().toString(), description: d, amount: a } })} 
                    />
                  </div>
                </div>

                {/* Fixed Expenses */}
                <div className="space-y-4 mb-10">
                  <h3 className="text-xs uppercase tracking-widest font-bold text-brand-muted">Gastos Fixos</h3>
                  <div className="grid gap-3">
                    {state.fixedExpenses.map(f => (
                      <div key={f.id} className="bg-white p-4 rounded-[1.5rem] flex justify-between items-center shadow-sm border border-organic-border">
                        <span className="font-medium text-text-body">{f.description}</span>
                        <span className="font-mono text-brand-accent">R$ {f.amount.toFixed(2)}</span>
                      </div>
                    ))}
                    <AddSetupItem 
                      placeholder="Ex: Aluguel" 
                      onAdd={(d, a) => dispatch({ type: 'ADD_FIXED', payload: { id: Date.now().toString(), description: d, amount: a } })} 
                    />
                  </div>
                </div>

                {/* Savings Goal */}
                <div className="bg-brand-primary text-white p-8 rounded-[2.5rem] space-y-4 shadow-2xl">
                  <h3 className="text-xs uppercase tracking-widest font-bold text-white/50">Meta de Economia</h3>
                  <div className="flex items-center gap-4">
                    <span className="text-4xl font-serif">R$</span>
                    <input 
                      type="number" 
                      value={state.savingsGoal || ''}
                      onChange={(e) => dispatch({ type: 'UPDATE_GOAL', payload: { ...state, savingsGoal: Number(e.target.value) } })}
                      className="bg-transparent text-5xl font-serif focus:outline-none w-full"
                      placeholder="0,00"
                    />
                  </div>
                  <p className="text-sm text-white/70 italic font-serif">Quanto você deseja que seu "Porquinho" guarde este mês?</p>
                </div>

                {/* Promises */}
                <div className="space-y-4 mt-10">
                  <h3 className="text-xs uppercase tracking-widest font-bold text-brand-muted">Minhas Promessas</h3>
                  <div className="grid gap-3">
                    {state.promises.map((p, idx) => (
                      <div key={idx} className="bg-white p-4 rounded-[1.5rem] flex justify-between items-center shadow-sm border border-organic-border">
                        <span className="font-medium text-text-body italic">"{p}"</span>
                        <button 
                          onClick={() => dispatch({ type: 'UPDATE_GOAL', payload: { ...state, promises: state.promises.filter((_, i) => i !== idx) } })}
                          className="text-brand-muted hover:text-brand-accent transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    <AddPromiseItem 
                      onAdd={(p) => dispatch({ type: 'UPDATE_GOAL', payload: { ...state, promises: [...state.promises, p] } })} 
                    />
                  </div>
                </div>
              </section>

              <button 
                onClick={handleFinishSetup}
                disabled={totalRevenue === 0}
                className="w-full bg-brand-primary text-white py-5 rounded-full font-serif italic text-lg hover:bg-[#4a4a35] active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-xl"
              >
                Começar Mês <ArrowRight className="w-5 h-5" />
              </button>
            </motion.div>
          )}

          {view === 'dashboard' && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-12"
            >
              {/* Wallet Summary */}
              <header className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white p-4 md:p-6 rounded-[1.5rem] md:rounded-[2rem] border border-organic-border shadow-sm relative overflow-hidden group">
                  <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-20 transition-opacity">
                    <PiggyBank className="w-10 h-10 md:w-12 md:h-12 text-brand-primary" />
                  </div>
                  <h4 className="text-[10px] uppercase font-bold tracking-widest text-brand-muted mb-1">Carteira</h4>
                  <p className="text-2xl md:text-3xl font-serif font-bold text-brand-primary">R$ {balance.toFixed(2)}</p>
                  <div className="mt-4 h-1 w-full bg-warm-bg rounded-full overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-1000 ${overPlanned ? 'bg-brand-accent' : 'bg-brand-primary'}`}
                      style={{ width: `${Math.min(100, (currentExpenses / (wallet - state.savingsGoal)) * 100)}%` }}
                    />
                  </div>
                </div>
                
                <div className="bg-brand-primary text-white p-4 md:p-6 rounded-[1.5rem] md:rounded-[2rem] shadow-xl relative overflow-hidden group">
                  <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-20 transition-opacity">
                    <BookOpen className="w-10 h-10 md:w-12 md:h-12" />
                  </div>
                  <h4 className="text-[10px] uppercase font-bold tracking-widest text-white/50 mb-1">Meta de Economia</h4>
                  <p className="text-2xl md:text-3xl font-serif font-bold">R$ {state.savingsGoal.toFixed(2)}</p>
                  <p className="mt-4 text-[10px] uppercase font-bold tracking-widest text-white/40">
                    {overPlanned ? 'Meta em risco!' : 'No caminho certo'}
                  </p>
                </div>
              </header>

              {/* Status Visual */}
              <div className="flex flex-col items-center justify-center py-6">
                 {activePromise && (
                   <motion.div 
                     initial={{ opacity: 0, y: -20 }}
                     animate={{ opacity: 1, y: 0 }}
                     className="w-full mb-6 p-4 bg-brand-accent/5 border border-brand-accent/10 rounded-2xl flex items-center gap-3"
                   >
                     <div className="w-8 h-8 bg-brand-accent/10 rounded-full flex items-center justify-center text-brand-accent">
                       <HelpCircle className="w-4 h-4" />
                     </div>
                     <div className="flex-1">
                       <p className="text-[10px] uppercase font-bold tracking-widest text-brand-accent">Lembrete de Promessa</p>
                       <p className="text-sm font-medium text-text-body">{activePromise}</p>
                     </div>
                   </motion.div>
                 )}

                 {proactiveTip && (
                   <motion.div 
                     initial={{ opacity: 0, scale: 0.9 }}
                     animate={{ opacity: 1, scale: 1 }}
                     className="mb-8 p-6 bg-brand-primary/5 rounded-[2.5rem] border border-brand-primary/10 relative"
                   >
                     <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-brand-primary text-white text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full shadow-lg">
                       Dica do Mentor
                     </div>
                     <p className="text-sm font-serif italic text-brand-primary text-center leading-relaxed">
                       "{proactiveTip}"
                     </p>
                   </motion.div>
                 )}

                 <div className={`relative transition-all duration-500 ${overPlanned ? 'scale-110' : 'scale-100'}`}>
                    {overPlanned ? (
                       <div className="flex flex-col items-center gap-2 group">
                          <div className="w-20 h-20 bg-brand-accent/10 rounded-full flex items-center justify-center mb-2">
                            <span className="text-5xl">🐺</span>
                          </div>
                          <span className="font-serif italic text-lg text-brand-accent">O Lobo está roncando...</span>
                       </div>
                    ) : (
                       <div className="flex flex-col items-center gap-2">
                          <div className="w-20 h-20 bg-brand-primary/10 rounded-full flex items-center justify-center mb-2">
                            <span className="text-5xl">🐷</span>
                          </div>
                          <span className="font-serif italic text-lg text-brand-primary">O Porquinho está sorrindo!</span>
                       </div>
                    )}
                 </div>
              </div>

              {/* Log Section */}
              <section className="space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-2xl italic text-brand-primary">Diário de Gastos</h3>
                  <div className="flex gap-2">
                     <span className="text-[10px] font-bold uppercase py-1 px-3 bg-warm-bg rounded-full text-brand-muted border border-organic-border">
                        {state.dailyExpenses.length} Registros
                     </span>
                  </div>
                </div>
                
                <ExpenseLogger onLog={handleLogExpense} />

                <div className="space-y-3">
                  {state.dailyExpenses.slice().reverse().map(e => (
                    <motion.div 
                      layout
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      key={e.id} 
                      className="bg-white p-4 rounded-[1.5rem] flex items-center justify-between group hover:shadow-md transition-shadow border border-organic-border"
                    >
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-warm-bg rounded-xl text-brand-muted group-hover:text-brand-primary transition-colors">
                          <CategoryIcon category={e.category} />
                        </div>
                        <div>
                          <p className="font-medium text-text-body">{e.description}</p>
                          <div className="flex items-center gap-2">
                            <p className="text-[10px] text-brand-muted uppercase font-bold tracking-widest">{e.category}</p>
                            <span className="text-[10px] text-brand-muted/80 font-mono">• {new Date(e.date).toLocaleDateString('pt-BR')}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className={`font-mono font-bold ${e.category === ExpenseCategory.EXTRAS ? 'text-brand-accent' : 'text-brand-primary'}`}>
                          R$ {e.amount.toFixed(2)}
                        </span>
                        <button 
                          onClick={() => dispatch({ type: 'REMOVE_EXPENSE', payload: e.id })}
                          className="p-1 text-brand-muted/30 hover:text-brand-accent transition-colors opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                  {state.dailyExpenses.length === 0 && (
                    <div className="text-center py-12 text-brand-muted italic font-serif">
                      Nenhum gasto registrado hoje, mestre. Sua carteira está em paz.
                    </div>
                  )}
                </div>
              </section>

              <button 
                onClick={calculateReflection}
                className="w-full bg-white border-2 border-brand-primary text-brand-primary py-5 rounded-full font-serif italic text-lg hover:bg-brand-primary hover:text-white transition-all shadow-lg flex items-center justify-center gap-2"
              >
                Fazer Balanço do Mês <History className="w-5 h-5" />
              </button>
            </motion.div>
          )}

          {view === 'history' && (
            <motion.div 
              key="history"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              <header className="text-center space-y-2">
                <h2 className="font-serif text-3xl italic text-brand-primary">Sua Jornada Financeira</h2>
                <p className="text-xs uppercase tracking-widest font-bold text-brand-muted">Registros de meses anteriores</p>
              </header>

              <HistoryComparison data={[...history, state]} />
              <SpendingComparison data={[...history, state]} />

              <div className="grid gap-4">
                {history.length === 0 ? (
                  <div className="text-center py-20 bg-white rounded-[2rem] border border-organic-border">
                    <p className="text-brand-muted italic font-serif text-lg">Nenhum mês arquivado ainda, mestre.</p>
                  </div>
                ) : (
                  history.slice().sort((a,b) => b.year !== a.year ? b.year - a.year : b.month - a.month).map(m => {
                    const rev = m.revenues.reduce((acc, r) => acc + r.amount, 0);
                    const fix = m.fixedExpenses.reduce((acc, f) => acc + f.amount, 0);
                    const var_ = m.dailyExpenses.reduce((acc, e) => acc + e.amount, 0);
                    const saved = rev - fix - var_;
                    const monthNames = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
                    
                    return (
                      <button 
                        key={m.id}
                        onClick={() => setSelectedHistoryMonth(m)}
                        className="bg-white p-6 rounded-[2rem] border border-organic-border text-left group hover:shadow-md transition-all flex justify-between items-center w-full"
                      >
                        <div>
                          <p className="font-serif text-2xl text-brand-primary italic">{monthNames[m.month]} {m.year}</p>
                          <p className={`text-xs font-bold uppercase tracking-widest ${saved >= m.savingsGoal ? 'text-green-600' : 'text-brand-accent'}`}>
                            {saved >= m.savingsGoal ? 'Meta Alcançada' : 'Consumo Elevado'}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] uppercase font-bold tracking-widest text-brand-muted">Economia Real</p>
                          <p className="text-xl font-mono font-bold text-brand-primary">R$ {saved.toFixed(2)}</p>
                          <ChevronRight className="w-5 h-5 ml-auto mt-2 text-brand-muted opacity-30 group-hover:opacity-100 transition-opacity" />
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}

          {view === 'reflection' && (
            <motion.div 
              key="reflection"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-12"
            >
              <section className="bg-white p-6 md:p-10 rounded-[2rem] md:rounded-[3rem] shadow-2xl border border-organic-border space-y-8">
                <div className="text-center space-y-2">
                  <h2 className="font-serif text-3xl md:text-4xl italic mb-2 text-brand-primary">A Batalha Final</h2>
                  <p className="text-[10px] uppercase tracking-[0.2em] font-bold text-brand-muted">Resultados Reais vs. Planejado</p>
                  
                  <button 
                    onClick={() => exportToPDF(state)}
                    className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-brand-primary text-white rounded-full text-xs font-bold uppercase tracking-widest hover:bg-[#4a4a35] transition-all shadow-md group"
                  >
                    <Download className="w-4 h-4 group-hover:translate-y-0.5 transition-transform" /> 
                    Baixar Relatório PDF
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-8 py-6 md:py-8 border-y border-organic-border">
                  <div className="text-center space-y-1">
                    <p className="text-[10px] uppercase font-bold tracking-widest text-brand-muted">Economia Prevista</p>
                    <p className="text-2xl md:text-3xl font-serif text-brand-muted">R$ {state.savingsGoal.toFixed(2)}</p>
                  </div>
                  <div className="text-center space-y-1">
                    <p className="text-[10px] uppercase font-bold tracking-widest text-brand-primary font-bold">Economia Real</p>
                    <p className={`text-2xl md:text-3xl font-serif font-bold ${balance >= state.savingsGoal ? 'text-brand-primary' : 'text-brand-accent'}`}>
                      R$ {balance.toFixed(2)}
                    </p>
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="bg-warm-bg p-6 rounded-[2rem] space-y-4 border-l-4 border-brand-primary">
                    <div className="flex items-center gap-2 text-brand-primary">
                      <LayoutDashboard className="w-5 h-5" />
                      <h3 className="font-bold uppercase tracking-widest text-xs">Feedback do Mentor</h3>
                    </div>
                    {isMentorLoading ? (
                      <div className="py-4 space-y-2">
                        <div className="h-3 bg-brand-muted/20 rounded-full w-full animate-pulse" />
                        <div className="h-3 bg-brand-muted/20 rounded-full w-3/4 animate-pulse" />
                      </div>
                    ) : (
                      <p className="text-text-body leading-relaxed font-serif italic text-lg">
                        "{state.reflection?.mentorFeedback}"
                      </p>
                    )}
                  </div>

                  <div className="space-y-4">
                     <textarea 
                        placeholder="Quais foram seus êxitos e fracassos este mês? O que você pode melhorar?"
                        className="w-full bg-paper p-6 rounded-[2rem] font-serif text-lg focus:outline-none border border-organic-border focus:border-brand-primary transition-colors min-h-[150px]"
                        value={state.reflection?.successes || ""}
                        onChange={(e) => dispatch({ type: 'SUBMIT_REFLECTION', payload: { ...state.reflection!, successes: e.target.value } })}
                     />
                  </div>
                </div>
              </section>

              <button 
                onClick={() => setView('dashboard')}
                className="w-full bg-brand-primary text-white py-5 rounded-full font-serif italic text-lg hover:bg-[#4a4a35] shadow-xl transition-all"
              >
                Voltar ao Dashboard
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Decision Flow Modal */}
      <AnimatePresence>
        {showDecisionFlow && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowDecisionFlow(null)}
              className="absolute inset-0 bg-brand-primary/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-paper w-full max-w-md p-6 md:p-10 rounded-[2rem] md:rounded-[3rem] shadow-2xl relative z-10 space-y-6 md:space-y-8 border border-organic-border"
            >
              <button 
                onClick={() => setShowDecisionFlow(null)}
                className="absolute top-4 right-4 md:top-6 md:right-6 p-2 text-brand-muted/50 hover:text-brand-primary transition-colors"
                id="close-decision-flow"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="text-center space-y-3 md:space-y-4">
                 <div className="w-12 h-12 md:w-16 md:h-16 bg-brand-primary text-white rounded-full flex items-center justify-center mx-auto mb-4 md:mb-6 shadow-lg">
                    <HelpCircle className="w-6 h-6 md:w-8 md:h-8" />
                 </div>
                 <h2 className="font-serif text-2xl md:text-3xl italic text-brand-primary">Pense bem, Mestre...</h2>
                 <p className="text-brand-muted leading-relaxed text-sm md:text-base">Antes de registrar este gasto de <span className="font-bold text-brand-primary">R$ {showDecisionFlow.amount.toFixed(2)}</span>, reflita:</p>
              </div>

              <div className="space-y-4">
                <DecisionQuestion icon={<HelpCircle className="w-4 h-4" />} text="Eu realmente preciso disso agora ou é apenas um desejo?" />
                <DecisionQuestion icon={<UserIcon className="w-4 h-4" />} text="Este gasto é para mim, para outra pessoa ou por uma boa causa?" />
                <DecisionQuestion icon={<TrendingDown className="w-4 h-4" />} text="Como isso impacta minha meta de economia no fim do mês?" />
              </div>

              <div className="pt-6 grid grid-cols-2 gap-4">
                <button 
                  onClick={() => setShowDecisionFlow(null)}
                  className="py-4 rounded-full font-bold uppercase tracking-widest text-xs text-brand-muted hover:text-brand-accent transition-colors"
                  id="cancel-expense"
                >
                  Desistir
                </button>
                <button 
                  onClick={confirmExpense}
                  className="py-4 bg-brand-primary text-white rounded-full font-serif italic text-lg shadow-lg hover:scale-[1.05] transition-all"
                  id="confirm-expense"
                >
                  Registrar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* History Detail Modal */}
      <AnimatePresence>
        {selectedHistoryMonth && (
          <div className="fixed inset-0 z-50 flex items-center justify-center px-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedHistoryMonth(null)}
              className="absolute inset-0 bg-brand-primary/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, y: 50 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 50 }}
              className="bg-paper w-[95%] md:w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 md:p-10 rounded-[2rem] md:rounded-[3rem] shadow-2xl relative z-10 border border-organic-border space-y-8 md:space-y-10"
            >
              <button 
                onClick={() => setSelectedHistoryMonth(null)}
                className="absolute top-4 right-4 md:top-8 md:right-8 p-2 md:p-3 bg-warm-bg rounded-full text-brand-muted hover:text-brand-primary transition-all shadow-sm"
              >
                <X className="w-5 h-5 md:w-6 md:h-6" />
              </button>

              <div className="text-center space-y-2">
                <h2 className="font-serif text-3xl md:text-4xl italic text-brand-primary">
                  {["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"][selectedHistoryMonth.month]} {selectedHistoryMonth.year}
                </h2>
                <p className="text-[10px] uppercase tracking-widest font-bold text-brand-muted">Retrospectiva Detalhada</p>
                
                <button 
                  onClick={() => exportToPDF(selectedHistoryMonth)}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-white text-brand-primary border border-brand-primary rounded-full text-[10px] font-bold uppercase tracking-widest hover:bg-brand-primary hover:text-white transition-all shadow-sm group"
                >
                  <Download className="w-3 h-3 group-hover:translate-y-0.5 transition-transform" /> 
                  Exportar PDF
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-6">
                <div className="bg-white p-4 md:p-6 rounded-[1.5rem] md:rounded-[2rem] border border-organic-border">
                  <p className="text-[10px] uppercase font-bold tracking-widest text-brand-muted mb-1">Renda Total</p>
                  <p className="text-xl md:text-2xl font-serif text-brand-primary">R$ {selectedHistoryMonth.revenues.reduce((acc, r) => acc + r.amount, 0).toFixed(2)}</p>
                </div>
                <div className="bg-white p-4 md:p-6 rounded-[1.5rem] md:rounded-[2rem] border border-organic-border">
                  <p className="text-[10px] uppercase font-bold tracking-widest text-brand-muted mb-1">Total Gastos</p>
                  <p className="text-xl md:text-2xl font-serif text-brand-accent">R$ {(selectedHistoryMonth.fixedExpenses.reduce((acc, f) => acc + f.amount, 0) + selectedHistoryMonth.dailyExpenses.reduce((acc, e) => acc + e.amount, 0)).toFixed(2)}</p>
                </div>
              </div>

              <div className="space-y-6">
                <h3 className="text-sm uppercase tracking-widest font-bold text-brand-muted border-b border-organic-border pb-2">Feedback do Mentor na Época</h3>
                <div className="bg-warm-bg p-8 rounded-[2rem] border-l-4 border-brand-primary">
                  <p className="text-text-body font-serif italic text-xl leading-relaxed">
                    "{selectedHistoryMonth.reflection?.mentorFeedback || "Nenhuma reflexão registrada para este mês."}"
                  </p>
                </div>
              </div>

              <div className="space-y-6">
                <h3 className="text-sm uppercase tracking-widest font-bold text-brand-muted border-b border-organic-border pb-2">Sucessos & Aprendizados</h3>
                <p className="text-text-body leading-relaxed whitespace-pre-wrap">
                  {selectedHistoryMonth.reflection?.successes || "Sem detalhes adicionais."}
                </p>
              </div>

              <div className="pt-6">
                <button 
                  onClick={() => setSelectedHistoryMonth(null)}
                  className="w-full bg-brand-primary text-white py-5 rounded-full font-serif italic text-lg shadow-xl"
                >
                  Fechar Registro
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

// --- Helper Components ---

function AddPromiseItem({ onAdd }: { onAdd: (p: string) => void }) {
  const [val, setVal] = useState('');

  const submit = () => {
    if (val) {
      onAdd(val);
      setVal('');
    }
  };

  return (
    <div className="flex gap-2">
      <input 
        type="text" 
        placeholder="Ex: Levar marmita 3x por semana..."
        className="flex-1 bg-white p-4 rounded-[1.5rem] border border-organic-border focus:outline-none focus:border-brand-primary font-serif italic text-sm transition-colors"
        value={val}
        onChange={e => setVal(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && submit()}
      />
      <button 
        onClick={submit}
        className="p-4 bg-brand-primary text-white rounded-2xl hover:bg-[#4a4a35] transition-colors shadow-sm"
      >
        <Plus className="w-5 h-5" />
      </button>
    </div>
  );
}

function AddSetupItem({ placeholder, onAdd }: { placeholder: string, onAdd: (desc: string, val: number) => void }) {
  const [desc, setDesc] = useState('');
  const [val, setVal] = useState('');

  const submit = () => {
    if (desc && val) {
      onAdd(desc, Number(val));
      setDesc('');
      setVal('');
    }
  };

  return (
    <div className="flex flex-col sm:flex-row gap-2">
      <input 
        type="text" 
        placeholder={placeholder}
        className="flex-1 bg-white p-4 rounded-[1.5rem] border border-organic-border focus:outline-none focus:border-brand-primary font-medium text-sm transition-colors"
        value={desc}
        onChange={e => setDesc(e.target.value)}
      />
      <div className="flex gap-2">
        <input 
          type="number" 
          placeholder="R$ 0,00"
          className="flex-1 sm:w-28 bg-white p-4 rounded-[1.5rem] border border-organic-border focus:outline-none focus:border-brand-primary font-mono text-sm transition-colors"
          value={val}
          onChange={e => setVal(e.target.value)}
        />
        <button 
          onClick={submit}
          className="p-4 bg-brand-primary text-white rounded-[1.5rem] hover:bg-[#4a4a35] transition-colors shadow-sm"
          id={`add-setup-${placeholder.replace(/\s+/g, '-').toLowerCase()}`}
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

function ExpenseLogger({ onLog }: { onLog: (e: Expense) => void }) {
  const [desc, setDesc] = useState('');
  const [val, setVal] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [cat, setCat] = useState<ExpenseCategory>(ExpenseCategory.SURVIVAL);

  return (
    <div className="bg-white p-6 md:p-8 rounded-[2rem] md:rounded-[3rem] shadow-lg border border-organic-border space-y-4 md:space-y-6">
      <div className="grid grid-cols-2 xs:grid-cols-4 gap-2 md:gap-4">
        {Object.values(ExpenseCategory).map(c => (
           <button 
            key={c}
            onClick={() => setCat(c)}
            className={`py-2 md:py-3 px-2 md:px-4 rounded-xl md:rounded-2xl text-[9px] md:text-[10px] uppercase font-bold tracking-widest transition-all border flex flex-col items-center gap-1 ${cat === c ? 'bg-brand-primary text-white border-brand-primary shadow-md' : 'bg-warm-bg text-brand-muted border-organic-border hover:border-brand-primary/30'}`}
           >
              <CategoryIcon category={c} />
              <span className="truncate w-full text-center">{c}</span>
           </button>
        ))}
      </div>
      
      <div className="flex flex-col gap-2">
        <input 
          type="text" 
          placeholder="Descrição do gasto..."
          className="w-full bg-warm-bg p-4 rounded-2xl focus:outline-none focus:bg-white border-2 border-transparent focus:border-organic-border transition-all font-medium text-sm"
          value={desc}
          onChange={e => setDesc(e.target.value)}
        />
        <div className="flex flex-col sm:flex-row gap-2">
          <input 
            type="number" 
            placeholder="R$ 0,00"
            className="flex-1 bg-warm-bg p-4 rounded-2xl focus:outline-none focus:bg-white border-2 border-transparent focus:border-organic-border transition-all font-mono text-sm"
            value={val}
            onChange={e => setVal(e.target.value)}
          />
          <input 
            type="date" 
            className="flex-1 bg-warm-bg p-4 rounded-2xl focus:outline-none focus:bg-white border-2 border-transparent focus:border-organic-border transition-all font-medium text-sm text-brand-muted"
            value={date}
            onChange={e => setDate(e.target.value)}
          />
        </div>
      </div>

      <button 
        onClick={() => {
          if (desc && val) {
            onLog({ id: Date.now().toString(), description: desc, amount: Number(val), category: cat, date: new Date(date).toISOString() });
            setDesc('');
            setVal('');
          }
        }}
        className="w-full bg-brand-primary text-white py-4 md:py-5 rounded-full font-serif italic text-lg flex items-center justify-center gap-2 hover:bg-[#4a4a35] transition-colors shadow-lg"
        id="log-expense-button"
      >
        <Plus className="w-5 h-5" /> Adicionar Gasto
      </button>
    </div>
  );
}

function DecisionQuestion({ icon, text }: { icon: React.ReactNode, text: string }) {
  return (
    <div className="flex items-start gap-4 p-4 bg-warm-bg rounded-[1.5rem] border border-organic-border group hover:border-brand-primary transition-colors">
      <div className="p-2 bg-white rounded-xl text-brand-primary group-hover:bg-brand-primary group-hover:text-white transition-all shadow-sm">
        {icon}
      </div>
      <p className="text-sm text-text-body font-medium leading-tight pt-1">{text}</p>
    </div>
  );
}

function HistoryComparison({ data }: { data: MonthData[] }) {
  const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  
  const chartData = data
    .slice()
    .sort((a,b) => a.year !== b.year ? a.year - b.year : a.month - b.month)
    .map(m => {
      const rev = m.revenues.reduce((acc, r) => acc + r.amount, 0);
      const fix = m.fixedExpenses.reduce((acc, f) => acc + f.amount, 0);
      const var_ = m.dailyExpenses.reduce((acc, e) => acc + e.amount, 0);
      return {
        name: `${monthNames[m.month]}`,
        economia: rev - fix - var_,
        meta: m.savingsGoal
      };
    });

  if (chartData.length < 2) return null;

  return (
    <div className="bg-white p-8 rounded-[3rem] shadow-lg border border-organic-border space-y-6">
      <h3 className="font-serif text-xl italic text-brand-primary">Tendência de Economia</h3>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e5e0" />
            <XAxis 
              dataKey="name" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#8c8c8b', fontSize: 10, fontWeight: 'bold' }} 
            />
            <YAxis 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#8c8c8b', fontSize: 10 }} 
              tickFormatter={(value) => `R$ ${value}`}
            />
            <Tooltip 
              cursor={{ fill: '#f5f5f0' }}
              contentStyle={{ borderRadius: '1rem', border: '1px solid #e5e5e0', fontFamily: 'Inter' }}
            />
            <Bar dataKey="economia" radius={[4, 4, 0, 0]}>
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.economia >= entry.meta ? '#5A5A40' : '#a65d5d'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="text-[10px] text-brand-muted uppercase font-bold tracking-widest text-center">
        Verde: Meta atingida | Vermelho: Abaixo da meta
      </p>
    </div>
  );
}

function SpendingComparison({ data }: { data: MonthData[] }) {
  const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  
  const chartData = data
    .slice()
    .sort((a,b) => a.year !== b.year ? a.year - b.year : a.month - b.month)
    .map(m => {
      const rev = m.revenues.reduce((acc, r) => acc + r.amount, 0);
      const fix = m.fixedExpenses.reduce((acc, f) => acc + f.amount, 0);
      const var_ = m.dailyExpenses.reduce((acc, e) => acc + e.amount, 0);
      return {
        name: `${monthNames[m.month]}`,
        renda: rev,
        fixos: fix,
        variaveis: var_
      };
    });

  if (chartData.length < 2) return null;

  return (
    <div className="bg-white p-8 rounded-[3rem] shadow-lg border border-organic-border space-y-6">
      <h3 className="font-serif text-xl italic text-brand-primary">Comparativo de Gastos</h3>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e5e0" />
            <XAxis 
              dataKey="name" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#8c8c8b', fontSize: 10, fontWeight: 'bold' }} 
            />
            <YAxis 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#8c8c8b', fontSize: 10 }} 
              tickFormatter={(value) => `R$ ${value}`}
            />
            <Tooltip 
              cursor={{ fill: '#f5f5f0' }}
              contentStyle={{ borderRadius: '1rem', border: '1px solid #e5e5e0', fontFamily: 'Inter' }}
            />
            <Bar dataKey="renda" fill="#5A5A40" radius={[4, 4, 0, 0]} name="Renda" />
            <Bar dataKey="fixos" fill="#a65d5d" radius={[4, 4, 0, 0]} name="Fixos" />
            <Bar dataKey="variaveis" fill="#8c8c8b" radius={[4, 4, 0, 0]} name="Variáveis" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex justify-center gap-4 text-[10px] uppercase font-bold tracking-widest text-brand-muted">
        <div className="flex items-center gap-1"><div className="w-2 h-2 bg-brand-primary rounded-full" /> Renda</div>
        <div className="flex items-center gap-1"><div className="w-2 h-2 bg-brand-accent rounded-full" /> Fixos</div>
        <div className="flex items-center gap-1"><div className="w-2 h-2 bg-brand-muted rounded-full" /> Variáveis</div>
      </div>
    </div>
  );
}


