import { Component, inject, signal } from '@angular/core';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import { dateTime, money, pct } from '../core/format';

@Component({
  template: `
    <div class="page-head">
      <div>
        <h1>Alerts</h1>
        <p>Irregularities the monitoring rules have found. Acknowledge an alert once someone is looking into it; resolve it when it is dealt with.</p>
      </div>
      <div class="tools">
        @if (auth.has('admin', 'finance_officer')) { <button class="ghost" (click)="run()" [disabled]="running()">{{ running() ? 'Checking budgets' : 'Run checks now' }}</button> }
      </div>
    </div>

    @if (message()) { <div class="notice ok" role="status">{{ message() }}</div> }
    @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }

    <section class="panel">
      <header>
        <div class="tools">
          <label>Status
            <select [value]="q.status" (change)="setFilter('status', $any($event.target).value)">
              <option value="">All</option><option value="open">Open</option><option value="acknowledged">Acknowledged</option><option value="resolved">Resolved</option>
            </select>
          </label>
          <label>Type
            <select [value]="q.type" (change)="setFilter('type', $any($event.target).value)">
              <option value="">All</option>
              @for (t of types; track t) { <option [value]="t">{{ t }}</option> }
            </select>
          </label>
          <label>Severity
            <select [value]="q.severity" (change)="setFilter('severity', $any($event.target).value)">
              <option value="">All</option><option>Critical</option><option>High</option><option>Medium</option><option>Low</option>
            </select>
          </label>
        </div>
        <span class="muted">{{ total() }} alerts</span>
        @if (filtered()) { <button class="small ghost" (click)="clearFilters()">← Go back</button> }
      </header>
      @if (items().length) {
        <div class="table-wrap">
          <table>
            <thead><tr><th>Severity</th><th>What was found</th><th>Department</th><th class="num">Spent</th><th>Raised</th><th>Status</th><th></th></tr></thead>
            <tbody>
              @for (a of items(); track a._id) {
                <tr>
                  <td><span class="pill" [class]="'pill ' + a.severity">{{ a.severity }}</span></td>
                  <td style="max-width: 420px"><strong>{{ a.type }}</strong><br /><span class="muted">{{ a.message }}</span></td>
                  <td>{{ a.department?.name }}<br /><span class="muted">{{ a.budget?.scheme }}</span></td>
                  <td class="num">@if (a.metrics) { {{ pct(a.metrics.utilizationPct) }}<br /><span class="muted">{{ money(a.metrics.spent) }}</span> }</td>
                  <td class="muted">{{ dateTime(a.timestamp) }}</td>
                  <td><span class="pill" [class]="'pill ' + a.status">{{ a.status === 'open' ? 'Open' : a.status === 'acknowledged' ? 'Acknowledged' : 'Resolved' }}</span>@if (a.autoResolved) { <br /><span class="hint">Cleared automatically</span> }</td>
                  <td class="num">
                    @if (a.status === 'open') { <button class="small ghost" (click)="act(a, 'ack')">Acknowledge</button> }
                    @if (a.status !== 'resolved' && auth.has('admin', 'finance_officer')) { <button class="small" (click)="act(a, 'resolve')">Resolve</button> }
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
        <div class="empty"><strong>No alerts match</strong>When a rule finds an irregularity it will show up here.</div>
      }
    </section>
  `,
})
export class AlertsPage {
  private api = inject(Api);
  auth = inject(Auth);
  money = money;
  pct = pct;
  dateTime = dateTime;
  types = ['Under-utilization', 'Overspending', 'Spike', 'Inactivity', 'Deviation'];
  items = signal<any[]>([]);
  total = signal(0);
  page = signal(1);
  limit = 15;
  running = signal(false);
  message = signal('');
  error = signal('');
  q = { status: 'open', type: '', severity: '' };
  pages = () => Math.max(1, Math.ceil(this.total() / this.limit));

  constructor() {
    this.load();
  }

  load() {
    this.api.alerts({ ...this.q, page: this.page(), limit: this.limit }).subscribe({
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

  filtered = () => this.q.status !== 'open' || this.q.type !== '' || this.q.severity !== '';

  clearFilters() {
    this.q = { status: 'open', type: '', severity: '' };
    this.page.set(1);
    this.load();
  }

  go(p: number) {
    this.page.set(p);
    this.load();
  }

  act(a: any, kind: 'ack' | 'resolve') {
    const call = kind === 'ack' ? this.api.acknowledge(a._id) : this.api.resolve(a._id);
    call.subscribe({
      next: () => {
        this.message.set(kind === 'ack' ? 'Alert acknowledged.' : 'Alert resolved.');
        this.load();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  run() {
    this.running.set(true);
    this.api.runMonitoring().subscribe({
      next: (r) => {
        this.message.set(`Checked ${r.budgetsChecked} budgets; ${r.activeFindings} active findings.`);
        this.running.set(false);
        this.load();
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.running.set(false);
      },
    });
  }
}