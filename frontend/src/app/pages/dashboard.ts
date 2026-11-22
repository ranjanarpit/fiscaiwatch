import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChartConfiguration } from 'chart.js';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';
import { dateTime, money, pct } from '../core/format';
import { ChartView } from '../shared/chart';

const PALETTE = ['#14305c', '#ff9933', '#138808', '#4f7bc4', '#b45309', '#7fd08a', '#8aa0c8', '#ffcb94'];

@Component({
  imports: [RouterLink, ChartView],
  template: `
    <div class="page-head">
      <div>
        <h1>Overview</h1>
        <p>{{ auth.user()?.role === 'department_head' ? 'Spending against budget for ' + auth.user()?.department?.name + '.' : 'Spending against budget across every department.' }}</p>
      </div>
      <div class="tools">
        <label>Financial year
          <select [value]="year()" (change)="setYear($any($event.target).value)">
            <option value="">All years</option>
            @for (y of data()?.financialYears || []; track y) { <option [value]="y">{{ y }}</option> }
          </select>
        </label>
      </div>
    </div>

    @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }

    @if (data(); as d) {
      <div class="stack">
        <div class="strip">
          <div><span class="l">Allocated</span><span class="v">{{ money(d.totals.allocated) }}</span></div>
          <div><span class="l">Spent</span><span class="v">{{ money(d.totals.spent) }}</span></div>
          <div><span class="l">Remaining</span><span class="v">{{ money(d.totals.remaining) }}</span></div>
          <div><span class="l">Utilization</span><span class="v">{{ pct(d.totals.utilizationPct) }}</span></div>
          <div [class.warn]="d.totals.openAlerts > 0"><span class="l">Open alerts</span><span class="v">{{ d.totals.openAlerts }}</span></div>
        </div>

        <section class="panel">
          <header>
            <h2>Spend against time elapsed</h2>
            <span class="hint">Each bar is a department. The black mark shows how much of the budget period has passed.</span>
          </header>
          @if (d.departments.length) {
            <div class="table-wrap">
              <table>
                <thead><tr><th>Department</th><th>Pace</th><th class="num">Spent</th><th class="num">Remaining</th><th class="num">Alerts</th></tr></thead>
                <tbody>
                  @for (r of d.departments; track r.departmentId) {
                    <tr>
                      <td>{{ r.department }}</td>
                      <td style="min-width: 240px">
                        <div class="pace" [attr.title]="pct(r.utilizationPct) + ' spent, ' + pct(r.timeElapsedPct) + ' of period elapsed'">
                          <div class="fill" [class]="'fill ' + status(r)" [style.width.%]="min(r.utilizationPct)"></div>
                          <div class="tick" [style.left.%]="r.timeElapsedPct"></div>
                        </div>
                      </td>
                      <td class="num">{{ pct(r.utilizationPct) }} <span class="muted">of {{ money(r.allocated) }}</span></td>
                      <td class="num">{{ money(r.remaining) }}</td>
                      <td class="num">@if (r.openAlerts) { <a routerLink="/alerts">{{ r.openAlerts }}</a> } @else { <span class="muted">0</span> }</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="legend">
              <span><i style="background: #138808"></i>No rule triggered</span>
              <span><i style="background: #ff9933"></i>Warning: 90% used, spending well ahead of time, or under-spent late in the period</span>
              <span><i style="background: #c62f24"></i>Over budget (more than 100% used)</span>
              <span><i class="tick"></i>Time elapsed</span>
            </div>
          } @else {
            <div class="empty"><strong>No budgets yet</strong>Add a budget allocation to start tracking.</div>
          }
        </section>

        <div class="split">
          <section class="panel">
            <header><h2>Monthly spending</h2></header>
            <div class="body">@if (d.monthlyTrend.length) { <app-chart [config]="trend()!" label="Monthly spending trend" /> } @else { <div class="empty">No expenditure recorded yet.</div> }</div>
          </section>
          <section class="panel">
            <header><h2>Spending by category</h2></header>
            <div class="body">@if (d.categories.length) { <app-chart [config]="categories()!" label="Spending by category" /> } @else { <div class="empty">No expenditure recorded yet.</div> }</div>
          </section>
        </div>

        <div class="split">
          <section class="panel">
            <header><h2>Latest open alerts</h2><a routerLink="/alerts">See all alerts</a></header>
            @if (d.recentAlerts.length) {
              <div class="table-wrap">
                <table>
                  <tbody>
                    @for (a of d.recentAlerts; track a._id) {
                      <tr>
                        <td><span class="pill" [class]="'pill ' + a.severity">{{ a.severity }}</span></td>
                        <td><strong>{{ a.type }}</strong><br /><span class="muted">{{ a.department?.name }}</span></td>
                        <td class="muted">{{ dateTime(a.timestamp) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            } @else {
              <div class="empty"><strong>Nothing needs attention</strong>No open alerts for this view.</div>
            }
          </section>
          <section class="panel">
            <header><h2>How monitoring is doing</h2></header>
            <div class="body stack" style="gap: 12px">
              <p><strong>{{ d.kpis.anomaliesDetected }}</strong> anomalies detected so far</p>
              <p><strong>{{ d.kpis.avgAlertResponseHours === null ? 'No responses yet' : d.kpis.avgAlertResponseHours + ' hours' }}</strong> average time to acknowledge an alert</p>
              <p><strong>{{ money(d.totals.underUtilizedFunds) }}</strong> sitting unspent on under-utilized budgets</p>
              @if (d.alertsByType.length) { <app-chart [config]="alertTypes()!" [height]="170" label="Alerts by type" /> }
            </div>
          </section>
        </div>
      </div>
    } @else if (!error()) {
      <div class="empty">Loading the latest figures</div>
    }
  `,
})
export class DashboardPage {
  private api = inject(Api);
  auth = inject(Auth);
  money = money;
  pct = pct;
  dateTime = dateTime;
  data = signal<any>(null);
  error = signal('');
  year = signal('');

