import { Signal, computed, signal } from '@angular/core';

export const PERMIT_TYPES = [
  'Land Conversion Permit',
  'Building and Land Use Permit',
  'Fire Safety Plan',
  'Fire Certificate',
  'Occupation Certificate',
];

export const TRANSACTION_TYPES = ['New', 'Renewal', 'Amendment'];

export type DateRangePreset = 'all' | 'today' | 'last7' | 'last30' | 'thisYear' | 'custom';

export const DATE_RANGE_OPTIONS: { value: DateRangePreset; label: string }[] = [
  { value: 'all', label: 'All Dates' },
  { value: 'today', label: 'Today' },
  { value: 'last7', label: 'Last 7 Days' },
  { value: 'last30', label: 'Last 30 Days' },
  { value: 'thisYear', label: 'This Year' },
  { value: 'custom', label: 'Specific Date...' },
];

export type FilterFacet = 'appNo' | 'applicant' | 'status' | 'permit' | 'transaction' | 'date';

export const getApplicantFullName = (app: any): string =>
  `${app.applicant?.firstName ?? ''} ${app.applicant?.lastName ?? ''}`.trim();

const parseLocalDate = (rawDate: string | Date | null | undefined): Date | null => {
  if (!rawDate) return null;

  if (typeof rawDate === 'string') {
    const isoDateOnly = rawDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoDateOnly) {
      return new Date(Number(isoDateOnly[1]), Number(isoDateOnly[2]) - 1, Number(isoDateOnly[3]));
    }
  }

  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
};

const toIsoDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const matchesDatePreset = (
  rawDate: string | Date | null | undefined,
  preset: DateRangePreset,
  customDate: string,
): boolean => {
  if (preset === 'all') return true;

  const itemDate = parseLocalDate(rawDate);
  if (!itemDate) return false;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const itemTime = itemDate.getTime();
  const oneDayMs = 86_400_000;

  switch (preset) {
    case 'today':
      return itemTime === startOfToday;
    case 'last7':
      return itemTime >= startOfToday - 6 * oneDayMs;
    case 'last30':
      return itemTime >= startOfToday - 29 * oneDayMs;
    case 'thisYear':
      return itemDate.getFullYear() === now.getFullYear();
    case 'custom': {
      const target = parseLocalDate(customDate);
      return !target || itemTime === target.getTime();
    }
  }
};

