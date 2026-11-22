import { Component, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorMessage } from '../core/api';
import { ROLE_LABEL } from '../core/auth';
import { dateTime } from '../core/format';
import { emailError, headEmail, passwordError } from '../core/validators';

@Component({
  imports: [FormsModule],
  template: `
    <div class="page-head">
      <div>
        <h1>People and departments</h1>
        <p>Who can sign in, what they can do, and which department each Department Head belongs to.</p>
      </div>
    </div>

    <div class="tabs" role="tablist">
      <button role="tab" [class.on]="tab() === 'users'" (click)="tab.set('users')">Users</button>
      <button role="tab" [class.on]="tab() === 'departments'" (click)="tab.set('departments')">Departments</button>
    </div>

    @if (message()) { <div class="notice ok" role="status">{{ message() }}</div> }
    @if (error()) { <div class="notice error" role="alert">{{ error() }}</div> }

    @if (tab() === 'users') {
      <div class="stack">
        @if (user(); as u) {
          <section class="panel">
            <header><h2>{{ u._id ? 'Edit user' : 'Add user' }}</h2></header>
            <form class="body" (ngSubmit)="saveUser()">
              <div class="form-grid one-line">
                <label>Name <input name="name" [(ngModel)]="u.name" required /></label>
                <label>Email
                  <input name="email" type="email" [(ngModel)]="u.email" required [class.invalid]="!!emailErr(u)" />
                  @if (emailErr(u); as m) { <span class="field-error">{{ m }}</span> }
                </label>
                <label>Role
                  <select name="role" [(ngModel)]="u.role" required>
                    <option value="admin">Admin</option><option value="finance_officer">Finance Officer</option><option value="department_head">Department Head</option>
                  </select>
                </label>
                @if (u.role === 'department_head') {
                  <label>Department
                    <select name="department" [(ngModel)]="u.department" (ngModelChange)="suggestEmail(u)" required>
                      <option value="">Choose a department</option>
                      @for (d of departments(); track d._id) { <option [value]="d._id">{{ d.name }}</option> }
                    </select>
                    <button type="button" class="link-btn" (click)="addDept()">Department not listed? Add a department</button>
                  </label>
                }
                <label>{{ u._id ? 'New password' : 'Password' }}
                  <input name="password" type="password" [(ngModel)]="u.password" [required]="!u._id" autocomplete="new-password" [placeholder]="u._id ? 'Leave blank to keep' : ''" [class.invalid]="!!pwErr(u)" />
                  @if (pwErr(u); as m) { <span class="field-error">{{ m }}</span> }
                </label>
                @if (u._id) { <label>Account <select name="active" [(ngModel)]="u.active"><option [ngValue]="true">Active</option><option [ngValue]="false">Disabled</option></select></label> }
              </div>
              <div class="form-actions">
                <button type="submit" [disabled]="busy() || !!emailErr(u) || !!pwErr(u)">{{ u._id ? 'Save changes' : 'Add user' }}</button>
                <button type="button" class="ghost" (click)="user.set(null)">Cancel</button>
              </div>
            </form>
          </section>
        }
        <section class="panel">
          <header><div><h2>{{ users().length }} users</h2><p class="hint">Add a head of department so they can log in and manage the budget.</p></div><button class="small" (click)="newUser()">Add user</button></header>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Password</th><th>Last sign-in</th><th>Status</th><th></th></tr></thead>
              <tbody>
                @for (x of users(); track x._id) {
                  <tr>
                    <td>{{ x.name }}</td>
                    <td>{{ x.email }}</td>
                    <td>{{ roleLabel[x.role] }}</td>
                    <td>{{ x.department?.name || '-' }}</td>
                    <td class="muted" title="Passwords are stored as one-way hashes, so they cannot be shown. Use Edit to set a new one.">••••••••</td>
                    <td class="muted">{{ x.lastLogin ? dateTime(x.lastLogin) : 'Never' }}</td>
                    <td><span class="pill" [class]="'pill ' + (x.active ? 'ok' : '')">{{ x.active ? 'Active' : 'Disabled' }}</span></td>
                    <td class="num"><button class="small ghost" (click)="editUser(x)">Edit</button></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      </div>
    } @else {
      <div class="stack">
        @if (dept(); as d) {
          <section class="panel">
            <header><h2>{{ d._id ? 'Edit department' : 'Add department' }}</h2></header>
            <form class="body" (ngSubmit)="saveDept()">
              <div class="form-grid">
                <label>Name <input name="dn" [(ngModel)]="d.name" required /></label>
                <label>Short code <span class="hint">Up to 10 letters or digits, unique, for example MOD</span><input name="dc" [(ngModel)]="d.code" required maxlength="10" style="text-transform: uppercase" /></label>
                <label class="wide">Description <input name="dd" [(ngModel)]="d.description" /></label>
              </div>
              <div class="form-actions">
                <button type="submit" [disabled]="busy()">{{ d._id ? 'Save changes' : 'Add department' }}</button>
                <button type="button" class="ghost" (click)="dept.set(null)">Cancel</button>
              </div>
            </form>
          </section>
        }
        <section class="panel">
          <header><div><h2>{{ departments().length }} departments</h2><p class="hint">Add every ministry or department that will receive a budget. It then appears in the budget and user forms.</p></div><button class="small" (click)="addDept()">Add department</button></header>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Department</th><th>Code</th><th></th></tr></thead>
              <tbody>
                @for (d of departments(); track d._id) {
                  <tr>
                    <td>{{ d.name }}</td><td>{{ d.code }}</td>
                    <td class="num"><button class="small ghost" (click)="editDept(d)">Edit</button> <button class="small danger" (click)="removeDept(d)">Delete</button></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </section>
      </div>
    }
  `,
})
export class PeoplePage {
  private api = inject(Api);
  roleLabel = ROLE_LABEL as Record<string, string>;
  dateTime = dateTime;
  tab = signal<'users' | 'departments'>('users');
  users = signal<any[]>([]);
  departments = signal<any[]>([]);
  user = signal<any>(null);
  dept = signal<any>(null);
  busy = signal(false);
  message = signal('');
  error = signal('');

