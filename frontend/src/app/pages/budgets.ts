import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import { isoDay, money, paceStatus, pct, shortDate } from '../core/format';

interface BudgetForm {
  _id?: string;
  financialYear: string;
  period: 'annual' | 'quarterly';
  quarter: number | null;
  department: string;
  scheme: string;
  amountCrore: number | null;
  allocationDate: string;
  startDate: string;
  endDate: string;
  status: 'active' | 'closed';
  source: string;
}

const blank = (): BudgetForm => ({
  financialYear: '2026-27',
  period: 'annual',
  quarter: null,
  department: '',
  scheme: '',
  amountCrore: null,
  allocationDate: isoDay(),
  startDate: '2026-04-01',
  endDate: '2027-03-31',
  status: 'active',
  source: '',
});

@Component({
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <div>
        <h1>Budgets</h1>
        <p>{{ canRecord() ? 'Your department’s allocations and how much of each has been spent. Use “Record expense” on a budget to log a payment.' : 'Annual and quarterly allocations, with how much of each has been spent.' }}</p>
      </div>
      <div class="tools">
        <label>Financial year
          <select [value]="year()" (change)="year.set($any($event.target).value)">
            <option value="">All years</option>
            @for (y of years(); track y) { <option [value]="y">{{ y }}</option> }
          </select>
        </label>
        @if (canEdit()) { <button (click)="openNew()">Add budget</button> }
      </div>
    </div>

    @if (message()) { <div class="notice ok" role="status">{{ message() }}</div> }
    @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }

    @if (form(); as f) {
      <section class="panel" style="margin-bottom: 20px">
        <header><h2>{{ f._id ? 'Edit budget' : 'New budget allocation' }}</h2></header>
        <form class="body" (ngSubmit)="save()">
          <div class="form-grid">
            <label>Department
              <select name="department" [(ngModel)]="f.department" required>
                <option value="">Choose a department</option>
                @for (d of departments(); track d._id) { <option [value]="d._id">{{ d.name }}</option> }
              </select>
            </label>
            <label class="wide">Scheme or project <input name="scheme" [(ngModel)]="f.scheme" required maxlength="200" /></label>
            <label>Financial year <input name="fy" [(ngModel)]="f.financialYear" pattern="\\d{4}-\\d{2}" placeholder="2026-27" required (change)="fillDates()" /></label>
            <label>Period
              <select name="period" [(ngModel)]="f.period" (change)="fillDates()">
                <option value="annual">Annual</option>
                <option value="quarterly">Quarterly</option>
              </select>
            </label>
            @if (f.period === 'quarterly') {
              <label>Quarter
                <select name="quarter" [(ngModel)]="f.quarter" (change)="fillDates()" required>
                  <option [ngValue]="null">Choose</option>
                  @for (q of [1, 2, 3, 4]; track q) { <option [ngValue]="q">Q{{ q }}</option> }
                </select>
              </label>
            }
            <label>Allocated amount (₹ crore) <input name="amount" type="number" step="0.01" min="0" [(ngModel)]="f.amountCrore" required /></label>
            <label>Allocation date <input name="allocationDate" type="date" [(ngModel)]="f.allocationDate" required /></label>
            <label>Period starts <input name="startDate" type="date" [(ngModel)]="f.startDate" required /></label>
            <label>Period ends <input name="endDate" type="date" [(ngModel)]="f.endDate" required /></label>
            @if (f._id) {
              <label>Status
                <select name="status" [(ngModel)]="f.status"><option value="active">Active</option><option value="closed">Closed</option></select>
              </label>
            }
            <label class="wide">Data source <span class="hint">Where the allocation figure comes from</span><input name="source" [(ngModel)]="f.source" /></label>
          </div>
          <div class="form-actions">
            <button type="submit" [disabled]="busy()">{{ f._id ? 'Save changes' : 'Create budget' }}</button>
            <button type="button" class="ghost" (click)="form.set(null)">Cancel</button>
          </div>
        </form>
      </section>
    }

    <section class="panel">
      @if (visible().length) {
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Department</th><th>Scheme</th><th>Period</th><th class="num">Allocated</th><th class="num">Spent</th><th class="num">Used</th><th>Status</th>@if (canEdit() || canRecord()) { <th></th> }</tr>
            </thead>
            <tbody>
              @for (b of visible(); track b._id) {
                <tr>
                  <td>{{ b.department?.name }}</td>
                  <td>{{ b.scheme }}<br /><span class="muted">{{ shortDate(b.startDate) }} to {{ shortDate(b.endDate) }}</span></td>
                  <td>{{ b.financialYear }} {{ b.period === 'quarterly' ? 'Q' + b.quarter : 'annual' }}</td>
                  <td class="num">{{ money(b.allocatedAmount) }}</td>
                  <td class="num">{{ money(b.spent) }}</td>
                  <td class="num"><span class="pill" [class]="'pill ' + status(b)">{{ pct(b.utilizationPct) }}</span></td>
                  <td><span class="pill" [class]="'pill ' + (b.status === 'active' ? 'ok' : '')">{{ b.status === 'active' ? 'Active' : 'Closed' }}</span></td>
                  @if (canRecord()) {
                    <td class="num">
                      @if (b.status === 'active') { <a class="btn small" routerLink="/expenditure" [queryParams]="{ budget: b._id }">Record expense</a> }
                    </td>
                  }
                  @if (canEdit()) {
                    <td class="num">
                      <button class="small ghost" (click)="edit(b)">Edit</button>
                      @if (auth.has('admin')) { <button class="small danger" (click)="remove(b)">Delete</button> }
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <div class="empty"><strong>No budgets to show</strong>@if (canEdit()) { Add the first allocation with “Add budget”. } @else { No budget allocation has been added yet. An Admin creates allocations. }</div>
      }
    </section>
  `,
})
export class BudgetsPage {
  private api = inject(Api);
  auth = inject(Auth);
  money = money;
  pct = pct;
  shortDate = shortDate;
  budgets = signal<any[]>([]);
  departments = signal<any[]>([]);
  year = signal('');
  form = signal<BudgetForm | null>(null);
  busy = signal(false);
  message = signal('');
  error = signal('');

  canEdit = () => this.auth.has('admin');
  canRecord = () => this.auth.has('department_head');
  years = computed(() => [...new Set(this.budgets().map((b) => b.financialYear))].sort().reverse());
  visible = computed(() => this.budgets().filter((b) => !this.year() || b.financialYear === this.year()));
  status = (b: any) => paceStatus(b.utilizationPct, b.timeElapsedPct);

  constructor() {
    this.load();
    if (this.canEdit()) this.api.departments().subscribe((d) => this.departments.set(d));
  }

  load() {
    this.api.budgets().subscribe({ next: (b) => this.budgets.set(b), error: (e) => this.error.set(errorMessage(e)) });
  }

  openNew() {
    this.message.set('');
    this.form.set(blank());
  }

  edit(b: any) {
    this.message.set('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    this.form.set({
      _id: b._id,
      financialYear: b.financialYear,
      period: b.period,
      quarter: b.quarter ?? null,
      department: b.department._id,
      scheme: b.scheme,
      amountCrore: +(b.allocatedAmount / 1e7).toFixed(4),
      allocationDate: isoDay(new Date(b.allocationDate)),
      startDate: isoDay(new Date(b.startDate)),
      endDate: isoDay(new Date(b.endDate)),
      status: b.status,
      source: b.source || '',
    });
  }

  /** Suggest period dates from the financial year (April to March) and quarter. */
  fillDates() {
    const f = this.form();
    if (!f || !/^\d{4}-\d{2}$/.test(f.financialYear)) return;
    const y = +f.financialYear.slice(0, 4);
    if (f.period === 'annual') {
      f.startDate = `${y}-04-01`;
      f.endDate = `${y + 1}-03-31`;
    } else if (f.quarter) {
      const q = [
        [`${y}-04-01`, `${y}-06-30`],
        [`${y}-07-01`, `${y}-09-30`],
        [`${y}-10-01`, `${y}-12-31`],
        [`${y + 1}-01-01`, `${y + 1}-03-31`],
      ][f.quarter - 1];
      f.startDate = q[0];
      f.endDate = q[1];
    }
  }

  save() {
    const f = this.form();
    if (!f) return;
    this.busy.set(true);
    this.error.set('');
    const body: any = {
      _id: f._id,
      financialYear: f.financialYear,
      period: f.period,
      quarter: f.period === 'quarterly' ? f.quarter : undefined,
      department: f.department,
      scheme: f.scheme,
      allocatedAmount: Math.round((f.amountCrore || 0) * 1e7 * 100) / 100,
      allocationDate: f.allocationDate,
      startDate: f.startDate,
      endDate: `${f.endDate}T23:59:59Z`,
      status: f.status,
      source: f.source,
    };
    this.api.saveBudget(body).subscribe({
      next: () => {
        this.message.set(f._id ? 'Budget updated.' : 'Budget created.');
        this.form.set(null);
        this.busy.set(false);
        this.load();
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.busy.set(false);
      },
    });
  }

  remove(b: any) {
    const extra = b.transactions ? ` This also permanently deletes its ${b.transactions} recorded payment(s) and its alerts.` : '';
    if (!confirm(`Delete the budget "${b.scheme}" for ${b.department?.name}?${extra} The deletion is recorded in the audit log.`)) return;
    this.api.deleteBudget(b._id).subscribe({
      next: () => {
        this.message.set('Budget deleted.');
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
