/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum ExpenseCategory {
  SURVIVAL = 'Sobrevivência',
  LEISURE = 'Lazer e Costumes',
  CULTURE = 'Cultura',
  EXTRAS = 'Extras'
}

export interface Expense {
  id: string;
  description: string;
  amount: number;
  category: ExpenseCategory;
  date: string;
}

export interface FixedExpense {
  id: string;
  description: string;
  amount: number;
}

export interface Revenue {
  id: string;
  description: string;
  amount: number;
}

export interface MonthData {
  id: string;
  month: number;
  year: number;
  revenues: Revenue[];
  fixedExpenses: FixedExpense[];
  savingsGoal: number;
  promises: string[];
  dailyExpenses: Expense[];
  reflection?: {
    successes: string;
    failures: string;
    nextMonthImprovement: string;
    mentorFeedback?: string;
  };
}

export interface UserProfile {
  name: string;
  occupation: string;
}
