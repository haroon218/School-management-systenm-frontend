import { Routes } from '@angular/router';
import { permissionGuard } from '../../core/auth/guards';
import { MARKS, QUESTIONS, RESULTS, SETUP_VIEW, VIEW } from './data-access/exams.perms';

const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Exams',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/exams.page').then((m) => m.ExamsPage),
  },
  {
    path: 'mark-sheets',
    title: 'Mark sheets',
    canMatch: [permissionGuard],
    data: { permissions: MARKS },
    loadComponent: () => import('./pages/sheets.page').then((m) => m.SheetsPage),
  },
  {
    path: 'setup',
    title: 'Grading setup',
    canMatch: [permissionGuard],
    data: { permissions: SETUP_VIEW },
    loadComponent: () => import('./pages/setup.page').then((m) => m.ExamsSetupPage),
  },
  {
    path: 'questions',
    title: 'Question bank',
    canMatch: [permissionGuard],
    data: { permissions: QUESTIONS },
    loadComponent: () => import('./pages/questions.page').then((m) => m.QuestionsPage),
  },
  {
    path: 'question-papers',
    pathMatch: 'full',
    title: 'Question papers',
    canMatch: [permissionGuard],
    data: { permissions: QUESTIONS },
    loadComponent: () => import('./pages/papers.page').then((m) => m.PapersPage),
  },
  {
    path: 'question-papers/new',
    title: 'New question paper',
    canMatch: [permissionGuard],
    data: { permissions: QUESTIONS },
    loadComponent: () => import('./pages/paper.page').then((m) => m.PaperPage),
  },
  {
    path: 'question-papers/:id/print',
    title: 'Print question paper',
    canMatch: [permissionGuard],
    data: { permissions: QUESTIONS },
    loadComponent: () => import('./pages/paper-print.page').then((m) => m.PaperPrintPage),
  },
  {
    path: 'question-papers/:id',
    title: 'Question paper',
    canMatch: [permissionGuard],
    data: { permissions: QUESTIONS },
    loadComponent: () => import('./pages/paper.page').then((m) => m.PaperPage),
  },
  {
    path: 'report-card-design',
    title: 'Report card design',
    canMatch: [permissionGuard],
    data: { permissions: SETUP_VIEW },
    loadComponent: () => import('./pages/card-design.page').then((m) => m.CardDesignPage),
  },
  {
    path: 'combined',
    title: 'Combined results',
    canMatch: [permissionGuard],
    data: { permissions: RESULTS },
    loadComponent: () => import('./pages/aggregations.page').then((m) => m.AggregationsPage),
  },
  {
    path: 'combined/:id',
    title: 'Combined result',
    canMatch: [permissionGuard],
    data: { permissions: RESULTS, source: 'aggregation' },
    loadComponent: () => import('./pages/results.page').then((m) => m.ResultsPage),
  },
  {
    path: 'co-scholastic',
    title: 'Co-scholastic grades',
    canMatch: [permissionGuard],
    data: { permissions: RESULTS },
    loadComponent: () => import('./pages/co-scholastic.page').then((m) => m.CoScholasticPage),
  },
  {
    path: 'report-cards/:resultId',
    title: 'Report card',
    canMatch: [permissionGuard],
    data: { permissions: RESULTS },
    loadComponent: () => import('./pages/report-card.page').then((m) => m.ReportCardPage),
  },
  {
    path: ':id/analysis',
    title: 'Result analysis',
    canMatch: [permissionGuard],
    data: { permissions: RESULTS },
    loadComponent: () => import('./pages/analysis.page').then((m) => m.AnalysisPage),
  },
  {
    path: ':id/results',
    title: 'Results',
    canMatch: [permissionGuard],
    data: { permissions: RESULTS, source: 'exam' },
    loadComponent: () => import('./pages/results.page').then((m) => m.ResultsPage),
  },
  {
    path: 'papers/:paperId/sections/:sectionId',
    title: 'Mark sheet',
    canMatch: [permissionGuard],
    data: { permissions: MARKS },
    loadComponent: () => import('./pages/marks.page').then((m) => m.MarksPage),
  },
  {
    path: ':id',
    title: 'Exam',
    canMatch: [permissionGuard],
    data: { permissions: VIEW },
    loadComponent: () => import('./pages/exam.page').then((m) => m.ExamPage),
  },
];

export default routes;
