import type {
  PlatformDatabase,
  PoTemplateEntity,
  ProcurementCodeEntity,
  ProcurementVariableSlotEntity,
} from '../types/storeTypes.js';

export function buildDefaultProcurementCodes(
  nowDate = new Date().toISOString().slice(0, 10)
): ProcurementCodeEntity[] {
  return [
    {
      id: 'pcd-1',
      sequenceNo: 1,
      fiscalYear: '2570',
      bookVolume: '01/2570',
      pageRange: '1-10',
      memoSeries: '19-22/2570',
      orderSeries: '190-191/2569',
      poNumber: '1/2570',
      egpProjectNo: '-',
      egpContractControlNo: '-',
      egpInspectControlNo: '-',
      projectTitle: 'จัดซื้อเวชภัณฑ์ยาสามัญประจำห้องพยาบาล',
      docDateTh: '20 พฤศจิกายน 2569',
      amount: 1707,
      status: 'USED',
      sourceType: 'PROJECT_SYNC',
      linkedProcurementId: 'proc-1',
      note: 'ต่ำกว่า 5,000 บาท ใช้ชุดเอกสารโรงเรียนเบิกจ่าย',
      createdAt: nowDate,
    },
    {
      id: 'pcd-2',
      sequenceNo: 2,
      fiscalYear: '2570',
      bookVolume: '01/2570',
      pageRange: '11-20',
      memoSeries: '23-26/2570',
      orderSeries: '192-193/2569',
      poNumber: '2/2570',
      egpProjectNo: '69119488315',
      egpContractControlNo: '691114420879',
      egpInspectControlNo: '6911A1610591',
      projectTitle: 'โครงการพัฒนาหลักสูตรสถานศึกษาและกระบวนการเรียนรู้ (28 รายการ)',
      docDateTh: '26 พฤศจิกายน 2569',
      amount: 6310,
      status: 'USED',
      sourceType: 'PROJECT_SYNC',
      linkedProcurementId: 'proc-2',
      note: 'บันทึก e-GP ครบ 3 รหัสแล้ว',
      createdAt: nowDate,
    },
    {
      id: 'pcd-3',
      sequenceNo: 3,
      fiscalYear: '2570',
      bookVolume: '01/2570',
      pageRange: '21-30',
      memoSeries: '27-30/2570',
      orderSeries: '196-197/2569',
      poNumber: '3/2570',
      egpProjectNo: '',
      egpContractControlNo: '',
      egpInspectControlNo: '',
      projectTitle: 'โครงการแข่งขันทักษะวิชาการและศิลปหัตถกรรมนักเรียน',
      docDateTh: '1 ธันวาคม 2569',
      amount: 6000,
      status: 'RESERVED',
      sourceType: 'PROJECT_SYNC',
      linkedProcurementId: 'proc-3',
      note: 'จองเลขในสมุดทะเบียน รอกรอกรหัส e-GP',
      createdAt: nowDate,
    },
  ];
}

