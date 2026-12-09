export interface GovError {
  fieldId: string;
  message: string;
}

export type StepStatus = 'complete' | 'partial' | 'empty';

export type DetailKey =
  'lcpDetails' | 'blupDetails' | 'fspDetails' | 'fireDetails' | 'occupationDetails';

export interface PermitFieldRule {
  prop: string;
  fieldId: string;
  label: string;
  message: string;
  rule: 'text' | 'positive' | 'min1' | 'min0' | 'date' | 'boolean';
  inputType: 'text' | 'number' | 'date' | 'checkbox';
  step?: string;
  suffix?: string;
  hint?: string;
}

export interface PermitDocumentStep {
  id: string;
  stepTitle: string;
  documentName: string;
  whereToLook: string;
  documents: string[];
  fields: PermitFieldRule[];
}

export interface PermitConfig {
  themeClass: string;
  detailKey: DetailKey;
  documentSteps: PermitDocumentStep[];
}

export const PERMIT_CONFIGS: Record<string, PermitConfig> = {
  'Land Conversion Permit': {
    themeClass: 'permit-theme-lcp',
    detailKey: 'lcpDetails',
    documentSteps: [
      {
        id: 'lcp-title-deed',
        stepTitle: 'Title Deed Reference',
        documentName: 'Registered Title Deed',
        whereToLook:
          'Open your transcribed Title Deed to the registration stamp and property description section to copy the exact Transcription Volume/Number and total land extent.',
        documents: ['Registered Title Deed / Lease Agreement'],
        fields: [
          {
            prop: 'titleDeedNumber',
            fieldId: 'lcpTitleDeed',
            label: 'Title deed number',
            message: 'Enter the title deed number',
            rule: 'text',
            inputType: 'text',
            hint: 'e.g. TV 2024/1182 stamped on the cover page',
          },
          {
            prop: 'landAreaSqm',
            fieldId: 'lcpLandArea',
            label: 'Land area',
            message: 'Enter a valid land area in square metres',
            rule: 'positive',
            inputType: 'number',
            step: '0.01',
            suffix: 'sqm',
            hint: 'Total parcel area in m² as stated on the deed',
          },
        ],
      },
      {
        id: 'lcp-survey-plan',
        stepTitle: 'Site Location & Proposed Use',
        documentName: 'Site & Location Plan',
        whereToLook:
          'Refer to the title block on your Sworn Land Surveyor plan for the exact locality/road address, and state the intended zoning classification.',
        documents: [
          'Site Plan & Location Plan (1:2500 / 1:10000)',
          'Surveyor’s Pinning / Boundary Report',
        ],
        fields: [
          {
            prop: 'siteAddress',
            fieldId: 'lcpSiteAddress',
            label: 'Site address',
            message: 'Enter the site address',
            rule: 'text',
            inputType: 'text',
          },
          {
            prop: 'proposedLandUse',
            fieldId: 'lcpLandUse',
            label: 'Proposed land use',
            message: 'Enter the proposed land use',
            rule: 'text',
            inputType: 'text',
            hint: 'e.g. Residential, Commercial, Industrial, Mixed-Use',
          },
        ],
      },
    ],
  },

  'Building and Land Use Permit': {
    themeClass: 'permit-theme-blup',
    detailKey: 'blupDetails',
    documentSteps: [
      {
        id: 'blup-site-deed',
        stepTitle: 'Site & Local Authority',
        documentName: 'Title Deed & Location Plan',
        whereToLook:
          'Check your Title Deed and Cadastral Location Plan to confirm the exact plot address and the Municipal or District Council governing the parcel.',
        documents: ['Title Deed or Lease Agreement', 'Cadastral / Location Plan'],
        fields: [
          {
            prop: 'siteAddress',
            fieldId: 'blupSiteAddress',
            label: 'Site address',
            message: 'Enter the site address',
            rule: 'text',
            inputType: 'text',
          },
          {
            prop: 'localAuthority',
            fieldId: 'blupLocalAuth',
            label: 'Local authority',
            message: 'Enter the local authority',
            rule: 'text',
            inputType: 'text',
            hint: 'e.g. Municipal Council of Quatre Bornes / District Council of Moka',
          },
        ],
      },
      {
        id: 'blup-architect-plans',
        stepTitle: 'Building Dimensions & Scope',
        documentName: 'Architectural & Structural Plans',
        whereToLook:
          'Read the area schedule box and title block prepared by your Architect to copy the development category, nature of works, gross floor area across all levels, and storey count.',
        documents: [
          'Architectural & Structural Drawings',
          'Land Conversion Permit (if agricultural land)',
        ],
        fields: [
          {
            prop: 'developmentCategory',
            fieldId: 'blupDevCat',
            label: 'Development category',
            message: 'Enter the development category',
            rule: 'text',
            inputType: 'text',
            hint: 'e.g. Residential, Commercial, Industrial, Services',
          },
          {
            prop: 'natureOfWorks',
            fieldId: 'blupWorks',
            label: 'Nature of works',
            message: 'Enter the nature of works',
            rule: 'text',
            inputType: 'text',
            hint: 'e.g. New construction, Extension, Change of use',
          },
          {
            prop: 'floorAreaSqm',
            fieldId: 'blupFloorArea',
            label: 'Floor area',
            message: 'Enter a valid floor area in square metres',
            rule: 'positive',
            inputType: 'number',
            step: '0.01',
            suffix: 'sqm',
          },
          {
            prop: 'numberOfFloors',
            fieldId: 'blupFloors',
            label: 'Number of floors',
            message: 'Enter at least 1 floor',
            rule: 'min1',
            inputType: 'number',
          },
        ],
      },
    ],
  },

  'Fire Safety Plan': {
    themeClass: 'permit-theme-fsp',
    detailKey: 'fspDetails',
    documentSteps: [
      {
        id: 'fsp-building-plans',
        stepTitle: 'Building Classification & Levels',
        documentName: 'Architectural Floor Plans',
        whereToLook:
          'Check the building classification and section drawings on your architectural plans to enter the occupancy building type and total number of storeys.',
        documents: ['Fire Strategy & Evacuation Layout Plans'],
        fields: [
          {
            prop: 'buildingType',
            fieldId: 'fspBuildingType',
            label: 'Building type',
            message: 'Enter the building type',
            rule: 'text',
            inputType: 'text',
          },
          {
            prop: 'numberOfFloors',
            fieldId: 'fspFloors',
            label: 'Number of floors',
            message: 'Enter the number of floors',
            rule: 'min1',
            inputType: 'number',
          },
        ],
      },
      {
        id: 'fsp-engineering-spec',
        stepTitle: 'Fire Detection & Engineer Sign-off',
        documentName: 'Fire Engineering Specification',
        whereToLook:
          'Refer to the cover sheet and legend signed by your registered Fire Safety Engineer for the alarm/detection system specification and engineer credentials.',
        documents: [
          'Alarm & Detection System Specifications',
          'Registered Fire Engineer Declaration',
        ],
        fields: [
          {
            prop: 'alarmSystemType',
            fieldId: 'fspAlarm',
            label: 'Alarm system type',
            message: 'Enter the alarm system type',
            rule: 'text',
            inputType: 'text',
          },
          {
            prop: 'fireEngineerName',
            fieldId: 'fspEngineer',
            label: 'Fire engineer name',
            message: 'Enter the registered fire engineer name',
            rule: 'text',
            inputType: 'text',
          },
        ],
      },
    ],
  },

  'Fire Certificate': {
    themeClass: 'permit-theme-fire',
    detailKey: 'fireDetails',
    documentSteps: [
      {
        id: 'fire-premises-plan',
        stepTitle: 'Premises & Evacuation Capacity',
        documentName: 'Approved Fire Safety Plan',
        whereToLook:
          'Confirm the operational premises address, maximum occupancy load table, and total number of emergency exits shown on your approved plan.',
        documents: ['Approved Fire Safety Plan reference'],
        fields: [
          {
            prop: 'premisesAddress',
            fieldId: 'fireAddress',
            label: 'Premises address',
            message: 'Enter the premises address',
            rule: 'text',
            inputType: 'text',
          },
          {
            prop: 'occupancyLoad',
            fieldId: 'fireOccupancy',
            label: 'Occupancy load',
            message: 'Enter the maximum occupancy load',
            rule: 'min1',
            inputType: 'number',
          },
          {
            prop: 'emergencyExits',
            fieldId: 'fireExits',
            label: 'Emergency exits',
            message: 'Enter the number of emergency exits',
            rule: 'min1',
            inputType: 'number',
          },
        ],
      },
      {
        id: 'fire-inspection-cert',
        stepTitle: 'Firefighting Equipment & Inspection',
        documentName: 'Fire Equipment & MFRS Inspection Report',
        whereToLook:
          'Check your latest fire extinguisher maintenance certificate and MFRS inspection slip for the extinguisher count, inspection date, and sprinkler status.',
        documents: [
          'Fire Extinguisher & Sprinkler Maintenance Certificate',
          'Latest Mauritius Fire and Rescue Service (MFRS) Inspection Report',
        ],
        fields: [
          {
            prop: 'extinguisherCount',
            fieldId: 'fireExtinguishers',
            label: 'Extinguisher count',
            message: 'Enter the number of fire extinguishers',
            rule: 'min0',
            inputType: 'number',
          },
          {
            prop: 'lastInspectionDate',
            fieldId: 'fireInspection',
            label: 'Last inspection date',
            message: 'Enter the last inspection date',
            rule: 'date',
            inputType: 'date',
          },
          {
            prop: 'hasSprinklerSystem',
            fieldId: 'hasSprinkler',
            label: 'Installed sprinkler system',
            message: '',
            rule: 'boolean',
            inputType: 'checkbox',
          },
        ],
      },
    ],
  },

  'Occupation Certificate': {
    themeClass: 'permit-theme-occ',
    detailKey: 'occupationDetails',
    documentSteps: [
      {
        id: 'occ-blup-doc',
        stepTitle: 'Approved BLUP Reference',
        documentName: 'Granted Building & Land Use Permit',
        whereToLook:
          'Copy the exact BLUP reference number printed at the top of your granted permit and confirm the intended final occupancy classification.',
        documents: ['Approved Building and Land Use Permit (BLUP)'],
        fields: [
          {
            prop: 'blupReferenceNumber',
            fieldId: 'occBlupRef',
            label: 'BLUP reference number',
            message: 'Enter the approved BLUP reference number',
            rule: 'text',
            inputType: 'text',
          },
          {
            prop: 'intendedOccupancyType',
            fieldId: 'occType',
            label: 'Intended occupancy type',
            message: 'Enter the intended occupancy type',
            rule: 'text',
            inputType: 'text',
          },
        ],
      },
      {
        id: 'occ-architect-cert',
        stepTitle: 'Structural Completion Sign-off',
        documentName: 'Architect’s Certificate of Completion',
        whereToLook:
          'Read the construction completion date and the certifying architect’s full name from the signed completion certificate.',
        documents: [
          'Architect’s Certificate of Completion',
          'Valid Fire Certificate & Utility Clearance',
        ],
        fields: [
          {
            prop: 'completionDate',
            fieldId: 'occCompletion',
            label: 'Completion date',
            message: 'Enter the building completion date',
            rule: 'date',
            inputType: 'date',
          },
          {
            prop: 'certifiedArchitectName',
            fieldId: 'occArchitect',
            label: 'Certified architect name',
            message: 'Enter the certified architect name',
            rule: 'text',
            inputType: 'text',
          },
        ],
      },
    ],
  },
};

export const APPLICANT_DOC_INFO = {
  stepTitle: 'Applicant Details',
  documentName: 'National Identity Card / Passport',
  whereToLook:
    'Keep the applicant’s National Identity Card or Passport on hand and copy the legal name, ID number, and correspondence address exactly as printed.',
  documents: [
    'National Identity Card (NIC) or valid Passport',
    'Proof of residential or correspondence address',
  ],
};

export const COMPANY_DOC_INFO = {
  stepTitle: 'Company Registration',
  documentName: 'Business Registration Card (BRN)',
  whereToLook:
    'Select Yes if the permit will be held by a corporate entity, and copy the registered company name and BRN exactly as shown on CBRD records.',
  documents: ['Business Registration Card (BRN)', 'Certificate of Incorporation'],
};
