import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';

export interface RegisterPayload {
  firstName: string;
  lastName: string;
  gender: string;
  dateOfBirth: string;
  email: string;
  password: string;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private http = inject(HttpClient);
  private readonly apiUrl = 'http://localhost:8080/auth';
  private readonly STORAGE_KEY = 'currentUser';
  private readonly ADMIN_EMAIL = 'admin@edb.mu';

  currentUser = signal<any>(this.loadUser());
  isAdmin = computed(() => this.currentUser()?.email?.trim().toLowerCase() === this.ADMIN_EMAIL);

  login(credentials: { email: string; password: string }): Observable<any> {
    return this.http
      .post(`${this.apiUrl}/login`, credentials)
      .pipe(tap((user) => this.persistUser(user)));
  }

  register(payload: RegisterPayload): Observable<any> {
    return this.http
      .post(`${this.apiUrl}/register`, payload)
      .pipe(tap((user) => this.persistUser(user)));
  }

  logout(): void {
    localStorage.removeItem(this.STORAGE_KEY);
    this.currentUser.set(null);
  }

  private persistUser(user: any): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(user));
    this.currentUser.set(user);
  }

  private loadUser(): any {
    try {
      const saved = localStorage.getItem(this.STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      localStorage.removeItem(this.STORAGE_KEY);
      return null;
    }
  }
}