export function buildDefaultVariableSlots(): ProcurementVariableSlotEntity[] {
  return [
    {
      id: 'var-seq',
      variableKey: 'sequenceNo',
      labelTh: 'ลำดับที่โครงการ',
      sectionName: 'หัวทะเบียนโครงการ',
      pageAnchor: 'ทุกหน้า (Header Ref)',
      highlightColor: '#EF4444',
      dataType: 'THAI_NUMBER',
      sampleValue: '๒',
      dbColumnPath: 'procurement.sequenceNo',
      isRequired: true,
    },
    {
      id: 'var-memo',
      variableKey: 'memoSeries',
      labelTh: 'เลขที่บันทึกข้อความ 4 ฉบับ',
      sectionName: 'บันทึกขอแต่งตั้ง / ขอซื้อ / รายงานผล',
      pageAnchor: 'หน้า 1, 3, 4, 6',
      highlightColor: '#EF4444',
      dataType: 'THAI_NUMBER',
      sampleValue: '๒๓-๒๖/๒๕๗๐',
      dbColumnPath: 'procurement.memoSeries',
      isRequired: true,
    },
    {
      id: 'var-order',
      variableKey: 'orderSeries',
      labelTh: 'เลขที่คำสั่งแต่งตั้ง (2 ฉบับ)',
      sectionName: 'คำสั่งกำหนดสเปก & คำสั่งตรวจรับ',
      pageAnchor: 'หน้า 2, 5',
      highlightColor: '#EF4444',
      dataType: 'THAI_NUMBER',
      sampleValue: '๑๙๒-๑๙๓/๒๕๖๙',
      dbColumnPath: 'procurement.orderSeries',
      isRequired: true,
    },
    {
      id: 'var-vol-page',
      variableKey: 'bookVolumeAndPage',
      labelTh: 'เลขเล่มที่ / เลขหน้าเอกสาร',
      sectionName: 'แฟ้มเอกสารราชการ A4',
      pageAnchor: 'ทุกหน้า (มุมขวาบน-ล่าง)',
      highlightColor: '#EF4444',
      dataType: 'THAI_NUMBER',
      sampleValue: 'เล่มที่ ๐๑/๒๕๗๐ หน้า ๑๑-๒๐',
      dbColumnPath: 'procurement.bookVolume + pageRange',
      isRequired: true,
    },
    {
      id: 'var-po',
      variableKey: 'poNumber',
      labelTh: 'เลขที่ใบสั่งซื้อ (PO)',
      sectionName: 'ใบสั่งซื้อ และ ใบตรวจรับ',
      pageAnchor: 'หน้า 8-9',
      highlightColor: '#EF4444',
      dataType: 'THAI_NUMBER',
      sampleValue: '๒/๒๕๗๐',
      dbColumnPath: 'procurement.poNumber',
      isRequired: true,
    },
    {
      id: 'var-egp-proj',
      variableKey: 'egpProjectNo',
      labelTh: 'เลขที่โครงการ e-GP (11 หลัก)',
      sectionName: 'ใบสั่งซื้อ / ประกาศผู้ชนะ / ตรวจรับ',
      pageAnchor: 'หน้า 7-9',
      highlightColor: '#EF4444',
      dataType: 'THAI_NUMBER',
      sampleValue: '๖๙๑๑๙๔๘๘๓๑๕',
      dbColumnPath: 'procurement.egpProjectNo',
      isRequired: true,
    },
    {
      id: 'var-egp-ctrl',
      variableKey: 'egpContractControlNo',
      labelTh: 'เลขคุมสัญญา e-GP',
      sectionName: 'ใบสั่งซื้อ (PO) และเอกสารเบิก e-GP',
      pageAnchor: 'หน้า 8-10',
      highlightColor: '#EF4444',
      dataType: 'THAI_NUMBER',
      sampleValue: '๖๙๑๑๑๔๔๒๐๘๗๙',
      dbColumnPath: 'procurement.egpContractControlNo',
      isRequired: false,
    },
    {
      id: 'var-title',
      variableKey: 'title',
      labelTh: 'ชื่อโครงการ / รายการที่จัดซื้อจัดจ้าง',
      sectionName: 'ทุกเอกสารในชุดจัดซื้อ',
      pageAnchor: 'หน้า 1-10',
      highlightColor: '#EF4444',
      dataType: 'TEXT',
      sampleValue: 'โครงการพัฒนาหลักสูตรสถานศึกษาและกระบวนการเรียนรู้',
      dbColumnPath: 'procurement.title',
      isRequired: true,
    },
    {
      id: 'var-vendor',
      variableKey: 'vendorName',
      labelTh: 'ชื่อผู้ขาย / ร้านค้า และเลขผู้เสียภาษี',
      sectionName: 'รายงานผล, ประกาศผู้ชนะ, ใบสั่งซื้อ',
      pageAnchor: 'หน้า 6-9',
      highlightColor: '#EF4444',
      dataType: 'TEXT',
      sampleValue: 'ห้างหุ้นส่วนจำกัด เทพฐานะกิจ กรุ๊ป',
      dbColumnPath: 'procurement.vendorName + vendorTaxId',
      isRequired: true,
    },
    {
      id: 'var-items',
      variableKey: 'itemsTable',
      labelTh: 'ตารางรายการสินค้า (สแกนจากใบส่งของ)',
      sectionName: 'บัญชีรายละเอียดคุณลักษณะ / ใบสั่งซื้อ',
      pageAnchor: 'หน้า 3 และ หน้า 8 (แยก 2 หน้าอัตโนมัติเมื่อเกิน)',
      highlightColor: '#EF4444',
      dataType: 'TABLE',
      sampleValue: 'ตาราง 5 คอลัมน์ (ลำดับที่, รายการ, จำนวน, ราคา/หน่วย, จำนวนเงิน)',
      dbColumnPath: 'procurement.itemsJson',
      isRequired: true,
    },
  ];
}

