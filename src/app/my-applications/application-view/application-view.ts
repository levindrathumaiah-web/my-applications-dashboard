import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApplicationService } from '../../services/application';
import {
  DetailKey,
  GovError,
  PERMIT_CONFIGS,
  PermitFieldRule,
} from '../application-form/permit-form.config';
import {
  isPermitRuleValid,
  validateApplicantFields,
  validateCompanyFields,
} from '../application-form/permit-form.utils';

const DRAFT_PLACEHOLDERS: Record<string, string> = {
  firstName: 'Draft',
  lastName: 'Applicant',
  nicOrPassport: 'PENDING',
  email: 'draft@pending.mu',
  phoneNumber: '00000000',
  address: 'Pending address',
};

@Component({
  selector: 'app-application-view',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './application-view.html',
  styleUrl: './application-view.css',
})
export class ApplicationView implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private applicationService = inject(ApplicationService);

  application = signal<any | null>(null);
  notFound = signal(false);
  reviewMode = signal(false);
  saving = signal(false);
  submitting = signal(false);
  saveSuccess = signal(false);
  validationErrors = signal<GovError[]>([]);

  // Delete modal state
  showDeleteModal = signal(false);
  deleting = signal(false);
  deleteReady = signal(false);
  countdown = signal(5);
  private countdownTimer?: ReturnType<typeof setInterval>;

  isEditable = computed(() => {
    const app = this.application();
    if (!app) return false;
    return this.reviewMode() || app.status?.statusName === 'Draft';
  });

  canDelete = computed(() => {
    const status = this.application()?.status?.statusName?.trim();
    return status === 'Submitted' || status === 'Draft';
  });

  editForm = {
    firstName: '',
    lastName: '',
    nicOrPassport: '',
    phoneNumber: '',
    email: '',
    companyName: '',
    brn: '',
    address: '',
  };

  permitDetailsModel: Record<string, any> = {};

  permitSection = computed(() => {
    const app = this.application();
    if (!app) return null;

    const cfg = PERMIT_CONFIGS[app.permit?.permitName];
    if (!cfg) return null;

    const fields: PermitFieldRule[] = cfg.documentSteps.flatMap((doc) => doc.fields);

    return {
      title: `2. ${app.permit?.permitName || 'Permit'} Details`,
      detailKey: cfg.detailKey as DetailKey,
      fields,
    };
  });

  ngOnInit(): void {
    this.reviewMode.set(this.route.snapshot.queryParamMap.get('review') === 'true');
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!id) {
      this.notFound.set(true);
      return;
    }

    this.applicationService.getApplications().subscribe({
      next: (apps: any[]) => {
        const app = apps.find((a) => (a.applicationId || a.id) === id);
        if (!app) {
          this.notFound.set(true);
          return;
        }
        this.application.set(app);
        this.hydrateEditForm(app);
      },
      error: () => this.notFound.set(true),
    });
  }

  ngOnDestroy(): void {
    if (this.countdownTimer) clearInterval(this.countdownTimer);
  }

  private cleanPlaceholder(field: string, value: unknown): string {
    const str = typeof value === 'string' ? value.trim() : '';
    return str === DRAFT_PLACEHOLDERS[field] ? '' : str;
  }

  private hydrateEditForm(app: any): void {
    this.editForm = {
      firstName: this.cleanPlaceholder('firstName', app.applicant?.firstName),
      lastName: this.cleanPlaceholder('lastName', app.applicant?.lastName),
      nicOrPassport: this.cleanPlaceholder('nicOrPassport', app.applicant?.nicOrPassport),
      phoneNumber: this.cleanPlaceholder('phoneNumber', app.applicant?.phoneNumber),
      email: this.cleanPlaceholder('email', app.applicant?.email),
      companyName: app.applicant?.company?.companyName ?? '',
      brn: app.applicant?.company?.brn ?? '',
      address: this.cleanPlaceholder('address', app.applicant?.address),
    };

    const cfg = PERMIT_CONFIGS[app.permit?.permitName];
    if (cfg) {
      const existing = app[cfg.detailKey] && typeof app[cfg.detailKey] === 'object'
          ? app[cfg.detailKey]
          : {};
      const hydrated: Record<string, any> = { ...existing };

      for (const doc of cfg.documentSteps) {
        for (const field of doc.fields) {
          if (hydrated[field.prop] === undefined) {
            hydrated[field.prop] = field.inputType === 'checkbox' ? false : null;
          }
        }
      }
      this.permitDetailsModel = hydrated;
    } else {
      this.permitDetailsModel = {};
    }
  }

  hasFieldError(fieldId: string): string | undefined {
    return this.validationErrors().find((e) => e.fieldId === fieldId)?.message;
  }

  private validateReviewForm(): GovError[] {
    const app = this.application();
    const isCompany = !!(this.editForm.companyName.trim() || this.editForm.brn.trim());

    const applicantModel = {
      ...this.editForm,
      isCompany,
    };

    const errors: GovError[] = [
      ...validateApplicantFields(applicantModel),
      ...validateCompanyFields(applicantModel),
    ];

    if (!app?.transactionType?.transactionTypeId) {
      errors.push({
        fieldId: 'transactionType',
        message: 'Select a transaction type in the step form before submitting',
      });
    }

    const section = this.permitSection();
    if (section) {
      for (const rule of section.fields) {
        if (!isPermitRuleValid(this.permitDetailsModel, rule)) {
          errors.push({ fieldId: rule.fieldId, message: rule.message });
        }
      }
    }

    return errors;
  }

  private buildUpdatedPayload(targetStatus?: string): any {
    const app = this.application();
    const isDraftSave = targetStatus !== 'Submitted';
    const hasCompany = !!this.editForm.companyName.trim() && !!this.editForm.brn.trim();
    const section = this.permitSection();
    const isPermitComplete =
        !!section && section.fields.every((rule) => isPermitRuleValid(this.permitDetailsModel, rule));

    return {
      ...app,
      ...(targetStatus ? { status: { ...(app.status || {}), statusName: targetStatus } } : {}),
      ...(section && (!isDraftSave || isPermitComplete)
          ? { [section.detailKey]: { ...this.permitDetailsModel } }
          : {}),
      applicant: {
        ...(app.applicant || {}),
        firstName:
            this.editForm.firstName.trim() || (isDraftSave ? DRAFT_PLACEHOLDERS['firstName'] : ''),
        lastName:
            this.editForm.lastName.trim() || (isDraftSave ? DRAFT_PLACEHOLDERS['lastName'] : ''),
        nicOrPassport:
            this.editForm.nicOrPassport.trim() ||
            (isDraftSave ? DRAFT_PLACEHOLDERS['nicOrPassport'] : ''),
        phoneNumber:
            this.editForm.phoneNumber.trim() ||
            (isDraftSave ? DRAFT_PLACEHOLDERS['phoneNumber'] : ''),
        email: this.editForm.email.trim() || (isDraftSave ? DRAFT_PLACEHOLDERS['email'] : ''),
        address:
            this.editForm.address.trim() || (isDraftSave ? DRAFT_PLACEHOLDERS['address'] : ''),
        company: hasCompany
            ? {
              ...(app.applicant?.company || {}),
              companyName: this.editForm.companyName.trim(),
              brn: this.editForm.brn.trim(),
            }
            : null,
      },
    };
  }

  saveChanges(): void {
    const app = this.application();
    const id = app?.applicationId || app?.id;
    if (!id || !this.isEditable()) return;

    this.validationErrors.set([]);
    this.saving.set(true);
    this.saveSuccess.set(false);
    const payload = this.buildUpdatedPayload('Draft');

    this.applicationService.updateApplication(id, payload).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.saveSuccess.set(true);
        const merged = updated ?? payload;
        this.application.set(merged);
        this.hydrateEditForm(merged);
        setTimeout(() => this.saveSuccess.set(false), 3000);
      },
      error: (err) => {
        console.error('Failed to save changes:', err);
        this.saving.set(false);
      },
    });
  }

  submitApplication(): void {
    const app = this.application();
    const id = app?.applicationId || app?.id;
    if (!id || !this.isEditable()) return;

    const errors = this.validateReviewForm();
    this.validationErrors.set(errors);
    if (errors.length > 0) {
      setTimeout(() => {
        document.getElementById('review-error-summary')?.focus();
      }, 0);
      return;
    }

    this.submitting.set(true);
    const payload = this.buildUpdatedPayload('Submitted');

    this.applicationService.updateApplication(id, payload).subscribe({
      next: () => {
        this.submitting.set(false);
        this.router.navigate(['/my-applications/applications']);
      },
      error: (err) => {
        console.error('Failed to submit application:', err);
        this.submitting.set(false);
      },
    });
  }

  openDeleteModal(): void {
    this.showDeleteModal.set(true);
    this.deleteReady.set(false);
    this.countdown.set(5);

    if (this.countdownTimer) clearInterval(this.countdownTimer);
    this.countdownTimer = setInterval(() => {
      const next = this.countdown() - 1;
      if (next <= 0) {
        this.countdown.set(0);
        this.deleteReady.set(true);
        clearInterval(this.countdownTimer);
      } else {
        this.countdown.set(next);
      }
    }, 1000);
  }

  closeDeleteModal(): void {
    if (this.deleting()) return;
    if (this.countdownTimer) clearInterval(this.countdownTimer);
    this.showDeleteModal.set(false);
  }

  confirmDelete(): void {
    const app = this.application();
    const id = app?.applicationId || app?.id;
    if (!id || !this.deleteReady()) return;

    this.deleting.set(true);
    this.applicationService.deleteApplication(id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.showDeleteModal.set(false);
        this.router.navigate(['/my-applications/applications']);
      },
      error: (err) => {
        console.error('Failed to delete draft:', err);
        this.deleting.set(false);
      },
    });
  }
}
