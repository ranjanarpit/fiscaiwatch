import { Component, inject, signal } from '@angular/core';
import { Api, errorMessage } from '../core/api';
import { money, pct } from '../core/format';

@Component({
  template: `
    <div class="page-head">
      <div>
        <h1>Reports</h1>
        <p>Department summaries and full records you can download as PDF or CSV. You only see data you have access to.</p>
      </div>
      <div class="tools">
        <label>Financial year
          <select [value]="year()" (change)="setYear($any($event.target).value)">
            <option value="">All years</option>
            @for (y of years(); track y) { <option [value]="y">{{ y }}</option> }
          </select>
        </label>
      </div>
    </div>

    @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }

    <div class="stack">
      <section class="panel">
        <header>
          <h2>Department-wise summary</h2>
          <div class="tools">
            <button class="small ghost" (click)="get('/api/reports/department-summary', 'department-summary.csv', { format: 'csv' })">Download CSV</button>
            <button class="small" (click)="get('/api/reports/department-summary', 'department-summary.pdf', { format: 'pdf' })">Download PDF</button>
          </div>
        </header>
        @if (rows().length) {
          <div class="table-wrap">
            <table>
              <thead><tr><th>Department</th><th class="num">Fund Allocation</th><th class="num">Amount Spent</th><th class="num">Amount Remaining</th><th class="num">% Utilized</th><th class="num">% Time Elapsed</th><th class="num">Open alerts</th></tr></thead>
              <tbody>
                @for (r of rows(); track r.departmentId) {
                  <tr>
                    <td>{{ r.department }}</td>
                    <td class="num">{{ money(r.allocated) }}</td>
                    <td class="num">{{ money(r.spent) }}</td>
                    <td class="num">{{ money(r.remaining) }}</td>
                    <td class="num">{{ pct(r.utilizationPct) }}</td>
                    <td class="num">{{ pct(r.timeElapsedPct) }}</td>
                    <td class="num">{{ r.openAlerts }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="empty"><strong>Nothing to report yet</strong>Budgets and expenditure will appear here.</div>
        }
      </section>

      <section class="panel">
        <header><h2>Full records</h2></header>
        <div class="body stack" style="gap: 14px">
          <div class="tools"><span style="min-width: 190px">Expenditure transactions</span>
            <button class="small ghost" (click)="get('/api/reports/expenditures', 'expenditures.csv', { format: 'csv' })">CSV</button>
            <button class="small ghost" (click)="get('/api/reports/expenditures', 'expenditures.pdf', { format: 'pdf' })">PDF</button>
          </div>
          <div class="tools"><span style="min-width: 190px">Alert register</span>
            <button class="small ghost" (click)="get('/api/reports/alerts', 'alerts.csv', { format: 'csv' })">CSV</button>
            <button class="small ghost" (click)="get('/api/reports/alerts', 'alerts.pdf', { format: 'pdf' })">PDF</button>
          </div>
          <div class="tools"><span style="min-width: 190px">Budget allocations</span>
            <button class="small ghost" (click)="get('/api/reports/budgets', 'budgets.csv', {})">CSV</button>
          </div>
          <p class="hint">Amounts in CSV files are in rupees. The summary uses ₹ crore.</p>
        </div>
      </section>
    </div>
  `,
})
export class ReportsPage {
  private api = inject(Api);
  money = money;
  pct = pct;
  rows = signal<any[]>([]);
  years = signal<string[]>([]);
  year = signal('');
  error = signal('');

  constructor() {
    this.api.dashboard().subscribe({ next: (d) => this.years.set(d.financialYears), error: () => {} });
    this.load();
  }

  load() {
    this.api.departmentSummary(this.year() || undefined).subscribe({
      next: (r) => this.rows.set(r),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  setYear(v: string) {
    this.year.set(v);
    this.load();
  }

  get(path: string, filename: string, extra: Record<string, unknown>) {
    this.api.download(path, filename, { ...extra, financialYear: this.year() || undefined });
  }
}
