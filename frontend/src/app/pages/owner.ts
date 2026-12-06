import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { ROLE_LABEL } from '../core/auth';
import { emailError, passwordError } from '../core/validators';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Site owner: the only screen the owner can open. Resets an email or password, nothing else. */
@Component({
  selector: 'app-owner',
  imports: [FormsModule],
  template: `
    <h1>Credentials</h1>
    <p class="muted">Reset the email or password of any account, including the Admin. Their current sessions are signed out when you save.</p>

    @if (notice()) { <div class="notice">{{ notice() }}</div> }
    @if (error()) { <div class="error">{{ error() }}</div> }

    @if (target(); as t) {
      <section class="card">
        <h2>Change credentials: {{ t.name }} ({{ roleLabel[t.role] }})</h2>
        <form (ngSubmit)="save()" #f="ngForm" novalidate>
          <label>New email (leave blank to keep {{ t.email }})
            <input name="email" type="email" [(ngModel)]="email" [class.invalid]="!!emailErr()" autocomplete="off" />
          </label>
          @if (emailErr()) { <div class="field-error">{{ emailErr() }}</div> }
          <label>New password (leave blank to keep the current one)
            <input name="password" type="password" [(ngModel)]="password" [class.invalid]="!!passwordErr()" autocomplete="new-password" />
          </label>
          @if (passwordErr()) { <div class="field-error">{{ passwordErr() }}</div> }
          <div class="actions">
            <button type="submit" [disabled]="saving() || !!emailErr() || !!passwordErr() || (!email && !password)">Save</button>
            <button type="button" class="small" (click)="cancel()">Cancel</button>
          </div>
        </form>
      </section>
    }

    <table>
      <thead>
        <tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Status</th><th></th></tr>
      </thead>
      <tbody>
        @for (u of users(); track u._id) {
          <tr>
            <td>{{ u.name }}</td>
            <td>{{ u.email }}</td>
            <td>{{ roleLabel[u.role] }}</td>
            <td>{{ u.department?.name || '-' }}</td>
            <td>{{ u.active ? 'Active' : 'Disabled' }}</td>
            <td><button class="small" (click)="edit(u)">Change</button></td>
          </tr>
        } @empty {
          <tr><td colspan="6">No accounts found.</td></tr>
        }
      </tbody>
    </table>
  `,
})
export class OwnerPage {
  private api = inject(Api);
  roleLabel: Record<string, string> = ROLE_LABEL;
  users = signal<any[]>([]);
  target = signal<any | null>(null);
  notice = signal('');
  error = signal('');
  saving = signal(false);
  email = '';
  password = '';

  constructor() {
    this.load();
  }

  load() {
    this.api.ownerUsers().subscribe({ next: (r) => this.users.set(r), error: (e) => this.error.set(errorMessage(e)) });
  }

  emailErr() {
    const t = this.target();
    return t && this.email ? emailError(this.email, t.role, t.department) : '';
  }

  passwordErr() {
    return this.password ? passwordError(this.password) : '';
  }

  edit(u: any) {
    this.target.set(u);
    this.email = '';
    this.password = '';
    this.notice.set('');
    this.error.set('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancel() {
    this.target.set(null);
  }

  save() {
    const t = this.target();
    if (!t || this.emailErr() || this.passwordErr() || (!this.email && !this.password)) return;
    const body: { email?: string; password?: string } = {};
    if (this.email) body.email = this.email;
    if (this.password) body.password = this.password;
    this.saving.set(true);
    this.api.setCredentials(t._id, body).subscribe({
      next: (r) => {
        this.saving.set(false);
        this.notice.set(r.message);
        this.error.set('');
        this.target.set(null);
        this.load();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(errorMessage(e));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    });
  }
}