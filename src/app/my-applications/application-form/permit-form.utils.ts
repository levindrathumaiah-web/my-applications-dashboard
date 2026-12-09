import { GovError, PermitConfig, PermitFieldRule } from './permit-form.config';

export interface ApplicantFormModel {
  firstName: string;
  lastName: string;
  nicOrPassport: string;
  email: string;
  phoneNumber: string;
  address: string;
  isCompany: boolean | null;
  companyName: string;
  brn: string;
}

export interface StepProgress {
  completed: number;
  total: number;
  percent: number;
  isComplete: boolean;
}

export interface UniversalProgress {
  completedUnits: number;
  totalUnits: number;
  percent: number;
}

function toNumeric(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(num) ? num : null;
}

export function isPermitRuleValid(model: Record<string, any>, rule: PermitFieldRule): boolean {
  const val = model[rule.prop];
  switch (rule.rule) {
    case 'boolean':
      return true;
    case 'text':
      return typeof val === 'string' && val.trim().length > 0;
    case 'positive': {
      const num = toNumeric(val);
      return num !== null && num > 0;
    }
    case 'min1': {
      const num = toNumeric(val);
      return num !== null && num >= 1;
    }
    case 'min0': {
      const num = toNumeric(val);
      return num !== null && num >= 0;
    }
    case 'date':
      return typeof val === 'string' ? val.trim().length > 0 : !!val;
  }
}

export function validateApplicantFields(form: ApplicantFormModel): GovError[] {
  const list: GovError[] = [];
  if (!form.firstName.trim())
    list.push({ fieldId: 'firstName', message: 'Enter the applicant first name' });
  if (!form.lastName.trim())
    list.push({ fieldId: 'lastName', message: 'Enter the applicant last name' });
  if (!form.nicOrPassport.trim())
    list.push({ fieldId: 'nicOrPassport', message: 'Enter the NIC or passport number' });
  if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()))
    list.push({ fieldId: 'applicantEmail', message: 'Enter a valid email address' });
  if (!form.phoneNumber.trim())
    list.push({ fieldId: 'applicantPhone', message: 'Enter a contact phone number' });
  if (!form.address.trim())
    list.push({ fieldId: 'applicantAddress', message: 'Enter the correspondence address' });
  return list;
}

export function validateCompanyFields(form: ApplicantFormModel): GovError[] {
  if (form.isCompany === null) {
    return [
      {
        fieldId: 'isCompanyYes',
        message: 'Select whether you are applying on behalf of a registered company',
      },
    ];
  }
  if (!form.isCompany) return [];

  const errs: GovError[] = [];
  if (!form.companyName.trim()) {
    errs.push({ fieldId: 'companyName', message: 'Enter the registered company name' });
  }
  if (!form.brn.trim()) {
    errs.push({ fieldId: 'brn', message: 'Enter the Business Registration Number (BRN)' });
  }
  return errs;
}

export function buildApplicationPayload(params: {
  userId: number;
  applicantId: number | null;
  applicantForm: ApplicantFormModel;
  selectedPermitId: number;
  selectedTransactionTypeId: number | null;
  defaultTransactionTypeId?: number | null;
  targetStatus: 'Draft' | 'Submitted';
  cfg?: PermitConfig;
  detailModel?: Record<string, any>;
  includeDetails: boolean;
}): any {
  const {
    userId,
    applicantId,
    applicantForm,
    selectedPermitId,
    selectedTransactionTypeId,
    defaultTransactionTypeId,
    targetStatus,
    cfg,
    detailModel,
    includeDetails,
  } = params;

  const companyName = applicantForm.companyName.trim();
  const brn = applicantForm.brn.trim();
  const hasCompleteCompany = applicantForm.isCompany && !!companyName && !!brn;
  const txId = selectedTransactionTypeId ?? defaultTransactionTypeId ?? 1;

  return {
    applicant: {
      ...(applicantId ? { applicantId } : {}),
      firstName: applicantForm.firstName.trim() || 'Draft',
      lastName: applicantForm.lastName.trim() || 'Applicant',
      nicOrPassport: applicantForm.nicOrPassport.trim() || 'PENDING',
      email: applicantForm.email.trim() || 'draft@pending.mu',
      phoneNumber: applicantForm.phoneNumber.trim() || '00000000',
      address: applicantForm.address.trim() || 'Pending address',
      user: { userId },
      company: hasCompleteCompany ? { companyName, brn } : null,
    },
    permit: { permitId: Number(selectedPermitId) },
    transactionType: { transactionTypeId: Number(txId) },
    status: { statusName: targetStatus },
    ...(includeDetails && cfg && detailModel ? { [cfg.detailKey]: detailModel } : {}),
  };
}

export function calculateUniversalProgress(params: {
  selectedPermitId: number | null;
  selectedTransactionTypeId: number | null;
  stepProgressList: StepProgress[];
}): UniversalProgress {
  const completedUnits = params.stepProgressList.reduce((acc, s) => acc + s.completed, 0);
  const totalUnits = params.stepProgressList.reduce((acc, s) => acc + s.total, 0);
  const percent = totalUnits > 0 ? Math.round((completedUnits / totalUnits) * 100) : 0;

  return {
    completedUnits,
    totalUnits,
    percent,
  };
}
