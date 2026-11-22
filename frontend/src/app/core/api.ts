// import { Injectable, inject } from '@angular/core';
// import { HttpClient, HttpParams } from '@angular/common/http';

// function params(obj: Record<string, unknown> = {}): HttpParams {
//   let p = new HttpParams();
//   for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v));
//   return p;
// }

// /* eslint-disable @typescript-eslint/no-explicit-any */
// @Injectable({ providedIn: 'root' })
// export class Api {
//   private http = inject(HttpClient);

//   dashboard = (financialYear?: string) => this.http.get<any>('/api/dashboard/summary', { params: params({ financialYear }) });

//   departments = () => this.http.get<any[]>('/api/departments');
//   saveDepartment = (d: any) => (d._id ? this.http.put<any>(`/api/departments/${d._id}`, d) : this.http.post<any>('/api/departments', d));
//   deleteDepartment = (id: string) => this.http.delete(`/api/departments/${id}`);

//   users = () => this.http.get<any[]>('/api/users');
//   saveUser = (u: any) => (u._id ? this.http.put<any>(`/api/users/${u._id}`, u) : this.http.post<any>('/api/users', u));

//   budgets = (q: Record<string, unknown> = {}) => this.http.get<any[]>('/api/budgets', { params: params(q) });
//   saveBudget = (b: any) => (b._id ? this.http.put<any>(`/api/budgets/${b._id}`, b) : this.http.post<any>('/api/budgets', b));
//   deleteBudget = (id: string) => this.http.delete(`/api/budgets/${id}`);

//   expenditures = (q: Record<string, unknown> = {}) => this.http.get<any>('/api/expenditures', { params: params(q) });
//   addExpenditure = (form: FormData) => this.http.post<any>('/api/expenditures', form);
//   deleteExpenditure = (id: string) => this.http.delete(`/api/expenditures/${id}`);

//   alerts = (q: Record<string, unknown> = {}) => this.http.get<any>('/api/alerts', { params: params(q) });
//   acknowledge = (id: string) => this.http.patch<any>(`/api/alerts/${id}/acknowledge`, {});
//   resolve = (id: string) => this.http.patch<any>(`/api/alerts/${id}/resolve`, {});
//   runMonitoring = () => this.http.post<any>('/api/alerts/run', {});

//   thresholds = () => this.http.get<any>('/api/settings/thresholds');
//   saveThresholds = (t: any) => this.http.put<any>('/api/settings/thresholds', t);

//   auditLogs = (q: Record<string, unknown> = {}) => this.http.get<any>('/api/audit-logs', { params: params(q) });
//   departmentSummary = (financialYear?: string) => this.http.get<any[]>('/api/reports/department-summary', { params: params({ financialYear }) });

//   /** Downloads an authenticated file (CSV / PDF / uploaded voucher). */
//   download(path: string, filename: string, q: Record<string, unknown> = {}) {
//     return this.http.get(path, { params: params(q), responseType: 'blob' }).subscribe((blob) => {
//       const url = URL.createObjectURL(blob);
//       const a = document.createElement('a');
//       a.href = url;
//       a.download = filename;
//       a.click();
//       URL.revokeObjectURL(url);
//     });
//   }

//   /** Opens an uploaded voucher in a new tab. */
//   openDocument(id: string) {
//     this.http.get(`/api/expenditures/${id}/document`, { responseType: 'blob' }).subscribe((blob) => {
//       const url = URL.createObjectURL(blob);
//       window.open(url, '_blank');
//       setTimeout(() => URL.revokeObjectURL(url), 60000);
//     });
//   }
// }

// export function errorMessage(e: any): string {
//   const m = e?.error?.message;
//   if (typeof m === 'string' && m) return m;
//   if (e?.status === 0 || [500, 502, 503, 504].includes(e?.status)) {
//     return 'The server is not responding. Make sure the backend is running ("npm run dev" in the backend folder), then try again in a few seconds.';
//   }
//   return `Something went wrong${e?.status ? ` (error ${e.status})` : ''}. Try again.`;
// }



import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';

function params(obj: Record<string, unknown> = {}): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v));
  return p;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);

  dashboard = (financialYear?: string) => this.http.get<any>('/api/dashboard/summary', { params: params({ financialYear }) });

  departments = () => this.http.get<any[]>('/api/departments');
  saveDepartment = (d: any) => (d._id ? this.http.put<any>(`/api/departments/${d._id}`, d) : this.http.post<any>('/api/departments', d));
  deleteDepartment = (id: string) => this.http.delete(`/api/departments/${id}`);

  users = () => this.http.get<any[]>('/api/users');
  saveUser = (u: any) => (u._id ? this.http.put<any>(`/api/users/${u._id}`, u) : this.http.post<any>('/api/users', u));

  budgets = (q: Record<string, unknown> = {}) => this.http.get<any[]>('/api/budgets', { params: params(q) });
  saveBudget = (b: any) => (b._id ? this.http.put<any>(`/api/budgets/${b._id}`, b) : this.http.post<any>('/api/budgets', b));
  deleteBudget = (id: string) => this.http.delete(`/api/budgets/${id}`);

  expenditures = (q: Record<string, unknown> = {}) => this.http.get<any>('/api/expenditures', { params: params(q) });
  addExpenditure = (form: FormData) => this.http.post<any>('/api/expenditures', form);
  updateExpenditure = (id: string, form: FormData) => this.http.put<any>(`/api/expenditures/${id}`, form);
  deleteExpenditure = (id: string) => this.http.delete(`/api/expenditures/${id}`);

  alerts = (q: Record<string, unknown> = {}) => this.http.get<any>('/api/alerts', { params: params(q) });
  acknowledge = (id: string) => this.http.patch<any>(`/api/alerts/${id}/acknowledge`, {});
  resolve = (id: string) => this.http.patch<any>(`/api/alerts/${id}/resolve`, {});
  runMonitoring = () => this.http.post<any>('/api/alerts/run', {});

  thresholds = () => this.http.get<any>('/api/settings/thresholds');
  saveThresholds = (t: any) => this.http.put<any>('/api/settings/thresholds', t);

  auditLogs = (q: Record<string, unknown> = {}) => this.http.get<any>('/api/audit-logs', { params: params(q) });
  departmentSummary = (financialYear?: string) => this.http.get<any[]>('/api/reports/department-summary', { params: params({ financialYear }) });

  /** Downloads an authenticated file (CSV / PDF / uploaded voucher). */
  download(path: string, filename: string, q: Record<string, unknown> = {}) {
    return this.http.get(path, { params: params(q), responseType: 'blob' }).subscribe((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  /** Opens an uploaded voucher in a new tab. */
  openDocument(id: string) {
    this.http.get(`/api/expenditures/${id}/document`, { responseType: 'blob' }).subscribe((blob) => {
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
  }
}

export function errorMessage(e: any): string {
  const m = e?.error?.message;
  if (typeof m === 'string' && m) return m;
  if (e?.status === 0 || [500, 502, 503, 504].includes(e?.status)) {
    return 'The server is not responding. Make sure the backend is running ("npm run dev" in the backend folder), then try again in a few seconds.';
  }
  return `Something went wrong${e?.status ? ` (error ${e.status})` : ''}. Try again.`;
}