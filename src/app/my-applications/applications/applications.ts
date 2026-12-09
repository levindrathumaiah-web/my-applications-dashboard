import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApplicationService } from '../../services/application';
import { AuthService } from '../../services/auth';
import { DateRangePreset, createApplicationFilters } from '../shared/application-list.helpers';

@Component({
  selector: 'app-applications',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './applications.html',
  styleUrl: './applications.css',
})
export class Applications implements OnInit {
  private applicationService = inject(ApplicationService);
  private authService = inject(AuthService);

  applications = signal<any[]>([]);
  isAdmin = computed(() => this.authService.isAdmin());
  updatingId = signal<number | null>(null);

  // Kept for the inline admin status dropdown inside table rows
  readonly statuses = ['Submitted', 'Under Review', 'Approved', 'Rejected'];

  private filters = createApplicationFilters(this.applications, true);
  searchAppNo = this.filters.searchAppNo;
  searchApplicant = this.filters.searchApplicant;
  selectedStatus = this.filters.selectedStatus;
  selectedPermit = this.filters.selectedPermit;
  selectedTransaction = this.filters.selectedTransaction;
  availableAppNos = this.filters.availableAppNos;
  availableApplicantNames = this.filters.availableApplicantNames;
  availableStatuses = this.filters.availableStatuses;
  availablePermits = this.filters.availablePermits;
  availableTransactions = this.filters.availableTransactions;
  availableDates = this.filters.availableDates;
  readonly dateRangeOptions = this.filters.availableDateRanges;
  filteredApplications = this.filters.filtered;
  clearFilters = this.filters.clearFilters;
  readonly selectedDateRange = this.filters.selectedDateRange;
  readonly customDate = this.filters.customDate;

  ngOnInit(): void {
    const userId = this.authService.currentUser()?.userId;
    this.applicationService.getApplications().subscribe((data) => {
      const scoped = this.isAdmin()
        ? data
        : data.filter((app) => app.applicant?.user?.userId === userId);
      this.applications.set(
        scoped.filter((app) => app.status?.statusName?.toLowerCase() !== 'draft'),
      );
    });
  }

  onDateRangeChange(value: DateRangePreset, dateInput: HTMLInputElement): void {
    this.selectedDateRange.set(value);
    if (value !== 'custom') {
      this.customDate.set('');
      return;
    }
    setTimeout(() => {
      try {
        dateInput.showPicker();
      } catch {
        dateInput.focus();
      }
    });
  }

  changeStatus(app: any, newStatus: string): void {
    const id = app.applicationId || app.id;
    if (!id || !newStatus || app.status?.statusName === newStatus) return;

    this.updatingId.set(id);
    this.applicationService.updateApplicationStatus(id, newStatus).subscribe({
      next: (updatedApp) => {
        this.applications.update((list) =>
          list.map((item) =>
            (item.applicationId || item.id) === id
              ? { ...item, status: updatedApp.status ?? { ...item.status, statusName: newStatus } }
              : item,
          ),
        );
        this.updatingId.set(null);
      },
      error: () => {
        alert('Failed to update status. Please try again.');
        this.updatingId.set(null);
      },
    });
  }
}
