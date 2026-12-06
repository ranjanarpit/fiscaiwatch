import { Component, inject, signal, effect } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { Auth, ROLE_LABEL } from './core/auth';
import { Api } from './core/api';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
})
export class App {
  auth = inject(Auth);
  private api = inject(Api);
  roleLabel = ROLE_LABEL;
  openAlerts = signal(0);

  constructor() {
    effect(() => {
      if (this.auth.user() && !this.auth.has('owner')) {
        this.api.alerts({ status: 'open', limit: 1 }).subscribe({ next: (r) => this.openAlerts.set(r.total), error: () => {} });
      } else {
        this.openAlerts.set(0);
      }
    });
  }
}
