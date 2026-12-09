import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class ApplicationService {
  private http = inject(HttpClient);
  private readonly baseUrl = 'http://localhost:8080';
  private readonly apiUrl = `${this.baseUrl}/applications`;
  // Cache static lookup tables in memory for the session
  private permits$?: Observable<any[]>;
  private transactionTypes$?: Observable<any[]>;

  getApplications(): Observable<any[]> {
    return this.http.get<any[]>(this.apiUrl);
  }

  getPermits(): Observable<any[]> {
    return (this.permits$ ??= this.http.get<any[]>(`${this.apiUrl}/permits`).pipe(shareReplay(1)));
  }

  getTransactionTypes(): Observable<any[]> {
    return (this.transactionTypes$ ??= this.http
      .get<any[]>(`${this.apiUrl}/transaction-types`)
      .pipe(shareReplay(1)));
  }

  createApplication(payload: any): Observable<any> {
    return this.http.post<any>(this.apiUrl, payload);
  }

  updateApplication(id: number, payload: any): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/${id}`, payload);
  }

  deleteApplication(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  getApplicantsByUser(userId: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/applicants/user/${userId}`);
  }

  updateApplicationStatus(applicationId: number, statusName: string): Observable<any> {
    return this.http.patch(`${this.apiUrl}/${applicationId}/status`, { statusName });
  }
}