  constructor() {
    this.api.thresholds().subscribe({ next: (r) => this.th.set({ ...r.defaults, ...r.thresholds }), error: () => {} });
    this.load();
  }

  load() {
    this.api.dashboard(this.year() || undefined).subscribe({
      next: (d) => this.data.set(d),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  setYear(v: string) {
    this.year.set(v);
    this.load();
  }

  min = (n: number) => Math.min(100, n);
  /** The detection rules' thresholds (defaults until the saved ones load). */
  th = signal<any>({ underUtilizationSpentPct: 40, underUtilizationTimePct: 70, overspendWarningPct: 90, overspendCriticalPct: 100, paceDeviationPoints: 25 });

  /** Bar colour follows the detection rules: red = overspending, orange = a warning rule is met, green = none. */
  status = (r: any) => {
    const t = this.th(), u = r.utilizationPct, e = r.timeElapsedPct;
    if (u > t.overspendCriticalPct) return 'over';
    if (u >= t.overspendWarningPct || u - e > t.paceDeviationPoints || (e >= t.underUtilizationTimePct && u < t.underUtilizationSpentPct)) return 'fast';
    return 'ok';
  };

  trend = computed<ChartConfiguration | null>(() => {
    const d = this.data();
    if (!d) return null;
    return {
      type: 'line',
      data: {
        labels: d.monthlyTrend.map((m: any) => m.month),
        datasets: [{ label: 'Spent (₹ crore)', data: d.monthlyTrend.map((m: any) => +(m.total / 1e7).toFixed(2)), borderColor: '#14305c', backgroundColor: 'rgba(20,48,92,0.12)', fill: true, tension: 0.25, pointRadius: 3 }],
      },
      options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, title: { display: true, text: '₹ crore' } } } },
    };
  });

  categories = computed<ChartConfiguration | null>(() => {
    const d = this.data();
    if (!d) return null;
    return {
      type: 'doughnut',
      data: { labels: d.categories.map((c: any) => c.category), datasets: [{ data: d.categories.map((c: any) => +(c.total / 1e7).toFixed(2)), backgroundColor: PALETTE, borderWidth: 1 }] },
      options: { plugins: { legend: { position: 'right' } } },
    };
  });

  alertTypes = computed<ChartConfiguration | null>(() => {
    const d = this.data();
    if (!d) return null;
    return {
      type: 'bar',
      data: { labels: d.alertsByType.map((a: any) => a.type), datasets: [{ data: d.alertsByType.map((a: any) => a.count), backgroundColor: '#ff9933' }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 } } } },
    };
  });
}