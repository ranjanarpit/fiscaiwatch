import { Component, inject, signal } from '@angular/core';
import { Api, errorMessage } from '../core/api';
import { dateTime } from '../core/format';

@Component({
  template: `
    <div class="page-head">
      <div>
        <h1>Audit log</h1>
        <p>A permanent record of who changed what: </p>
        <p>budgets, expenditure, users, rules and alert handling.</p>
      </div>
    </div>

    @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }

    <section class="panel">
      <header>
        <div class="tools">
          <label>Record type
            <select [value]="q.entity" (change)="setFilter('entity', $any($event.target).value)">
              <option value="">All</option>
              @for (e of entities; track e) { <option>{{ e }}</option> }
            </select>
          </label>
          <label>Action
            <select [value]="q.action" (change)="setFilter('action', $any($event.target).value)">
              <option value="">All</option><option>CREATE</option><option>UPDATE</option><option>DELETE</option><option>LOGIN</option><option>RUN</option>
            </select>
          </label>
        </div>
        <span class="muted">{{ total() }} entries</span>
      </header>
      @if (items().length) {
        <div class="table-wrap">
          <table>
            <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Change</th></tr></thead>
            <tbody>
              @for (l of items(); track l._id) {
                <tr>
                  <td class="muted">{{ dateTime(l.timestamp) }}</td>
                  <td>{{ l.userName || 'System' }}</td>
                  <td><span class="pill">{{ l.action }}</span></td>
                  <td>{{ l.entity }}</td>
                  <td style="max-width: 420px"><span class="muted">{{ summary(l) }}</span></td>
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
        <div class="empty"><strong>No entries</strong>Changes will be recorded here as they happen.</div>
      }
    </section>
  `,
})
export class AuditPage {
  private api = inject(Api);
  dateTime = dateTime;
  entities = ['Budget', 'Expenditure', 'Alert', 'Department', 'User', 'Thresholds', 'Monitoring'];
  items = signal<any[]>([]);
  total = signal(0);
  page = signal(1);
  limit = 25;
  error = signal('');
  q = { entity: '', action: '' };
  pages = () => Math.max(1, Math.ceil(this.total() / this.limit));

  constructor() {
    this.load();
  }

  load() {
    this.api.auditLogs({ ...this.q, page: this.page(), limit: this.limit }).subscribe({
      next: (r) => {
        this.items.set(r.items);
        this.total.set(r.total);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  setFilter(k: keyof typeof this.q, v: string) {
    this.q[k] = v;
    this.page.set(1);
    this.load();
  }

  go(p: number) {
    this.page.set(p);
    this.load();
  }

  /** Short description of what changed (field-level for updates). */
  summary(l: any): string {
    const a = l.after || {};
    const b = l.before || {};
    if (l.action === 'UPDATE' && l.before && l.after) {
      const diffs = Object.keys(a)
        .filter((k) => !['updatedAt', '__v'].includes(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]))
        .slice(0, 4)
        .map((k) => `${k}: ${this.fmt(b[k])} to ${this.fmt(a[k])}`);
      return diffs.join('; ') || 'No visible field change';
    }
    if (l.action === 'CREATE') return a.scheme || a.name || (a.amount ? `amount ${a.amount}` : 'Created');
    if (l.action === 'DELETE') return b.scheme || b.name || (b.amount ? `amount ${b.amount}` : 'Deleted');
    if (l.action === 'RUN') return `${a.budgetsChecked ?? 0} budgets checked`;
    return '';
  }

  private fmt(v: unknown): string {
    if (v === undefined || v === null) return 'empty';
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return s.length > 40 ? s.slice(0, 37) + '...' : s;
  }
}