  /** Set by links such as /people?tab=departments&add=1 (e.g. from the Budgets form). */
  startTab = input<string | undefined>(undefined, { alias: 'tab' });
  add = input<string | undefined>(undefined);

  constructor() {
    this.reload();
    effect(() => {
      const t = this.startTab();
      if (t === 'departments' || t === 'users') this.tab.set(t);
      if (t === 'departments' && this.add()) this.addDept();
    });
  }

  editDept(d: any) {
    this.message.set('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    this.dept.set({ ...d });
  }

  addDept() {
    this.message.set('');
    this.tab.set('departments');
    this.dept.set({ name: '', code: '', description: '' });
  }

  reload() {
    this.api.users().subscribe({ next: (u) => this.users.set(u), error: (e) => this.error.set(errorMessage(e)) });
    this.api.departments().subscribe((d) => this.departments.set(d));
  }

  newUser() {
    this.message.set('');
    this.user.set({ name: '', email: '', role: 'department_head', department: '', password: '', active: true });
  }

  editUser(x: any) {
    this.message.set('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    this.user.set({ _id: x._id, name: x.name, email: x.email, role: x.role, department: x.department?._id || '', password: '', active: x.active });
  }

  private deptOf(u: any) {
    return this.departments().find((d) => d._id === u.department);
  }
  emailErr = (u: any) => emailError(u.email, u.role, this.deptOf(u));
  pwErr = (u: any) => passwordError(u.password);
  /** Fill in the required address when a department is chosen on a blank email. */
  suggestEmail(u: any) {
    const d = this.deptOf(u);
    if (d && !u.email) u.email = headEmail(d.code);
  }

  saveUser() {
    const u = { ...this.user() };
    const bad = this.emailErr(u) || this.pwErr(u);
    if (bad) {
      this.error.set(bad);
      return;
    }
    if (!u.password) delete u.password;
    if (u.role !== 'department_head') u.department = undefined;
    this.done(this.api.saveUser(u), u._id ? 'User updated.' : 'User added.', () => this.user.set(null));
  }

  saveDept() {
    const d = this.dept();
    this.done(this.api.saveDepartment(d), d._id ? 'Department updated.' : 'Department added.', () => this.dept.set(null));
  }

  removeDept(d: any) {
    if (!confirm(`Delete ${d.name}? This only works if it has no budgets or users.`)) return;
    this.done(this.api.deleteDepartment(d._id), 'Department deleted.', () => {});
  }

  private done(obs: any, msg: string, after: () => void) {
    this.busy.set(true);
    this.error.set('');
    obs.subscribe({
      next: () => {
        this.message.set(msg);
        after();
        this.busy.set(false);
        this.reload();
      },
      error: (e: any) => {
        this.error.set(errorMessage(e));
        this.busy.set(false);
      },
    });
  }
}