export function buildDefaultPoTemplates(nowIso = new Date().toISOString()): PoTemplateEntity[] {
  return [
    {
      id: 'po-tpl-obec-1',
      name: 'เทมเพลตมาตรฐานใบสั่งซื้อ สพฐ. (วิธีเฉพาะเจาะจง)',
      sourceType: 'OBEC_SPECIFIC',
      headerLine: 'ใบสั่งซื้อ (วิธีเฉพาะเจาะจง - มาตรฐาน สพฐ.)',
      templateBody: [
        'ใบสั่งซื้อเลขที่ {{poNumber}}   ลงวันที่ {{poDateTh}}',
        'เลขที่โครงการ e-GP : {{egpProjectNo}}   เลขคุมสัญญา : {{egpContractControlNo}}',
        'ผู้ซื้อ : {{schoolName}} ({{affiliation}}) ที่อยู่ {{schoolAddress}}',
        'ผู้ขาย : {{vendorName}}   เลขประจำตัวผู้เสียภาษี : {{vendorTaxId}}   ที่อยู่ : {{vendorAddress}}   โทรศัพท์ : {{vendorPhone}}',
        '------------------------------------------------------------------------',
        'ตามที่ {{vendorName}} ได้เสนอราคา {{title}} ไว้ต่อ {{schoolName}} เป็นจำนวนเงินทั้งสิ้น {{totalAmountThaiNumerals}} บาท ({{totalAmountThaiText}}) ซึ่งได้รวมภาษีมูลค่าเพิ่ม จำนวน ๗% ตลอดจนภาษีอากรอื่นๆ และค่าใช้จ่ายทั้งปวงด้วยแล้ว',
        '{{poCustomBody}}',
        'ตารางรายละเอียดรายการพัสดุที่สั่งซื้อ:',
        '{{itemsTable}}',
        'ข้อตกลงและเงื่อนไข (คงตำแหน่งเดิมตามแบบ สพฐ.):',
        '๑. ผู้ขายตกลงจะส่งมอบสิ่งของให้แก่ผู้ซื้อ ณ {{schoolName}} ภายใน {{deliveryDaysThai}} วัน นับถัดจากวันลงนามในใบสั่งซื้อ และต้องถูกต้องครบถ้วนตามรายละเอียดคุณลักษณะเฉพาะที่กำหนดไว้',
        '๒. การจ่ายเงิน ผู้ซื้อจะจ่ายเงินให้แก่ผู้ขายเมื่อคณะกรรมการตรวจรับพัสดุ/ผู้ตรวจรับพัสดุ ได้ตรวจรับไว้เป็นการถูกต้องครบถ้วนแล้ว',
        '๓. หากผู้ขายส่งมอบสิ่งของล่าช้ากว่ากำหนด ผู้ขายยอมเสียค่าปรับเป็นรายวันในอัตราร้อยละ ๐.๒๐ ของราคาสิ่งของที่ยังไม่ได้รับมอบ',
      ].join('\n'),
      footerTerms:
        'ลงชื่อ........................................ ผู้สั่งซื้อ ({{directorName}})   |   ลงชื่อ........................................ ผู้รับใบสั่งซื้อ ({{vendorName}})',
      keywordsJson: [
        'poNumber',
        'poDateTh',
        'egpProjectNo',
        'egpContractControlNo',
        'vendorName',
        'vendorTaxId',
        'vendorAddress',
        'vendorPhone',
        'title',
        'deliveryDays',
        'totalAmount',
      ],
      updatedAt: nowIso,
    },
  ];
}

export function ensureProcurementDefaults(db: PlatformDatabase): void {
  const nowDate = new Date().toISOString().slice(0, 10);
  if (!Array.isArray(db.procurementCodes)) {
    db.procurementCodes = db.demoDataPurgedAt ? [] : buildDefaultProcurementCodes(nowDate);
  } else if (db.procurementCodes.length === 0 && !db.demoDataPurgedAt) {
    db.procurementCodes = buildDefaultProcurementCodes(nowDate);
  }
  if (!Array.isArray(db.procurementVariables) || db.procurementVariables.length === 0) {
    db.procurementVariables = buildDefaultVariableSlots();
  }
  if (!Array.isArray(db.poTemplates) || db.poTemplates.length === 0) {
    db.poTemplates = buildDefaultPoTemplates();
  }

  db.procurements.forEach((p, idx) => {
    if (typeof p.sequenceNo !== 'number') {
      p.sequenceNo = idx + 1;
    }
    if (!p.fiscalYear) {
      p.fiscalYear = db.settings.fiscalYear || '2570';
    }
    if (!p.egpStep) {
      if (p.workflowStatus === 'COMPLETED') p.egpStep = 'CONFIRMED_DONE';
      else if (p.workflowStatus === 'INSPECTED') p.egpStep = 'INSPECTED';
      else if (p.workflowStatus === 'APPROVED') p.egpStep = 'PO_ISSUED';
      else if (p.workflowStatus === 'PENDING_APPROVAL') {
        p.egpStep = p.egpProjectNo && p.egpProjectNo !== 'รอกรอก e-GP' ? 'EGP_RECORDED' : 'PURCHASE_REPORT';
      } else {
        p.egpStep = 'DRAFT';
      }
    }
    if (typeof p.isConfirmedSaved !== 'boolean') {
      p.isConfirmedSaved = p.workflowStatus === 'COMPLETED';
    }
    if (typeof p.deliveryDays !== 'number') {
      p.deliveryDays = 5;
    }
    if (!p.docDateTh) {
      p.docDateTh = '26 พฤศจิกายน 2569';
    }
  });
}
