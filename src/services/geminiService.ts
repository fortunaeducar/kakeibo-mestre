import { GoogleGenAI } from "@google/genai";
import { MonthData } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function getMentorFeedback(monthData: MonthData): Promise<string> {
  const totalRevenue = monthData.revenues.reduce((acc, r) => acc + r.amount, 0);
  const totalFixed = monthData.fixedExpenses.reduce((acc, f) => acc + f.amount, 0);
  const totalDaily = monthData.dailyExpenses.reduce((acc, e) => acc + e.amount, 0);
  const totalSavings = totalRevenue - totalFixed - totalDaily;
  const goalReached = totalSavings >= monthData.savingsGoal;

  const prompt = `
    Você é um mentor financeiro empático e estratégico focado no método Kakeibo. 
    Linguagem: "educação para a vida".
    Público: Pessoas que buscam sair de dívidas e ter controle consciente.
    
    Dados do Mês:
    - Renda Total: R$ ${totalRevenue.toFixed(2)}
    - Gastos Fixos: R$ ${totalFixed.toFixed(2)}
    - Gastos Variáveis (Diários): R$ ${totalDaily.toFixed(2)}
    - Meta de Economia: R$ ${monthData.savingsGoal.toFixed(2)}
    - Economia Realizada: R$ ${totalSavings.toFixed(2)}
    - Promessas do Mês: ${monthData.promises.join(", ")}
    - Sucessos relatados: ${monthData.reflection?.successes || "Não informado"}
    - Fracassos relatados: ${monthData.reflection?.failures || "Não informado"}

    Instruções:
    1. Analise o desempenho usando a metáfora do "Kakeibo" (Porquinho da Economia vs Lobo dos Gastos).
    2. Dê um feedback encorajador mas realista, como um "Plano Estratégico para Finanças".
    3. Sugira uma ação prática específica (ex: levar marmita, cursos gratuitos, etc).
    4. Mantenha o tom de autoridade empática.
    
    Responda em português de forma concisa.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text || "Continue sua jornada consciente, mestre!";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "O Kakeibo é um caminho de paciência. Continue registrando para transformar sua vida financeira.";
  }
}

export async function getProactiveTips(monthData: MonthData): Promise<string> {
  const totalRevenue = monthData.revenues.reduce((acc, r) => acc + r.amount, 0);
  const totalFixed = monthData.fixedExpenses.reduce((acc, f) => acc + f.amount, 0);
  const totalDaily = monthData.dailyExpenses.reduce((acc, e) => acc + e.amount, 0);
  const balance = totalRevenue - totalFixed - totalDaily;
  const overPlanned = totalDaily > (totalRevenue - totalFixed - monthData.savingsGoal);

  const prompt = `
    Você é um assistente financeiro inteligente brasileiro.
    Com base nos dados atuais do mês, forneça uma dica curta, proativa e encorajadora (máximo 2 sentenças).

    Contexto:
    - Renda Restante (após fixos): R$ ${(totalRevenue - totalFixed).toFixed(2)}
    - Gastos Variáveis até agora: R$ ${totalDaily.toFixed(2)}
    - Meta de Economia: R$ ${monthData.savingsGoal.toFixed(2)}
    - Status: ${overPlanned ? "Meta em risco (gastando demais)" : "Dentro do planejado"}
    - Categorias de gastos: ${JSON.stringify(monthData.dailyExpenses.map(e => e.category))}

    Instruções:
    - Seja específico para a realidade do usuário (mencione planejamento, livros, cansaço do dia a dia, etc).
    - Se a meta estiver em risco, sugira um pequeno corte.
    - Se estiver tudo bem, sugira um investimento em cultura ou descanso.
    
    Responda apenas com a dica, em português.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text || "Pequenos hábitos hoje garantem a tranquilidade de amanhã, mestre!";
  } catch (error) {
    return "Mantenha o foco em suas promessas mensais. Cada centavo conta!";
  }
}
