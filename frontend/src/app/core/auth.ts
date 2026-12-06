import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpInterceptorFn } from '@angular/common/http';
import { Router, CanActivateFn } from '@angular/router';
import { retry, tap, throwError, timer } from 'rxjs';

export type Role = 'admin' | 'finance_officer' | 'department_head' | 'owner';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  department: { _id: string; name: string; code: string } | null;
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Admin',
  finance_officer: 'Finance Officer',
  department_head: 'Department Head',
  owner: 'Site owner',
};

/** Errors that mean "the server is not ready yet" rather than "wrong password". */
const isTransient = (e: any) =>
  e?.status === 0 || [502, 503, 504].includes(e?.status) || (e?.status === 500 && typeof e?.error?.message !== 'string');

const TOKEN_KEY = 'bm_token';
const USER_KEY = 'bm_user';

@Injectable({ providedIn: 'root' })
export class Auth {
  private http = inject(HttpClient);
  private router = inject(Router);

  readonly user = signal<SessionUser | null>(this.restore());
  readonly role = computed(() => this.user()?.role ?? null);

  /** "Remember this device" sessions live in localStorage; normal ones end when the tab closes. */
  private read(key: string): string | null {
    try {
      return localStorage.getItem(key) ?? sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private clearStorage() {
    for (const store of [localStorage, sessionStorage]) {
      try {
        store.removeItem(TOKEN_KEY);
        store.removeItem(USER_KEY);
      } catch {
        /* storage unavailable */
      }
    }
  }

  private restore(): SessionUser | null {
    try {
      return JSON.parse(this.read(USER_KEY) || 'null');
    } catch {
      return null;
    }
  }

  get token(): string | null {
    return this.read(TOKEN_KEY);
  }

  login(email: string, password: string, remember = false) {
    return this.http.post<{ token: string; user: SessionUser }>('/api/auth/login', { email, password, remember }).pipe(
      // The backend may still be starting (connecting to the database): wait and retry quietly.
      retry({ count: 6, delay: (err) => (isTransient(err) ? timer(1500) : throwError(() => err)) }),
      tap((res) => {
        this.clearStorage();
        try {
          const store = remember ? localStorage : sessionStorage;
          store.setItem(TOKEN_KEY, res.token);
          store.setItem(USER_KEY, JSON.stringify(res.user));
        } catch {
          /* storage unavailable: session lasts until reload */
        }
        this.user.set(res.user);
      })
    );
  }

  logout(redirect = true) {
    this.clearStorage();
    this.user.set(null);
    if (redirect) this.router.navigateByUrl('/login');
  }

  has(...roles: Role[]): boolean {
    const r = this.role();
    return !!r && roles.includes(r);
  }
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  const token = auth.token;
  const authed = token && req.url.startsWith('/api') ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(authed).pipe(
    tap({
      error: (e) => {
        if (e.status === 401 && !req.url.includes('/auth/login')) auth.logout();
      },
    })
  );
};

/** Route guard: must be signed in, and (optionally) hold one of the roles in route data. */
export const guard: CanActivateFn = (route) => {
  const auth = inject(Auth);
  const router = inject(Router);
  if (!auth.user()) return router.parseUrl('/login');
  const roles = route.data?.['roles'] as Role[] | undefined;
  if (auth.has('owner') && !roles?.includes('owner')) return router.parseUrl('/owner');
  if (roles && !auth.has(...roles)) return router.parseUrl('/');
  return true;
};