export function createApplicationFilters(applications: Signal<any[]>, includeStatusFilter = false) {
  const searchAppNo = signal('');
  const searchApplicant = signal('');
  const selectedStatus = signal('All');
  const selectedPermit = signal('All');
  const selectedTransaction = signal('All');
  const selectedDateRange = signal<DateRangePreset>('all');
  const customDate = signal('');

  const filterExcluding = (exclude?: FilterFacet): any[] => {
    const appNoQ = searchAppNo().trim().toLowerCase();
    const applicantQ = searchApplicant().trim().toLowerCase();
    const statusF = selectedStatus().toLowerCase();
    const permitF = selectedPermit().toLowerCase();
    const txF = selectedTransaction().toLowerCase();
    const dateRangeF = selectedDateRange();
    const customDateF = customDate();

    return applications().filter((app) => {
      if (
        exclude !== 'appNo' &&
        appNoQ &&
        !(app.applicationNo ?? '').toLowerCase().includes(appNoQ)
      ) {
        return false;
      }
      if (
        exclude !== 'applicant' &&
        applicantQ &&
        !getApplicantFullName(app).toLowerCase().includes(applicantQ)
      ) {
        return false;
      }
      if (
        exclude !== 'status' &&
        includeStatusFilter &&
        statusF !== 'all' &&
        app.status?.statusName?.toLowerCase() !== statusF
      ) {
        return false;
      }
      if (
        exclude !== 'permit' &&
        permitF !== 'all' &&
        app.permit?.permitName?.toLowerCase() !== permitF
      ) {
        return false;
      }
      if (
        exclude !== 'transaction' &&
        txF !== 'all' &&
        app.transactionType?.transactionType?.toLowerCase() !== txF
      ) {
        return false;
      }
      if (exclude !== 'date') {
        const rawDate = app.createdDate ?? app.submittedAt ?? app.updatedAt ?? app.createdAt;
        if (!matchesDatePreset(rawDate, dateRangeF, customDateF)) return false;
      }

      return true;
    });
  };

  const availableAppNos = computed(() =>
    Array.from(
      new Set(
        filterExcluding('appNo')
          .map((a) => a.applicationNo)
          .filter((no): no is string => !!no),
      ),
    ).sort(),
  );

  const availableApplicantNames = computed(() =>
    Array.from(
      new Set(
        filterExcluding('applicant')
          .map(getApplicantFullName)
          .filter((name) => name.length > 0),
      ),
    ).sort(),
  );

  const availableStatuses = computed(() => {
    const present = new Set(
      filterExcluding('status')
        .map((a) => a.status?.statusName)
        .filter((s): s is string => !!s),
    );
    const current = selectedStatus();
    if (current !== 'All') present.add(current);

    const canonicalOrder = ['Submitted', 'Under Review', 'Approved', 'Rejected'];
    return Array.from(present).sort((a, b) => {
      const ia = canonicalOrder.indexOf(a);
      const ib = canonicalOrder.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  });

  const availablePermits = computed(() => {
    const present = new Set(
      filterExcluding('permit')
        .map((a) => a.permit?.permitName)
        .filter((p): p is string => !!p),
    );
    const current = selectedPermit();
    if (current !== 'All') present.add(current);

    return PERMIT_TYPES.filter((p) => present.has(p)).concat(
      Array.from(present).filter((p) => !PERMIT_TYPES.includes(p)),
    );
  });

  const availableTransactions = computed(() => {
    const present = new Set(
      filterExcluding('transaction')
        .map((a) => a.transactionType?.transactionType)
        .filter((t): t is string => !!t),
    );
    const current = selectedTransaction();
    if (current !== 'All') present.add(current);

    return TRANSACTION_TYPES.filter((t) => present.has(t)).concat(
      Array.from(present).filter((t) => !TRANSACTION_TYPES.includes(t)),
    );
  });

  const availableDates = computed(() =>
    Array.from(
      new Set(
        filterExcluding('date')
          .map((a) => parseLocalDate(a.createdDate ?? a.submittedAt ?? a.updatedAt ?? a.createdAt))
          .filter((d): d is Date => d !== null)
          .map(toIsoDateKey),
      ),
    )
      .sort()
      .reverse(),
  );

  const availableDateRanges = computed(() => {
    const matchingItems = filterExcluding('date');
    const current = selectedDateRange();

    return DATE_RANGE_OPTIONS.filter((opt) => {
      if (opt.value === 'all' || opt.value === 'custom' || opt.value === current) return true;
      return matchingItems.some((a) => {
        const rawDate = a.createdDate ?? a.submittedAt ?? a.updatedAt ?? a.createdAt;
        return matchesDatePreset(rawDate, opt.value, '');
      });
    });
  });

  const filtered = computed(() => filterExcluding());

  const clearFilters = () => {
    searchAppNo.set('');
    searchApplicant.set('');
    selectedStatus.set('All');
    selectedPermit.set('All');
    selectedTransaction.set('All');
    selectedDateRange.set('all');
    customDate.set('');
  };

  return {
    searchAppNo,
    searchApplicant,
    selectedStatus,
    selectedPermit,
    selectedTransaction,
    selectedDateRange,
    customDate,
    availableAppNos,
    availableApplicantNames,
    availableStatuses,
    availablePermits,
    availableTransactions,
    availableDates,
    availableDateRanges,
    filtered,
    clearFilters,
  };
}
