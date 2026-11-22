import { Component, DestroyRef, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Auth } from '../core/auth';
import { errorMessage } from '../core/api';

@Component({
  imports: [FormsModule],
  template: `
    <div class="login">
      <!-- Authentication side -->
      <section class="auth">
        <div class="brand-row">
          <svg width="32" height="32" viewBox="0 0 28 28" aria-hidden="true">
            <rect x="3" y="14" width="5" height="11" rx="1" fill="#7a8b72" />
            <rect x="11.5" y="8" width="5" height="17" rx="1" fill="#7a8b72" />
            <rect x="20" y="3" width="5" height="22" rx="1" fill="#c4775a" />
          </svg>
          <strong>FiscAIWatch</strong>
          <small> AI-Based Budget Utilization Monitoring System</small>
        </div>

        <div class="main">
          <div>
            <h2>Welcome to an AI-Assisted Fiscal Utilization & Oversight System</h2>
            <p class="sub">Sign in to monitor real-time department utilization and anomaly alerts.</p>
            <p class="sub">*NOTE: Access is restricted to registered members. Please contact the administrator if you do not have an account.</p>
          </div>

          @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }

          <form #f="ngForm" (ngSubmit)="submit()" novalidate>
            <div class="field">
              <label for="email">Email address</label>
              <input id="email" type="email" name="email" [(ngModel)]="email" #em="ngModel" autocomplete="username" required email />
              @if (em.invalid && em.touched) { <span class="field-error">Enter a valid email address, such as name&#64;organisation.in</span> }
            </div>

            <div class="field">
              <label for="password">Password</label>
              <div class="pw">
                <input id="password" [type]="show() ? 'text' : 'password'" name="password" [(ngModel)]="password" autocomplete="current-password" required />
                <button type="button" class="eye" (click)="show.set(!show())" [attr.aria-label]="show() ? 'Hide password' : 'Show password'" [attr.aria-pressed]="show()">
                  @if (show()) {
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.5 10.5 0 0 1 12 5c5 0 8.5 4.2 9.5 7a11.7 11.7 0 0 1-2.6 3.9"/><path d="M6.6 6.6A11.8 11.8 0 0 0 2.5 12c1 2.8 4.5 7 9.5 7 1.6 0 3-.4 4.2-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>
                  } @else {
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12C3.5 9.2 7 5 12 5s8.5 4.2 9.5 7c-1 2.8-4.5 7-9.5 7s-8.5-4.2-9.5-7z"/><circle cx="12" cy="12" r="3"/></svg>
                  }
                </button>
              </div>
            </div>

            <div class="row">
              <label class="check"><input type="checkbox" name="remember" [(ngModel)]="remember" /> Remember this device for 30 days</label>
              <button type="button" class="link" (click)="showHelp.set(!showHelp())" [attr.aria-expanded]="showHelp()">Forgot password or need access?</button>
            </div>

            @if (showHelp()) {
              <p class="help" role="note">Accounts and password resets are managed by your admin. Ask them to create your account or reset your password.</p>
            }

            <button type="submit" class="submit" [disabled]="busy() || f.invalid">{{ busy() ? 'Signing in' : 'Sign in' }}</button>
          </form>
        </div>

        <ul class="assure" aria-label="Security measures">
          <li>Passwords stored as hashes</li>
          <li>Role-based access</li>
          <li>Every change audit-logged</li>
        </ul>
      </section>

      <!-- Value side -->
      <section class="value">
        <div class="pitch">
          <h1>Know when a budget is drifting, while there is still time to act.</h1>
          <p class="lead">FiscAIWatch compares what each department has spent with how much of the year has gone, and raises an alert when the two drift apart.</p>
        </div>

        <div class="glass" aria-hidden="true">
          <div class="glass-head"><span class="chip">Example</span><span class="muted-light">Alert raised after the latest payment</span></div>
          <div class="alert-row">
            <span class="pill Medium">Medium</span>
            <div>
              <strong>Spending ahead of schedule</strong>
              <p>Consumer Affairs has spent 82% of its budget with 59% of the year gone.</p>
            </div>
          </div>
          <div class="pace"><div class="fill fast" style="width: 82%"></div><div class="tick" style="left: 59%"></div></div>
          <div class="spark-row">
            <svg viewBox="0 0 240 56" preserveAspectRatio="none" role="presentation">
              <polyline points="0,46 30,42 60,43 90,33 120,31 150,23 180,25 210,13 240,8" fill="none" stroke="#a9bba0" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
            </svg>
            <div><strong>82% spent</strong><span>about 5 months left</span></div>
          </div>
        </div>

        <ul class="points">
          <li><strong>Checks after every payment</strong><p>New expenditure is tested against your rules straight away, and every budget is re-checked hourly.</p></li>
          <li><strong>Spend against time</strong><p>See at a glance which budgets are running ahead of or behind the calendar.</p></li>
          <li><strong>Reports and audit trail</strong><p>Download department summaries as PDF or CSV, and see who changed what.</p></li>
        </ul>

        <div class="statusbar">
          <span class="status" role="status">
            <i class="dot" [class]="'dot ' + status()"></i>
            @switch (status()) {
              @case ('online') { Server online, checked at {{ checkedAt() }} }
              @case ('starting') { Server is starting up and connecting to the database }
              @case ('offline') { Cannot reach the server. Check that the backend is running. }
              @default { Checking the server }
            }
          </span>
        </div>
      </section>
    </div>
  `,
})
export class LoginPage {
  private auth = inject(Auth);
  private router = inject(Router);
  private http = inject(HttpClient);
  email = '';
  password = '';
  remember = false;
  show = signal(false);
  showHelp = signal(false);
  busy = signal(false);
  error = signal('');
  status = signal<'checking' | 'starting' | 'online' | 'offline'>('checking');
  checkedAt = signal('');

  constructor() {
    if (this.auth.user()) this.router.navigateByUrl('/overview');
    this.ping();
    const timer = setInterval(() => this.ping(), 30000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  private ping() {
    this.http.get<{ db?: string }>('/api/health').subscribe({
      next: (r) => {
        this.status.set(r.db === 'connecting' ? 'starting' : 'online');
        this.checkedAt.set(new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }));
      },
      error: () => this.status.set('offline'),
    });
  }

  submit() {
    this.busy.set(true);
    this.error.set('');
    this.auth.login(this.email, this.password, this.remember).subscribe({
      next: () => this.router.navigateByUrl('/overview'),
      error: (e) => {
        this.error.set(errorMessage(e));
        this.busy.set(false);
      },
    });
  }
}