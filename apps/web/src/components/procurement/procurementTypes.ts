import type { EgpWorkflowStep } from '@obec/shared';

export interface ProcurementItemLineDto {
  itemName: string;
  specification: string;
  brandModel?: string;
  qty: number;
  unit: string;
  unitPrice: number;
  note?: string;
}

export interface ProcurementProjectDto {
  id: string;
  sequenceNo?: number;
  fiscalYear?: string;
  poNumber: string;
  memoSeries: string;
  orderSeries: string;
  bookVolume: string;
  pageRange: string;
  egpProjectNo: string;
  egpContractControlNo: string;
  egpInspectControlNo: string;
  title: string;
  method: 'SPECIFIC' | 'EBIDDING' | 'SELECTION';
  budgetSource: string;
  vendorName: string;
  vendorTaxId: string;
  vendorAddress?: string;
  vendorPhone?: string;
  deliveryDays?: number;
  docDateTh?: string;
  specDateTh?: string;
  orderDateTh?: string;
  poDateTh?: string;
  inspectDateTh?: string;
  totalAmount: number;
  itemsJson: ProcurementItemLineDto[];
  committeeJson: {
    specMaker: string;
    inspectorChair: string;
    inspectors: string[];
  };
  egpStep?: EgpWorkflowStep;
  isConfirmedSaved?: boolean;
  confirmedAt?: string;
  poCustomBody?: string;
  poWebSourceText?: string;
  variableMapJson?: Record<string, string>;
  workflowStatus: string;
  createdAt: string;
  progress?: {
    stepNumber: number;
    totalSteps: number;
    percent: number;
    labelTh: string;
    shortLabelTh: string;
  };
}

export interface ProcurementCodeDto {
  id: string;
  sequenceNo: number;
  fiscalYear: string;
  bookVolume: string;
  pageRange: string;
  memoSeries: string;
  orderSeries: string;
  poNumber: string;
  egpProjectNo: string;
  egpContractControlNo: string;
  egpInspectControlNo: string;
  projectTitle: string;
  docDateTh: string;
  amount: number;
  status: 'USED' | 'RESERVED' | 'VOID';
  sourceType: 'MANUAL' | 'AI_BOOK_SCAN' | 'PROJECT_SYNC';
  linkedProcurementId?: string;
  note: string;
  createdAt: string;
}

export interface VariableSlotDto {
  id: string;
  variableKey: string;
  labelTh: string;
  sectionName: string;
  pageAnchor: string;
  highlightColor: string;
  dataType: 'TEXT' | 'THAI_NUMBER' | 'DATE_TH' | 'CURRENCY' | 'TABLE';
  sampleValue: string;
  dbColumnPath: string;
  isRequired: boolean;
}

export interface PoTemplateDto {
  id: string;
  name: string;
  sourceType: 'OBEC_SPECIFIC' | 'CUSTOM_DOC' | 'CUSTOM_PDF';
  headerLine: string;
  templateBody: string;
  footerTerms: string;
  keywordsJson: string[];
  updatedAt: string;
}

export interface A4PageDto {
  pageNumber: number;
  sectionCode: string;
  title: string;
  isContinuationTablePage: boolean;
  html: string;
}

export function readFileAsDataUrl(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        dataUrl: String(reader.result || ''),
        mimeType: file.type || 'image/jpeg',
      });
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.readAsDataURL(file);
  });
}

const GEMINI_KEY_STORAGE = 'krupock_gemini_api_key';

export function getSavedGeminiKey(): string {
  try {
    return localStorage.getItem(GEMINI_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setSavedGeminiKey(val: string): void {
  try {
    if (val.trim()) localStorage.setItem(GEMINI_KEY_STORAGE, val.trim());
    else localStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch {
    // ignore storage restriction
  }
}
