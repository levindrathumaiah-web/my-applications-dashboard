import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApplicationService } from '../../services/application';
import { AuthService } from '../../services/auth';
import {
  PERMIT_TYPES,
  TRANSACTION_TYPES,
  DATE_RANGE_OPTIONS,
  DateRangePreset,
  createApplicationFilters,
} from '../shared/application-list.helpers';

@Component({
  selector: 'app-drafts',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './drafts.html',
  styleUrl: './drafts.css',
})
export class Drafts implements OnInit {
  private applicationService = inject(ApplicationService);
  private authService = inject(AuthService);

  applications = signal<any[]>([]);
  permitTypes = PERMIT_TYPES;
  transactionTypes = TRANSACTION_TYPES;
  readonly dateRangeOptions = DATE_RANGE_OPTIONS;

  private filters = createApplicationFilters(this.applications, false);
  searchAppNo = this.filters.searchAppNo;
  searchApplicant = this.filters.searchApplicant;
  selectedPermit = this.filters.selectedPermit;
  selectedTransaction = this.filters.selectedTransaction;
  availableAppNos = this.filters.availableAppNos;
  availableApplicantNames = this.filters.availableApplicantNames;
  availableDates = this.filters.availableDates;
  filteredDrafts = this.filters.filtered;
  clearFilters = this.filters.clearFilters;
  readonly selectedDateRange = this.filters.selectedDateRange;
  readonly customDate = this.filters.customDate;

  draftToDelete = signal<any | null>(null);
  deleting = signal(false);

  ngOnInit(): void {
    const userId = this.authService.currentUser()?.userId;
    this.applicationService.getApplications().subscribe((data) => {
      this.applications.set(
        data.filter((app) => {
          const isDraft = app.status?.statusName?.trim().toLowerCase() === 'draft';
          const ownerId = app.applicant?.user?.userId ?? app.userId;
          return isDraft && (!userId || !ownerId || ownerId === userId);
        }),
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

  openDeleteModal(app: any): void {
    this.draftToDelete.set(app);
  }

  closeDeleteModal(): void {
    if (this.deleting()) return;
    this.draftToDelete.set(null);
  }

  confirmDeleteDraft(): void {
    const target = this.draftToDelete();
    const id = target?.applicationId || target?.id;
    if (!id) return;

    this.deleting.set(true);
    this.applicationService.deleteApplication(id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.draftToDelete.set(null);
        this.applications.update((list) => list.filter((d) => (d.applicationId || d.id) !== id));
      },
      error: (err) => {
        console.error('Failed to delete draft:', err);
        this.deleting.set(false);
      },
    });
  }
}
