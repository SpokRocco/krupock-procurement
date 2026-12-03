export type EgpWorkflowStep =
  | 'DRAFT'
  | 'SPEC_APPOINTED'
  | 'PURCHASE_REPORT'
  | 'INSPECTOR_APPOINTED'
  | 'EGP_RECORDED'
  | 'PO_ISSUED'
  | 'INSPECTED'
  | 'CONFIRMED_DONE';

export interface EgpStepMeta {
  code: EgpWorkflowStep;
  stepNumber: number;
  shortLabelTh: string;
  labelTh: string;
  docRefTh: string;
}

export const EGP_WORKFLOW_STEPS: EgpStepMeta[] = [
  {
    code: 'DRAFT',
    stepNumber: 1,
    shortLabelTh: 'จองเลข/ร่าง',
    labelTh: '1. ร่างโครงการ & จองเลขรหัส',
    docRefTh: 'สมุดคุมเลข + เล่ม/หน้า',
  },
  {
    code: 'SPEC_APPOINTED',
    stepNumber: 2,
    shortLabelTh: 'กำหนดสเปก',
    labelTh: '2. แต่งตั้งผู้กำหนดคุณลักษณะและราคากลาง',
    docRefTh: 'บันทึก 1 + คำสั่ง 1 + รายงานสเปก',
  },
  {
    code: 'PURCHASE_REPORT',
    stepNumber: 3,
    shortLabelTh: 'ขอซื้อขอจ้าง',
    labelTh: '3. รายงานขอซื้อขอจ้าง',
    docRefTh: 'บันทึก 2-3',
  },
  {
    code: 'INSPECTOR_APPOINTED',
    stepNumber: 4,
    shortLabelTh: 'แต่งตั้งตรวจรับ',
    labelTh: '4. แต่งตั้งผู้ตรวจรับพัสดุ & ประกาศผู้ชนะ',
    docRefTh: 'คำสั่ง 2 + บันทึก 4 + ประกาศ',
  },
  {
    code: 'EGP_RECORDED',
    stepNumber: 5,
    shortLabelTh: 'ลงระบบ e-GP',
    labelTh: '5. บันทึกข้อมูลเข้าระบบ e-GP',
    docRefTh: 'เลขโครงการ + เลขคุมสัญญา e-GP',
  },
  {
    code: 'PO_ISSUED',
    stepNumber: 6,
    shortLabelTh: 'ออกใบสั่งซื้อ',
    labelTh: '6. ออกใบสั่งซื้อ (PO) ส่งร้านค้า',
    docRefTh: 'ใบสั่งซื้อ + แนบท้ายสเปก',
  },
  {
    code: 'INSPECTED',
    stepNumber: 7,
    shortLabelTh: 'ตรวจรับแล้ว',
    labelTh: '7. รับใบส่งของ & ใบตรวจรับพัสดุ',
    docRefTh: 'ใบตรวจรับ + เลขคุมตรวจรับ e-GP',
  },
  {
    code: 'CONFIRMED_DONE',
    stepNumber: 8,
    shortLabelTh: 'ยืนยันเสร็จสิ้น',
    labelTh: '8. ยืนยันบันทึกลงระบบ & พร้อมส่งเบิก',
    docRefTh: 'จัดเก็บฉบับจริง + PDF/DOCX',
  },
];

export function getEgpStepProgress(step: string | undefined): {
  stepNumber: number;
  totalSteps: number;
  percent: number;
  labelTh: string;
  shortLabelTh: string;
} {
  const found =
    EGP_WORKFLOW_STEPS.find((s) => s.code === step) || EGP_WORKFLOW_STEPS[0];
  const totalSteps = EGP_WORKFLOW_STEPS.length;
  return {
    stepNumber: found.stepNumber,
    totalSteps,
    percent: Math.round((found.stepNumber / totalSteps) * 100),
    labelTh: found.labelTh,
    shortLabelTh: found.shortLabelTh,
  };
}

export function toThaiDigits(input: string | number): string {
  const th = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
  return String(input ?? '').replace(/[0-9]/g, (d) => th[Number(d)]);
}

export function formatThaiMoney(amount: number, useThaiNumerals = true): string {
  const formatted = (Number(amount) || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return useThaiNumerals ? toThaiDigits(formatted) : formatted;
}

export function thaiBahtText(amount: number): string {
  const num = Math.abs(Number(amount) || 0).toFixed(2);
  const [intPart, decPart] = num.split('.');
  const digits = [
    'ศูนย์',
    'หนึ่ง',
    'สอง',
    'สาม',
    'สี่',
    'ห้า',
    'หก',
    'เจ็ด',
    'แปด',
    'เก้า',
  ];
  const units = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน'];

  const convertGroup = (str: string): string => {
    if (Number(str) === 0) return '';
    let result = '';
    const len = str.length;
    for (let i = 0; i < len; i++) {
      const d = Number(str[i]);
      const pos = len - i - 1;
      if (d === 0) continue;
      if (pos === 1 && d === 1) {
        result += 'สิบ';
      } else if (pos === 1 && d === 2) {
        result += 'ยี่สิบ';
      } else if (pos === 0 && d === 1 && len > 1) {
        result += 'เอ็ด';
      } else {
        result += digits[d] + units[pos % 6];
      }
      if (pos > 0 && pos % 6 === 0 && i < len - 1) {
        result += 'ล้าน';
      }
    }
    return result;
  };

  const baht = Number(intPart) === 0 ? 'ศูนย์บาท' : `${convertGroup(intPart)}บาท`;
  const satang = Number(decPart) === 0 ? 'ถ้วน' : `${convertGroup(decPart)}สตางค์`;
  return baht + satang;
}
