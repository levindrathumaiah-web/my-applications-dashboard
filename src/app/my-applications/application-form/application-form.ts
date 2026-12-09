import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, Subscription, catchError, concatMap, debounceTime, tap } from 'rxjs';
import { ApplicationService } from '../../services/application';
import { AuthService } from '../../services/auth';
import {
  APPLICANT_DOC_INFO,
  COMPANY_DOC_INFO,
  DetailKey,
  GovError,
  PERMIT_CONFIGS,
  PermitConfig,
  PermitDocumentStep,
  StepStatus,
} from './permit-form.config';
import {
  ApplicantFormModel,
  StepProgress,
  UniversalProgress,
  buildApplicationPayload,
  calculateUniversalProgress,
  isPermitRuleValid,
  validateApplicantFields,
  validateCompanyFields,
} from './permit-form.utils';

export interface SidebarDocStep {
  index: number;
  id: string;
  stepTitle: string;
  documentName: string;
  whereToLook: string;
  documents: string[];
  kind: 'applicant' | 'company' | 'permit-doc';
  permitDoc?: PermitDocumentStep;
}

@Component({
  selector: 'app-application-form',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './application-form.html',
  styleUrl: './application-form.css',
})
export class ApplicationForm implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private applicationService = inject(ApplicationService);
  private authService = inject(AuthService);

  // Setup phase (1 = Permit Type, 2 = Transaction Type, 'done' = Document Workspace)
  setupStep = signal<1 | 2 | 'done'>(1);
  activeDocIndex = signal<number>(0);

  permits = signal<any[]>([]);
  transactionTypes = signal<any[]>([]);
  saving = signal<boolean>(false);
  saveStatus = signal<'idle' | 'saving' | 'saved' | 'error'>('idle');
  lastSavedAt = signal<string>('');
  errors = signal<GovError[]>([]);

  editDraftId: number | null = null;
  applicantId: number | null = null;
  selectedPermitId: number | null = null;
  selectedTransactionTypeId: number | null = null;

  private isHydratingDraft = false;
  private autoSave$ = new Subject<void>();
  private autoSaveSub?: Subscription;

  applicantForm: ApplicantFormModel = {
    firstName: '',
    lastName: '',
    nicOrPassport: '',
    email: '',
    phoneNumber: '',
    address: '',
    isCompany: null,
    companyName: '',
    brn: '',
  };

  lcpDetails = {
    siteAddress: '',
    titleDeedNumber: '',
    landAreaSqm: null as number | null,
    proposedLandUse: '',
  };

  blupDetails = {
    siteAddress: '',
    localAuthority: '',
    developmentCategory: '',
    natureOfWorks: '',
    floorAreaSqm: null as number | null,
    numberOfFloors: null as number | null,
  };

  fspDetails = {
    buildingType: '',
    numberOfFloors: null as number | null,
    alarmSystemType: '',
    fireEngineerName: '',
  };

  fireDetails = {
    premisesAddress: '',
    occupancyLoad: null as number | null,
    extinguisherCount: null as number | null,
    emergencyExits: null as number | null,
    hasSprinklerSystem: false,
    lastInspectionDate: '',
  };

  occupationDetails = {
    blupReferenceNumber: '',
    completionDate: '',
    certifiedArchitectName: '',
    intendedOccupancyType: '',
  };

  ngOnInit(): void {
    this.applicationService.getPermits().subscribe((data) => {
      this.permits.set(data);
      const permitCode = this.route.snapshot.paramMap.get('permitCode');
      if (permitCode && !this.editDraftId) {
        const matched = data.find(
          (p: any) =>
            p.permitCode?.toLowerCase() === permitCode.toLowerCase() ||
            String(p.permitId) === permitCode,
        );
        if (matched) {
          this.selectedPermitId = matched.permitId;
          this.setupStep.set(2);
        }
      }
    });

    this.applicationService
      .getTransactionTypes()
      .subscribe((data) => this.transactionTypes.set(data));

    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      this.editDraftId = Number(idParam);
      this.loadDraftForEditing(this.editDraftId);
    }

    this.autoSaveSub = this.autoSave$
      .pipe(
        debounceTime(1200),
        tap(() => this.saveStatus.set('saving')),
        concatMap(() =>
          this.persistApplication('Draft').pipe(
            catchError((err) => {
              console.error('Auto-save error:', err);
              this.saveStatus.set('error');
              return EMPTY;
            }),
          ),
        ),
      )
      .subscribe((saved: any) => {
        if (saved?.applicationId) {
          if (!this.editDraftId) {
            this.editDraftId = saved.applicationId;
            window.history.replaceState(
              {},
              '',
              `/my-applications/drafts/${saved.applicationId}/edit`,
            );
          }
          if (saved.applicant?.applicantId) {
            this.applicantId = saved.applicant.applicantId;
          }
          const cfg = this.activePermitConfig;
          if (cfg && saved?.[cfg.detailKey]) {
            const nonNullSaved = Object.fromEntries(
              Object.entries(saved[cfg.detailKey]).filter(([, v]) => v !== null && v !== undefined),
            );
            Object.assign(this[cfg.detailKey], nonNullSaved);
          }
        }
        this.saveStatus.set('saved');
        this.lastSavedAt.set(
          new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        );
      });
  }

  ngOnDestroy(): void {
    this.autoSaveSub?.unsubscribe();
  }

  onFieldChange(): void {
    if (this.isHydratingDraft || this.saving()) return;
    const userId = this.authService.currentUser()?.userId;
    if (userId && this.selectedPermitId) {
      this.autoSave$.next();
    }
  }

  private loadDraftForEditing(id: number): void {
    const userId = this.authService.currentUser()?.userId;
    this.isHydratingDraft = true;

    this.applicationService.getApplications().subscribe({
      next: (apps) => {
        const draft = apps.find(
          (a) =>
            a.applicationId === id &&
            a.applicant?.user?.userId === userId &&
            a.status?.statusName === 'Draft',
        );

        if (!draft) {
          this.isHydratingDraft = false;
          this.router.navigate(['/my-applications/drafts']);
          return;
        }

        if (draft.applicant) {
          this.applicantId = draft.applicant.applicantId ?? null;
          this.applicantForm = {
            firstName:
              draft.applicant.firstName === 'Draft' ? '' : (draft.applicant.firstName ?? ''),
            lastName:
              draft.applicant.lastName === 'Applicant' ? '' : (draft.applicant.lastName ?? ''),
            nicOrPassport:
              draft.applicant.nicOrPassport === 'PENDING'
                ? ''
                : (draft.applicant.nicOrPassport ?? ''),
            email:
              draft.applicant.email === 'draft@pending.mu' ? '' : (draft.applicant.email ?? ''),
            phoneNumber:
              draft.applicant.phoneNumber === '00000000' ? '' : (draft.applicant.phoneNumber ?? ''),
            address:
              draft.applicant.address === 'Pending address' ? '' : (draft.applicant.address ?? ''),
            isCompany: draft.applicant.company ? true : draft.transactionType ? false : null,
            companyName: draft.applicant.company?.companyName ?? '',
            brn: draft.applicant.company?.brn ?? '',
          };
        }

        this.selectedPermitId = draft.permit?.permitId ?? null;
        this.selectedTransactionTypeId = draft.transactionType?.transactionTypeId ?? null;

        for (const key of [
          'lcpDetails',
          'blupDetails',
          'fspDetails',
          'fireDetails',
          'occupationDetails',
        ] as DetailKey[]) {
          if (draft[key]) {
            (this[key] as any) = { ...this[key], ...draft[key] };
          }
        }

        if (this.selectedPermitId && this.selectedTransactionTypeId) {
          this.setupStep.set('done');
          const steps = this.documentSteps;
          const nextIdx = steps.findIndex((s) => this.getDocStepStatus(s) !== 'complete');
          this.activeDocIndex.set(nextIdx >= 0 ? nextIdx : 0);
        } else if (this.selectedPermitId) {
          this.setupStep.set(2);
        } else {
          this.setupStep.set(1);
        }

        setTimeout(() => (this.isHydratingDraft = false), 0);
      },
      error: () => {
        this.isHydratingDraft = false;
      },
    });
  }

  get selectedPermit(): any {
    return this.permits().find((p) => p.permitId === Number(this.selectedPermitId));
  }

  get selectedTransactionType(): any {
    return this.transactionTypes().find(
      (t) => t.transactionTypeId === Number(this.selectedTransactionTypeId),
    );
  }

  private get activePermitConfig(): PermitConfig | undefined {
    return PERMIT_CONFIGS[this.selectedPermit?.permitName];
  }

  get activeDetailModel(): Record<string, any> {
    const key = this.activePermitConfig?.detailKey;
    return key ? (this[key] as Record<string, any>) : {};
  }

  get permitThemeClass(): string {
    return this.activePermitConfig?.themeClass ?? 'permit-theme-default';
  }

  get documentSteps(): SidebarDocStep[] {
    const base: SidebarDocStep[] = [
      {
        index: 0,
        id: 'doc-applicant-nic',
        stepTitle: APPLICANT_DOC_INFO.stepTitle,
        documentName: APPLICANT_DOC_INFO.documentName,
        whereToLook: APPLICANT_DOC_INFO.whereToLook,
        documents: APPLICANT_DOC_INFO.documents,
        kind: 'applicant',
      },
      {
        index: 1,
        id: 'doc-company-brn',
        stepTitle: COMPANY_DOC_INFO.stepTitle,
        documentName: COMPANY_DOC_INFO.documentName,
        whereToLook: COMPANY_DOC_INFO.whereToLook,
        documents: COMPANY_DOC_INFO.documents,
        kind: 'company',
      },
    ];

    const permitDocs = (this.activePermitConfig?.documentSteps ?? []).map((doc, idx) => ({
      index: idx + 2,
      id: doc.id,
      stepTitle: doc.stepTitle,
      documentName: doc.documentName,
      whereToLook: doc.whereToLook,
      documents: doc.documents,
      kind: 'permit-doc' as const,
      permitDoc: doc,
    }));

    return [...base, ...permitDocs];
  }

  get currentDocStep(): SidebarDocStep {
    const steps = this.documentSteps;
    const safeIndex = Math.min(this.activeDocIndex(), Math.max(steps.length - 1, 0));
    return steps[safeIndex];
  }

  get universalProgress(): UniversalProgress {
    return calculateUniversalProgress({
      selectedPermitId: this.selectedPermitId,
      selectedTransactionTypeId: this.selectedTransactionTypeId,
      stepProgressList: this.documentSteps.map((s) => this.getDocStepProgress(s)),
    });
  }

  get isAllPermitDetailsComplete(): boolean {
    const cfg = this.activePermitConfig;
    if (!cfg) return false;
    const model = this[cfg.detailKey] as Record<string, any>;
    return cfg.documentSteps.every((doc) =>
      doc.fields.every((rule) => isPermitRuleValid(model, rule)),
    );
  }

  hasError(fieldId: string): string | undefined {
    return this.errors().find((e) => e.fieldId === fieldId)?.message;
  }

  private focusErrorSummary(): void {
    setTimeout(() => {
      const el = document.querySelector<HTMLElement>('.gov-error-summary');
      el?.focus();
    }, 0);
  }

  // PHASE 1A: Permit selection -> Setup Step 2
  submitSetupPermit(): void {
    if (!this.selectedPermitId) {
      this.errors.set([
        { fieldId: 'permit-0', message: 'Select the type of permit you want to apply for' },
      ]);
      this.focusErrorSummary();
      return;
    }
    this.errors.set([]);
    this.setupStep.set(2);
    this.onFieldChange();
  }

  // PHASE 1B: Transaction selection -> Document Workspace
  submitSetupTransaction(): void {
    if (!this.selectedTransactionTypeId) {
      this.errors.set([{ fieldId: 'tx-0', message: 'Select a transaction type to continue' }]);
      this.focusErrorSummary();
      return;
    }
    this.errors.set([]);
    this.setupStep.set('done');
    this.activeDocIndex.set(0);
    this.onFieldChange();
  }

  editSetupPhase(target: 1 | 2 = 1): void {
    this.errors.set([]);
    this.setupStep.set(target);
  }

  // PHASE 2: Step navigation & field-level progress
  goToDocStep(index: number): void {
    this.errors.set([]);
    this.activeDocIndex.set(index);
  }

  getDocStepProgress(step: SidebarDocStep): StepProgress {
    if (step.kind === 'applicant') {
      const fields = [
        this.applicantForm.firstName.trim(),
        this.applicantForm.lastName.trim(),
        this.applicantForm.nicOrPassport.trim(),
        this.applicantForm.email.trim(),
        this.applicantForm.phoneNumber.trim(),
        this.applicantForm.address.trim(),
      ];
      const completed = fields.filter(Boolean).length;
      const total = fields.length;
      return {
        completed,
        total,
        percent: Math.round((completed / total) * 100),
        isComplete: completed === total,
      };
    }

    if (step.kind === 'company') {
      if (this.applicantForm.isCompany === null) {
        return { completed: 0, total: 1, percent: 0, isComplete: false };
      }
      if (this.applicantForm.isCompany === false) {
        return { completed: 1, total: 1, percent: 100, isComplete: true };
      }
      const completed =
        1 +
        (this.applicantForm.companyName.trim() ? 1 : 0) +
        (this.applicantForm.brn.trim() ? 1 : 0);
      const total = 3;
      return {
        completed,
        total,
        percent: Math.round((completed / total) * 100),
        isComplete: completed === total,
      };
    }

    const doc = step.permitDoc;
    if (!doc) return { completed: 0, total: 1, percent: 0, isComplete: false };

    const requiredRules = doc.fields.filter((r) => r.rule !== 'boolean');
    const model = this.activeDetailModel;
    const total = Math.max(requiredRules.length, 1);
    const completed = requiredRules.filter((r) => isPermitRuleValid(model, r)).length;

    return {
      completed,
      total,
      percent: Math.round((completed / total) * 100),
      isComplete: completed === total,
    };
  }

  getDocStepStatus(step: SidebarDocStep): StepStatus {
    const prog = this.getDocStepProgress(step);
    if (prog.isComplete) return 'complete';
    return prog.completed > 0 ? 'partial' : 'empty';
  }

  getDocStepValue(step: SidebarDocStep): string {
    if (step.kind === 'applicant') {
      return (
        `${this.applicantForm.firstName.trim()} ${this.applicantForm.lastName.trim()}`.trim() ||
        'Not entered'
      );
    }
    if (step.kind === 'company') {
      if (this.applicantForm.isCompany === null) return 'Not selected';
      if (this.applicantForm.isCompany === false) return 'Individual (No)';
      const name = this.applicantForm.companyName.trim();
      const brn = this.applicantForm.brn.trim();
      return name && brn ? `${name} (${brn})` : name || brn || 'Company details pending';
    }

    const status = this.getDocStepStatus(step);
    return status === 'complete'
      ? 'Completed'
      : status === 'partial'
        ? 'In progress'
        : 'Not entered';
  }

  private validateAllDocSteps(): { stepIndex: number; errors: GovError[] } | null {
    for (const step of this.documentSteps) {
      let stepErrors: GovError[] = [];

      if (step.kind === 'applicant') {
        stepErrors = validateApplicantFields(this.applicantForm);
      } else if (step.kind === 'company') {
        stepErrors = validateCompanyFields(this.applicantForm);
      } else if (step.permitDoc) {
        const model = this.activeDetailModel;
        stepErrors = step.permitDoc.fields
          .filter((rule) => !isPermitRuleValid(model, rule))
          .map((rule) => ({ fieldId: rule.fieldId, message: rule.message }));
      }

      if (stepErrors.length > 0) {
        return { stepIndex: step.index, errors: stepErrors };
      }
    }

    return null;
  }

  submitCurrentDocStep(): void {
    this.errors.set([]);

    const nextIdx = this.activeDocIndex() + 1;
    if (nextIdx < this.documentSteps.length) {
      this.activeDocIndex.set(nextIdx);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  private hasAnyPermitDetailValue(model?: Record<string, any>): boolean {
    if (!model) return false;
    return Object.entries(model).some(([key, val]) => {
      if (key.endsWith('Id') || key === 'application' || key === 'applicationId') return false;
      if (typeof val === 'boolean') return val === true;
      return val !== null && val !== undefined && String(val).trim() !== '';
    });
  }

  private persistApplication(targetStatus: 'Draft' | 'Submitted') {
    const userId = this.authService.currentUser()!.userId;
    const cfg = this.activePermitConfig;
    const detailModel = cfg ? (this[cfg.detailKey] as Record<string, any>) : undefined;
    const includeDetails =
      !!cfg && (targetStatus === 'Submitted' || this.hasAnyPermitDetailValue(detailModel));

    const payload = buildApplicationPayload({
      userId,
      applicantId: this.applicantId,
      applicantForm: this.applicantForm,
      selectedPermitId: Number(this.selectedPermitId),
      selectedTransactionTypeId: this.selectedTransactionTypeId
        ? Number(this.selectedTransactionTypeId)
        : null,
      defaultTransactionTypeId: this.transactionTypes()[0]?.transactionTypeId ?? 1,
      targetStatus,
      cfg,
      detailModel,
      includeDetails,
    });

    return this.editDraftId
      ? this.applicationService.updateApplication(this.editDraftId, payload)
      : this.applicationService.createApplication(payload);
  }

  saveApplication(targetStatus: 'Draft' | 'Submitted'): void {
    const userId = this.authService.currentUser()?.userId;
    if (!userId || !this.selectedPermitId) {
      this.setupStep.set(1);
      this.errors.set([{ fieldId: 'permit-0', message: 'Select a permit type before saving.' }]);
      this.focusErrorSummary();
      return;
    }

    this.autoSaveSub?.unsubscribe();
    this.errors.set([]);
    this.saving.set(true);

    this.persistApplication('Draft').subscribe({
      next: (saved: any) => {
        this.saving.set(false);
        const savedId = saved?.applicationId || saved?.id || this.editDraftId;

        if (targetStatus === 'Submitted' && savedId) {
          this.router.navigate(['/my-applications/applications', savedId], {
            queryParams: { review: 'true' },
          });
        } else {
          this.router.navigate(['/my-applications/drafts']);
        }
      },
      error: (err: any) => {
        console.error('Manual save/review failed:', err);
        this.saving.set(false);
        this.errors.set([
          { fieldId: 'permit-0', message: 'Could not save application. Please try again.' },
        ]);
      },
    });
  }
}
