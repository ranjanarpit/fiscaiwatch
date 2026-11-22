import { Component, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import { isoDay, money, rupees, shortDate } from '../core/format';

const UNITS: Record<string, number> = { rupees: 1, lakh: 1e5, crore: 1e7 };

@Component({
  imports: [FormsModule],
  template: `
    <div class="page-head">
      <div>
        <h1>Expenditure</h1>
        <p>{{ canRecord() ? 'Record each payment against one of your department’s budgets. New entries are checked by the monitoring rules straight away.' : 'Every payment recorded by the Department Heads. You can search and filter them here; only a Department Head can record a new payment.' }}</p>
      </div>
      <div class="tools">@if (canRecord()) { <button (click)="toggleForm()">{{ showForm() ? 'Close form' : 'Record expenditure' }}</button> }</div>
    </div>

    @if (message()) { <div class="notice ok" role="status">{{ message() }}</div> }
    @if (warning()) { <div class="notice warn" role="status">{{ warning() }}</div> }
    @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }

    @if (showForm()) {
      <section class="panel" style="margin-bottom: 20px">
        <header><h2>{{ editing() ? 'Edit expenditure' : 'Record expenditure' }}</h2></header>
        <form class="body" (ngSubmit)="submit()">
          <div class="form-grid">
            <label class="wide">Budget
              <select name="budget" [(ngModel)]="f.budget" required [disabled]="!!editing()">
                <option value="">Choose a budget</option>
                @for (b of budgets(); track b._id) { <option [value]="b._id">{{ b.department?.name }}: {{ b.scheme }} ({{ b.financialYear }}{{ b.period === 'quarterly' ? ' Q' + b.quarter : '' }})</option> }
              </select>
            </label>
            <label>Amount <input name="amount" type="number" step="0.01" min="0.01" [(ngModel)]="f.amount" required /></label>
            <label>Unit
              <select name="unit" [(ngModel)]="f.unit"><option value="rupees">₹ rupees</option><option value="lakh">₹ lakh</option><option value="crore">₹ crore</option></select>
            </label>
            <label>Category
              <select name="category" [(ngModel)]="f.category" required>
                <option value="">Choose a category</option>
                @for (c of categories(); track c) { <option [value]="c">{{ c }}</option> }
              </select>
            </label>
            <label>Payment date <input name="date" type="date" [max]="today" [(ngModel)]="f.date" required /></label>
            <label>Voucher or bill number <input name="ref" [(ngModel)]="f.documentRef" /></label>
            <label>Supporting document <span class="hint">PDF, PNG or JPG, up to 5 MB{{ editing() ? '. Leave empty to keep the current document' : '' }}</span>
              <input name="doc" type="file" accept=".pdf,.png,.jpg,.jpeg" (change)="file = $any($event.target).files[0] || null" />
            </label>
            <label class="wide">Description <input name="description" [(ngModel)]="f.description" maxlength="500" /></label>
          </div>
          <div class="form-actions">
            <button type="submit" [disabled]="busy()">{{ editing() ? 'Save changes' : 'Save expenditure' }}</button>
            <button type="button" class="ghost" (click)="closeForm()">Cancel</button>
            @if (editing(); as ex) { <button type="button" class="danger" style="margin-left: auto" (click)="remove(ex, true)">Delete this entry</button> }
          </div>
        </form>
      </section>
    }

    <section class="panel">
      <header>
        <div class="tools">
          @if (!auth.has('department_head')) {
            <label>Department
              <select [value]="q.department" (change)="setFilter('department', $any($event.target).value)">
                <option value="">All departments</option>
                @for (d of departments(); track d._id) { <option [value]="d._id">{{ d.name }}</option> }
              </select>
            </label>
          }
          <label>Category
            <select [value]="q.category" (change)="setFilter('category', $any($event.target).value)">
              <option value="">All</option>
              @for (c of categories(); track c) { <option [value]="c">{{ c }}</option> }
            </select>
          </label>
          <label>From <input type="date" [value]="q.from" (change)="setFilter('from', $any($event.target).value)" /></label>
          <label>To <input type="date" [value]="q.to" (change)="setFilter('to', $any($event.target).value)" /></label>
          <label>Search <input type="search" placeholder="Voucher or description" [value]="q.search" (change)="setFilter('search', $any($event.target).value)" /></label>
        </div>
        <span class="muted">{{ total() }} records</span>
        @if (filtered()) { <button class="small ghost" (click)="clearFilters()">← Go back to all expenditure</button> }
      </header>
      @if (items().length) {
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Department</th><th>Scheme</th><th>Category</th><th class="num">Amount</th><th>Voucher</th><th></th></tr></thead>
            <tbody>
              @for (e of items(); track e._id) {
                <tr>
                  <td>{{ shortDate(e.date) }}</td>
                  <td>{{ e.department?.name }}</td>
                  <td>{{ e.budget?.scheme }}<br /><span class="muted">{{ e.description }}</span></td>
                  <td>{{ e.category }}</td>
                  <td class="num" [attr.title]="rupees(e.amount)">{{ money(e.amount) }}</td>
                  <td>{{ e.documentRef || '-' }} @if (e.documentPath) { <br /><a href="javascript:void(0)" (click)="openDoc(e._id)">View document</a> }</td>
                  <td class="num">
                    @if (canRecord()) { <button class="small ghost" (click)="startEdit(e)">Edit</button> }
                    @if (auth.has('admin')) { <button class="small danger" (click)="remove(e)">Delete</button> }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="pager">
          <button class="small ghost" [disabled]="page() <= 1" (click)="go(page() - 1)">Previous</button>
          <span>Page {{ page() }} of {{ pages() }}</span>
          <button class="small ghost" [disabled]="page() >= pages()" (click)="go(page() + 1)">Next</button>
        </div>
      } @else {
        <div class="empty"><strong>No expenditure found</strong>Change the filters{{ canRecord() ? ' or record a new payment' : '' }}.</div>
      }
    </section>
  `,
})
export class ExpendituresPage {
  private api = inject(Api);
  auth = inject(Auth);
  money = money;
  rupees = rupees;
  shortDate = shortDate;
  today = isoDay();

  items = signal<any[]>([]);
  total = signal(0);
  page = signal(1);
  limit = 20;
  categories = signal<string[]>([]);
  budgets = signal<any[]>([]);
  departments = signal<any[]>([]);
  showForm = signal(false);
  editing = signal<any>(null);
  busy = signal(false);
  message = signal('');
  warning = signal('');
  error = signal('');
  q = { department: '', category: '', from: '', to: '', search: '' };
  f: any = { budget: '', amount: null, unit: 'rupees', category: '', date: isoDay(), documentRef: '', description: '' };
  file: File | null = null;

  canRecord = () => this.auth.has('department_head');
  /** Set from the Budgets page shortcut (/expenditure?budget=ID). */
  budget = input<string>();
  pages = () => Math.max(1, Math.ceil(this.total() / this.limit));

  constructor() {
    effect(() => {
      const id = this.budget();
      if (id && this.canRecord()) {
        this.f.budget = id;
        this.showForm.set(true);
      }
    });
    this.load();
    if (this.canRecord()) this.api.budgets({ status: 'active' }).subscribe((b) => this.budgets.set(b));
    if (!this.auth.has('department_head')) this.api.departments().subscribe((d) => this.departments.set(d));
  }

  load() {
    this.api.expenditures({ ...this.q, page: this.page(), limit: this.limit }).subscribe({
      next: (r) => {
        this.items.set(r.items);
        this.total.set(r.total);
        this.categories.set(r.categories);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  setFilter(key: keyof typeof this.q, value: string) {
    this.q[key] = value;
    this.page.set(1);
    this.load();
  }

  filtered = () => Object.values(this.q).some((v) => v !== '');

  clearFilters() {
    this.q = { department: '', category: '', from: '', to: '', search: '' };
    this.page.set(1);
    this.load();
  }

  go(p: number) {
    this.page.set(p);
    this.load();
  }

  toggleForm() {
    if (this.showForm() && !this.editing()) {
      this.showForm.set(false);
      return;
    }
    this.editing.set(null);
    this.file = null;
    this.f = { budget: '', amount: null, unit: 'rupees', category: '', date: isoDay(), documentRef: '', description: '' };
    this.showForm.set(true);
    this.message.set('');
    this.warning.set('');
  }

  closeForm() {
    this.editing.set(null);
    this.showForm.set(false);
    this.file = null;
  }

  startEdit(e: any) {
    this.message.set('');
    this.warning.set('');
    this.error.set('');
    this.file = null;
    this.editing.set(e);
    this.f = { budget: e.budget?._id, amount: e.amount, unit: 'rupees', category: e.category, date: isoDay(new Date(e.date)), documentRef: e.documentRef || '', description: e.description || '' };
    this.showForm.set(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  submit() {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    this.warning.set('');
    const fd = new FormData();
    fd.append('budget', this.f.budget);
    fd.append('amount', String(Math.round((this.f.amount || 0) * UNITS[this.f.unit] * 100) / 100));
    fd.append('category', this.f.category);
    fd.append('date', this.f.date);
    if (this.f.documentRef) fd.append('documentRef', this.f.documentRef);
    if (this.f.description) fd.append('description', this.f.description);
    if (this.file) fd.append('document', this.file);
    const ex = this.editing();
    const call = ex ? this.api.updateExpenditure(ex._id, fd) : this.api.addExpenditure(fd);
    call.subscribe({
      next: (r) => {
        this.message.set(`${ex ? 'Expenditure updated' : 'Expenditure recorded'}. This budget is now ${r.utilization.utilizationPct}% utilized.`);
        if (r.alertsTriggered.length) this.warning.set(`The monitoring rules raised: ${r.alertsTriggered.join(', ')}. See the Alerts page.`);
        this.f = { ...this.f, amount: null, documentRef: '', description: '' };
        this.file = null;
        if (ex) this.closeForm();
        this.busy.set(false);
        this.page.set(1);
        this.load();
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.busy.set(false);
      },
    });
  }

  openDoc(id: string) {
    this.api.openDocument(id);
  }

  remove(e: any, fromForm = false) {
    if (!confirm(`Delete this ${money(e.amount)} entry? The change is recorded in the audit log.`)) return;
    this.api.deleteExpenditure(e._id).subscribe({
      next: () => {
        this.message.set('Expenditure deleted.');
        if (fromForm) this.closeForm();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        this.load();
      },
      error: (err) => this.error.set(errorMessage(err)),
    });
  }
}