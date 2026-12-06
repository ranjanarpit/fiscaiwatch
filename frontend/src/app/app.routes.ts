import { Routes } from '@angular/router';
import { guard } from './core/auth';

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.LoginPage), title: 'Sign in' },
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  { path: 'overview', canActivate: [guard], loadComponent: () => import('./pages/dashboard').then((m) => m.DashboardPage), title: 'Overview' },
  { path: 'budgets', canActivate: [guard], loadComponent: () => import('./pages/budgets').then((m) => m.BudgetsPage), title: 'Budgets' },
  { path: 'expenditure', canActivate: [guard], loadComponent: () => import('./pages/expenditures').then((m) => m.ExpendituresPage), title: 'Expenditure' },
  { path: 'alerts', canActivate: [guard], loadComponent: () => import('./pages/alerts').then((m) => m.AlertsPage), title: 'Alerts' },
  { path: 'reports', canActivate: [guard], loadComponent: () => import('./pages/reports').then((m) => m.ReportsPage), title: 'Reports' },
  { path: 'rules', canActivate: [guard], data: { roles: ['admin', 'finance_officer'] }, loadComponent: () => import('./pages/rules').then((m) => m.RulesPage), title: 'Detection rules' },
  { path: 'people', canActivate: [guard], data: { roles: ['admin'] }, loadComponent: () => import('./pages/people').then((m) => m.PeoplePage), title: 'People and departments' },
  { path: 'audit', canActivate: [guard], data: { roles: ['admin'] }, loadComponent: () => import('./pages/audit').then((m) => m.AuditPage), title: 'Audit log' },
  { path: 'owner', canActivate: [guard], data: { roles: ['owner'] }, loadComponent: () => import('./pages/owner').then((m) => m.OwnerPage), title: 'Credentials' },
  { path: '**', redirectTo: 'overview' },
];
