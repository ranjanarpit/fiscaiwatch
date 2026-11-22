import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { Auth } from '../core/auth';

interface Rule {
  key: string;
  label: string;
  unit: string;
}

interface RuleGroup {
  title: string;
  text: string;
  rules: Rule[];
}

const GROUPS: RuleGroup[] = [
  {
    title: 'Under-utilization',
    text: 'Flags a budget that has spent too little for how far through its period it is.',
    rules: [
      { key: 'underUtilizationSpentPct', label: 'Spent less than', unit: '% of budget' },
      { key: 'underUtilizationTimePct', label: 'once this much of the period has passed', unit: '% of period' },
    ],
  },
  {
    title: 'Overspending',
    text: 'Flags budgets that are close to, or over, their approved amount.',
    rules: [
      { key: 'overspendWarningPct', label: 'Warn when spending reaches', unit: '% of budget' },
      { key: 'overspendCriticalPct', label: 'Critical when spending goes above', unit: '% of budget' },
    ],
  },
  {
    title: 'Spending pace',
    text: 'Flags budgets that are being used up faster than the calendar allows.',
    rules: [{ key: 'paceDeviationPoints', label: 'Spending is ahead of time elapsed by more than', unit: 'points' }],
  },
  {
    title: 'Spikes',
    text: 'Flags unusually large payments, or a month far above the usual.',
    rules: [
      { key: 'spikeZScore', label: 'A payment is above the usual by more than', unit: 'std. deviations' },
      { key: 'spikeMinHistory', label: 'Only check once there are more than', unit: 'payments' },
      { key: 'spikeMonthlyMultiple', label: 'A month is above the average month by more than', unit: 'times' },
    ],
  },
  {
    title: 'Inactivity',
    text: 'Flags money sitting untouched while funds remain.',
    rules: [{ key: 'inactivityDays', label: 'No payment for more than', unit: 'days' }],
  },
];

@Component({
  imports: [FormsModule],
  template: `
    <div class="page-head">
      <div>
        <h1>Detection rules</h1>
        <p>The limits the monitoring engine checks every budget against. Changes apply the next time budgets are checked and are recorded in the audit log.</p>
      </div>
    </div>

    @if (message()) { <div class="notice ok" role="status">{{ message() }}</div> }
    @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }
    @if (!canEdit()) { <div class="notice warn">You can view the rules, but only Admin can change them.</div> }

    @if (loaded()) {
    <form class="panel rules" (ngSubmit)="save()">
      @for (g of groups; track g.title) {
        <section class="rule-group">
          <div class="rg-info">
            <h2>{{ g.title }}</h2>
            <p>{{ g.text }}</p>
          </div>
          <div class="rg-rules">
            @for (r of g.rules; track r.key) {
              <div class="rule-row">
                <label [for]="r.key">{{ r.label }}</label>
                <div class="rule-input">
                  <span class="num-input">
                    <input [id]="r.key" [name]="r.key" type="number" min="0" step="any" [(ngModel)]="values[r.key]" [readOnly]="!canEdit()" required />
                    <span class="unit">{{ r.unit }}</span>
                  </span>
                  @if (canEdit() && values[r.key] !== defaults()[r.key]) {
                    <button type="button" class="link" (click)="values[r.key] = defaults()[r.key]">Reset to {{ defaults()[r.key] }}</button>
                  }
                </div>
              </div>
            }
          </div>
        </section>
      }

      @if (canEdit()) {
        <div class="save-bar">
          <button type="submit" [disabled]="busy()">Save rules</button>
          <button type="button" class="ghost" (click)="reset()">Restore all defaults</button>
        </div>
      }
    </form>
    } @else if (!error()) {
      <div class="empty">Loading the rules</div>
    }
  `,
})
export class RulesPage {
  private api = inject(Api);
  private auth = inject(Auth);
  groups = GROUPS;
  values: Record<string, number> = {};
  defaults = signal<Record<string, number>>({});
  loaded = signal(false);
  busy = signal(false);
  message = signal('');
  error = signal('');
  canEdit = () => this.auth.has('admin');

  constructor() {
    this.api.thresholds().subscribe({
      next: (r) => {
        this.values = { ...r.thresholds };
        this.defaults.set(r.defaults);
        this.loaded.set(true);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  reset() {
    this.values = { ...this.defaults() };
  }

  save() {
    this.busy.set(true);
    this.message.set('');
    this.error.set('');
    this.api.saveThresholds(this.values).subscribe({
      next: () => {
        this.message.set('Rules saved.');
        this.busy.set(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.busy.set(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    });
  }
}