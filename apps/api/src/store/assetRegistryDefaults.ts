import type {
  AssetInspectionLogEntity,
  AssetInspectionPeriodEntity,
  AssetIntegrationConfigEntity,
  AssetLocationEntity,
  AssetRegistryItemEntity,
  AssetRepairRequestEntity,
  AssetTypeEntity,
  PlatformDatabase,
} from '../types/storeTypes.js';

export const DEFAULT_ASSET_INTEGRATION_CONFIG: AssetIntegrationConfigEntity = {
  googleSpreadsheetId: '1f-k4T2_tn6oxHP-vIhrGJ27RpAAN-gjr2_Nd9vKYSbo',
  driveFolderId: '1oCcs8Gxs6EyFdHKJUNvsnYF_E2SBXaQG',
  appsScriptWebAppUrl:
    'https://script.google.com/macros/s/AKfycbxU_S5pTYwN-WhJcklsPjRyohoUa4uJkNqWJxoiqDOkdIBKf5IDWX-PwFirODq_VyWkQQ/exec',
  slideTemplateId: '1azxvGKDZdZLnp1C7aQ4KFYuvtafoilwIzZEWRXNdzaw',
  assetCodePrefix: 'หค.',
  organizationName: 'โรงเรียนบ้านหาดเค็ด',
  logoUrl: 'https://img2.pic.in.th/pic/-195a19bf40cbdbe13.png',
};

export const DEFAULT_ASSET_TYPES: AssetTypeEntity[] = [
  { id: '12', name: 'อุปกรณ์ควบคุมการยิง' },
  { id: '23', name: 'อุปกรณ์เสริมยานพาหนะพื้นดิน' },
  { id: '28', name: 'เครื่องยนต์ เทอร์ไบน์ และส่วนประกอบ' },
  { id: '32', name: 'อุปกรณ์และเครื่องจักรงานไม้' },
  { id: '34', name: 'เครื่องจักรงานโลหะ' },
  { id: '35', name: 'อุปกรณ์การบริการ' },
  { id: '36', name: 'เครื่องจักรกลอุตสาหกรรม' },
  { id: '37', name: 'เครื่องจักรและอุปกรณ์การเกษตร' },
  { id: '38', name: 'อุปกรณ์ก่อสร้าง' },
  { id: '39', name: 'อุปกรณ์การขนยกพัสดุ' },
  { id: '41', name: 'เครื่องทำความเย็นทุกประเภท' },
  { id: '42', name: 'อุปกรณ์ผจญเพลิง เครื่องช่วยชีวิต และความปลอดภัย' },
  { id: '43', name: 'เครื่องสูบและเครื่องอัด' },
  { id: '44', name: 'เตาหลอมโรงไอน้ำ , อุปกรณ์ทำให้แห้ง , ปฏิกรณ์นิวเคลียร์' },
  { id: '45', name: 'อุปกรณ์สุขภัณฑ์ เครื่องให้ความร้อน และการสุขาภิบาล' },
  { id: '46', name: 'เครื่องกรองน้ำและกำจัดสิ่งโสโครก' },
  { id: '49', name: 'อุปกรณ์การซ่อมบำรุงและโรงงานซ่อม' },
  { id: '51', name: 'เครื่องมือ' },
  { id: '52', name: 'เครื่องวัด' },
  { id: '54', name: 'โครงสร้างถอดประกอบได้' },
  { id: '58', name: 'อุปกรณ์คมนาคม การค้นหา และการกระจายคลื่น' },
  { id: '59', name: 'อุปกรณ์ส่วนประกอบเครื่องไฟฟ้า , เครื่องอิเลคทรอนิค' },
  { id: '61', name: 'สายไฟ , เครื่องกำเนิดไฟฟ้า และอุปกรณ์จ่ายไฟฟ้า' },
  { id: '62', name: 'หลอดไฟ และอุปกรณ์ติดตั้งเครื่องให้แสงสว่าง' },
  { id: '63', name: 'ระบบเตือนภัยและสัญญาณ' },
  { id: '65', name: 'อุปกรณ์และเครื่องใช้ทางการแพทย์ , ทันตแพทย์ , สัตวแพทย์' },
  { id: '66', name: 'เครื่องมือและอุปกรณ์ห้องปฏิบัติการ (ทดลอง)' },
  { id: '67', name: 'อุปกรณ์การภาพ' },
  { id: '71-1', name: 'เครื่องตกแต่งประเภทม้านั่ง' },
  { id: '71-2', name: 'เครื่องตกแต่งประเภทเตียงนอน' },
  { id: '71-3', name: 'เครื่องตกแต่งประเภทเก้าอี้' },
  { id: '71-4', name: 'เครื่องตกแต่งประเภทโต๊ะ' },
  { id: '71-5', name: 'เครื่องตกแต่งประเภทตู้เก็บเอกสารหรือหนังสือ' },
  { id: '71-6', name: 'เครื่องตกแต่งประเภทตู้ หีบ ช่องเก็บของ หิ้งเก็บของ' },
  { id: '71-7', name: 'เครื่องตกแต่งประเภทอื่น ๆ' },
  { id: '73', name: 'อุปกรณ์ประกอบอาหารและเลี้ยงดู' },
  { id: '74', name: 'เครื่องจักรประจำสำนักงาน , อุปกรณ์บันทึกวิธีข้อมูล' },
  { id: '77', name: 'ประเภทเครื่องเล่นแผ่นเสียง วิทยุ และโทรทัศน์ใช้ในบ้าน' },
  { id: '78', name: 'อุปกรณ์สันทนาการและการกีฬา' },
  { id: '79', name: 'เครื่องมือและอุปกรณ์ทำความสะอาด' },
  { id: '83', name: 'สิ่งถักทอ , หนัง , ขนสัตว์ , เครื่องตกแต่ง , กระโจม และธง' },
  { id: '99', name: 'เบ็ดเตล็ด' },
];

export const DEFAULT_ASSET_LOCATIONS: AssetLocationEntity[] = [
  { id: 'hk-p001', name: 'ชั้นประถมศึกษาปีที่ 1', description: '' },
  { id: 'hk-p002', name: 'ชั้นประถมศึกษาปีที่ 2', description: '' },
  { id: 'hk-p003', name: 'ชั้นประถมศึกษาปีที่ 3', description: '' },
  { id: 'hk-p004', name: 'ชั้นประถมศึกษาปีที่ 4', description: '' },
  { id: 'hk-p005', name: 'ชั้นประถมศึกษาปีที่ 5', description: '' },
  { id: 'hk-p006', name: 'ชั้นประถมศึกษาปีที่ 6', description: '' },
  { id: 'hk-p100', name: 'ห้องอนามัย', description: '' },
  { id: 'hk-p101', name: 'ห้องประชุม', description: '' },
  { id: 'hk-p102', name: 'ห้องภาษาต่างประเทศ', description: '' },
  { id: 'hk-p103', name: 'ห้องคอมพิวเตอร์', description: '' },
  { id: 'hk-p104', name: 'ห้องวิทยาศาสตร์', description: '' },
  { id: 'hk-1100', name: 'ห้องครัวและโรงอาหาร', description: '' },
  { id: 'hk-a001', name: 'ห้องสมุด', description: '' },
  { id: 'hk-a002', name: 'ห้องอนุบาล', description: '' },
  { id: 'hk-a003', name: 'ห้อง Smart Learning Center', description: '' },
  { id: 'hk-b001', name: 'ห้องเรียนเด็กพิเศษ', description: '' },
  { id: 'hk-b002', name: 'ห้องเรียนพลศึกษา', description: '' },
  { id: 'hk-b003', name: 'ห้องงานไม้', description: '' },
  { id: 'hk-b004', name: 'ห้องดนตรี', description: '' },
  { id: 'hk-b005', name: 'ห้องกลุ่มสังคม', description: '' },
  { id: 'hk-b100', name: 'ห้องธุรการ', description: '' },
  { id: 'hk-b101', name: 'ห้องคณิตศาสตร์', description: '' },
  { id: 'hk-b102', name: 'ห้องมัธยมศึกษาปีที่ 1', description: '' },
  { id: 'hk-b103', name: 'ห้องมัธยมศึกษาปีที่ 2', description: '' },
  { id: 'hk-b104', name: 'ห้องมัธยมศึกษาปีที่ 3', description: '' },
  { id: 'hk-c100', name: 'ฝั่งประตูทางออก', description: '' },
];

export const DEFAULT_INSPECTION_PERIODS: AssetInspectionPeriodEntity[] = [
  { id: 'hk-2567', year: '2567', startDate: '2023-10-01', endDate: '2024-09-30' },
  { id: 'hk-2568', year: '2568', startDate: '2024-10-01', endDate: '2025-09-30' },
  { id: 'hk-2569', year: '2569', startDate: '2025-10-01', endDate: '2026-09-30' },
];

export const DEFAULT_REPAIR_REQUESTS: AssetRepairRequestEntity[] = [
  {
    id: 'RR-sample001',
    assetId: 'หค.7440-0101-011/2568',
    reporter: 'มานะ อดทน',
    description: 'พิมพ์ไม่ออก',
    dateReported: '2024-03-14',
    status: 'กำลังดำเนินการ',
    images: [],
  },
  {
    id: 'RE-mcokzgfqkvgg2',
    assetId: 'หค.6730-0100-001/2562',
    reporter: 'ผู้ดูแลระบบ',
    description: 'เปิดไม่ติด / หลอดภาพเสื่อม',
    dateReported: '2025-07-04',
    status: 'รอดำเนินการ',
    images: [],
  },
];

export const DEFAULT_INSPECTION_LOGS: AssetInspectionLogEntity[] = [
  {
    id: 'IN-2569-001',
    assetCode: 'หค.7440-0101-011/2568',
    periodId: 'hk-2569',
    status: 'ปกติ/ใช้อยู่',
    inspector: 'นายปิยะพันธุ์ ขันไร่',
    date: '2025-10-15',
    damageDescription: '',
    notes: 'ตรวจนับประจำปีงบประมาณ 2569 ครบถ้วน',
  },
  {
    id: 'IN-2569-002',
    assetCode: 'หค.3220-0301-001/2568',
    periodId: 'hk-2569',
    status: 'ปกติ/ใช้อยู่',
    inspector: 'นายจักรกฤษณ์ เพชรไชย',
    date: '2025-11-26',
    damageDescription: '',
    notes: 'รับบริจาค SCG ใช้งานปกติ',
  },
];

function mkItem(
  id: string,
  assetCode: string,
  assetName: string,
  modelBrand: string,
  assetType: string,
  assetAcquisitionDate: string,
  assetPrice: number,
  purchaseFundType: string,
  assetLocation: string,
  assetCustodian: string,
  usefulLife: number,
  unit: string,
  specifications: string,
  imageId: string,
  sellerName = '',
  sellerAddress = '',
  sellerPhone = '',
  acquisitionMethod = 'บริจาค',
  transferLogs: string[] = []
): AssetRegistryItemEntity {
  return {
    id,
    assetCode,
    assetName: assetName.trim(),
    modelBrand: modelBrand.trim(),
    assetType,
    assetAcquisitionDate,
    assetPrice,
    purchaseFundType,
    assetLocation,
    assetCustodian: assetCustodian.trim(),
    assetStatus: 'ใช้งานปกติ',
    usefulLife,
    amount: 1,
    unit,
    specifications,
    transferLogs,
    images: imageId ? [`https://lh3.googleusercontent.com/d/${imageId}`] : [],
    sellerName,
    sellerAddress,
    sellerPhone,
    acquisitionMethod,
    updatedAt: new Date().toISOString(),
  };
}

const ELEC = 'อุปกรณ์ส่วนประกอบเครื่องไฟฟ้า , เครื่องอิเลคทรอนิค';
const WOOD = 'อุปกรณ์และเครื่องจักรงานไม้';
const METAL = 'เครื่องจักรงานโลหะ';
const SPORT = 'อุปกรณ์สันทนาการและการกีฬา';
const SANITARY = 'อุปกรณ์สุขภัณฑ์ เครื่องให้ความร้อน และการสุขาภิบาล';
const UNITY_ADDR = '92/1 (แยกอรัญญาวาส ถ.สุมมเทวราช ต.ในเวียง อ.เมือง จ.น่าน) 55000';
const LOG_NOV25 = ['2025-11-25: รับเข้าระบบโดย PIYAPUN KHUNRAI'];
const LOG_DEC01 = ['2025-12-01: รับเข้าระบบโดย PIYAPUN KHUNRAI'];

export function createBanHatKhetRealAssets(): AssetRegistryItemEntity[] {
  return [
    mkItem('IT-mhuo4zav8sda8', 'หค.6730-0100-001/2562', 'โปรเจคเตอร์', 'Viewsonics', ELEC, '2019-01-30', 12000, 'เงินบริจาค', 'ห้องคอมพิวเตอร์', 'นายปิยะพันธุ์ ขันไร่', 1, 'ห้องคอมพิวเตอร์', 'รุ่น : PA503W / S/N : V0T180101497', '', '', '', '', 'บริจาค'),
    mkItem('IT-mhvd0l90b2cyj', 'หค.7440-0101-011/2568', 'คอมพิวเตอร์ตั้งโต๊ะ', 'Asus', ELEC, '2025-09-27', 15990, 'เงินงบประมาณ', 'ชั้นประถมศึกษาปีที่ 1', 'นางเบญจววรณ อุ่นกาศ', 3, 'ห้องเรียน', '', '1pAgJUdSWnzPfMF1o322dKqSZ8UMIYn9_', 'บริษัท ยูนิตี้ ไอที ซีสเต็ม จำกัด', UNITY_ADDR, '857148282', 'ตกลงราคา'),
    mkItem('IT-mhvd7kapqbsxq', 'หค.7440-0101-012/2568', 'คอมพิวเตอร์ตั้งโต๊ะ', 'Asus', ELEC, '2025-09-28', 15990, 'เงินงบประมาณ', 'ชั้นประถมศึกษาปีที่ 2', 'นางวาสนา ไชยเลิศ', 3, 'ห้องเรียน', '', '1XeVFJdEgGQPwRuKxcNHPv0dLiI24UB2g', 'บริษัท ยูนิตี้ ไอที ซีสเต็ม จำกัด', UNITY_ADDR, '857148282', 'ตกลงราคา'),
    mkItem('IT-mhvdb2glshfle', 'หค.7440-0101-013/2568', 'คอมพิวเตอร์ตั้งโต๊ะ', 'Asus', ELEC, '2025-09-28', 15990, 'เงินงบประมาณ', 'ชั้นประถมศึกษาปีที่ 3', 'นางสาวชุติกานต์ ไทยนอ', 3, 'ห้องเรียน', '', '1XF939gMexhlb78F5REfIegmSxRRV2gC9', 'บริษัท ยูนิตี้ ไอที ซีสเต็ม จำกัด', UNITY_ADDR, '857148282', 'ตกลงราคา'),
    mkItem('IT-midznt37dq687', 'หค.3220-0301-001/2568', 'เลื่อยวงเดือนไฟฟ้า 7 นิ้ว', 'Makita', WOOD, '2025-11-24', 2294, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'M5801B', '19FNOS_UYX9zlqMZL-ZpC4BOuaSbE7aXK', 'SCG', '', '', 'บริจาค'),
    mkItem('IT-mie04aykg0gn8', 'หค.3220-0301-002/2568', 'เครื่องตัดโลหะ', 'Bosch', METAL, '2025-11-24', 4490, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'GCO 230 Professional กำลังไฟ 2,300 W ความเร็วรอบ 4,100 รอบ/นาที น้ำหนัก 13.5 กก.', '15R801_9i0AQP0Alk6HPBZREypWukhPLm', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie0flrnjz6ad', 'หค.3220-0301-003/2568', 'MAKITA เลื่อยจิ๊กซอว์ 450W', 'Makita', WOOD, '2025-11-24', 1580, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'MAKITA เลื่อยจิ๊กซอว์ 450W รุ่น M4301B น้ำหนัก 1.9 KG ตัดไม้ 65 มม.', '1E5O7sK5oQ0gyzOgUipNPZYtsJniR5YAn', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie0mcxn4tuwz', 'หค.3220-0301-004/2568', 'MAKITA เลื่อยจิ๊กซอว์ 450W', 'MAKITA', WOOD, '2025-11-24', 1580, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'MAKITA เลื่อยจิ๊กซอว์ 450W รุ่น M4301B', '1xxBcuMGbWAFpX3gDU-q8iFJ6FIcfY8Mj', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie0v89ceqif8', 'หค.3220-0301-005/2568', 'MAKITA M3600B เครื่องเร้าเตอร์ 1/2"', 'MAKITA', WOOD, '2025-11-24', 4890, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'เส้นผ่านศูนย์กลางฐาน 160x148 มม. ความยาวสายไฟ 2 เมตร ถ่าน 203A', '16GzNwmK1piSe8c9iJKZH8pd0F7OWiyDY', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie12odk1m8u7', 'หค.3220-0801-001/2568', 'MAKITA เครื่องเจียร์ 4 นิ้ว 850 วัตต์', 'MAKITA', WOOD, '2025-11-24', 1210, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'รุ่น M9513B กำลังไฟฟ้า 850 วัตต์ ขนาดแผ่นเจียร์ 100 มม. (4 นิ้ว)', '1O8w46D2Q31lqb7qLpsCMbAsqhZWDyctm', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie18va3jzy1m', 'หค.3220-0801-002/2568', 'MAKITA เครื่องเจียร์ 4 นิ้ว 850 วัตต์', 'MAKITA', WOOD, '2025-11-24', 1210, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'รุ่น M9513B กำลังไฟฟ้า 850 วัตต์ ขนาดแผ่นเจียร์ 100 มม. (4 นิ้ว)', '1CJEXfhKplMbBGu3BceByy8yK3axU9pxE', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie1l26q2q8m8', 'หค.3220-0602-001/2568', 'MAKITA กบไสไม้ไฟฟ้า ขนาด 3-1/4 นิ้ว (82 มม.)', 'MAKITA', WOOD, '2025-11-24', 3100, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'กำลังไฟ 500 วัตต์ รุ่น M1901B กบกินเนื้อไม้ลึก 2 มม.', '1LGGI8J_tyTZtDCOvf4lHqgZWeWSc0y1h', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie1sgsnpngu6', 'หค.3220-0302-001/2568', 'MAKITA สว่านไฟฟ้า 3/8 นิ้ว', 'MAKITA', WOOD, '2025-11-24', 1285, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'รุ่น M6001B ผลิตจากพลาสติกคุณภาพดีไม่ลามไฟทนความร้อนสูง', '1aF4cadG9cwue8XmRqsjY80mX-l_Qm5-Q', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie1yun4ww2wf', 'หค.3220-0302-002/2568', 'MAKITA สว่านไฟฟ้า 3/8 นิ้ว', 'MAKITA', WOOD, '2025-11-24', 1285, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'รุ่น M6001B ผลิตจากพลาสติกคุณภาพดีไม่ลามไฟทนความร้อนสูง', '1rAFmKO3eu1Uau6hVp3mDXEPmpHz8nWWO', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie2619fn82bs', 'หค.3431-0201-001/2568', 'WELPRO ตู้เชื่อมไฟฟ้า 200A รุ่น WELARC200', 'WELPRO', METAL, '2025-11-24', 15900, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'ความสามารถในการทำงาน 60% แรงดันไฟ 26.4 โวลต์ กำลังไฟ 5.3KVA', '1oMe0Wn0_1nUmc4WGWi5dVjOoncsC64i-', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie2fv0a9gcsz', 'หค.3220-0302-003/2568', 'DEWALT สว่านโรตารี่ 28มม 3 ระบบ 900W', 'DEWALT', WOOD, '2025-11-24', 5750, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'DEWALT D25143K ดอกสว่าน 4 ดอก และดอกสกัด 1 ดอก', '12EsMuYQ4B3D2-hi0XD_6tFri5RdpGlBv', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie2q4nkeeihm', 'หค.3220-0302-004/2568', 'DEWALT ไขควงกระแทกไร้สาย 20V', 'DEWALT', WOOD, '2025-11-24', 5490, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'รุ่น DCF7871D2A แบตเตอรี่ DCB183 2.0Ah 2 ก้อน + แท่นชาร์จ DCB112 + ชุดดอกไขควง', '17YPtE-fUpCFUmXZh04bpyV4p4w4W9zxe', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie2xsxd7vdjr', 'หค.3220-0302-005/2568', 'Stanley ค้อนหงอน ด้ามไฟเบอร์ 16 ออนซ์ (450 กรัม)', 'Stanley', WOOD, '2025-11-24', 349, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'รุ่น STHT51391', '1VZQts7sA76on7CzwUzfPX6iP030_OGUq', 'SCG', '', '', 'บริจาค'),
    mkItem('IT-mie31pms8hagv', 'หค.3220-0302-006/2568', 'Stanley ค้อนหงอน ด้ามไฟเบอร์ 16 ออนซ์ (450 กรัม)', 'Stanley', WOOD, '2025-11-24', 349, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'รุ่น STHT51391', '1ThIugGFVQA_Z7tesql15dzCwTTqkJVUY', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie35jfzhutzn', 'หค.3220-0302-007/2568', 'Stanley ค้อนหงอน ด้ามไฟเบอร์ 16 ออนซ์ (450 กรัม)', 'Stanley', WOOD, '2025-11-24', 349, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'รุ่น STHT51391', '1lkLEVJwXmQGm2tKbOmeMGuQ-Mar3VxHk', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie3cr52vpkxw', 'หค.3220-0801-003/2568', 'MAKITA เครื่องเจียร์ 9 นิ้ว 2000 วัตต์ รุ่น M9001B', 'MAKITA', WOOD, '2025-11-24', 3855, 'เงินบริจาค', 'ห้องงานไม้', 'นายจักรกฤษณ์ เพชรไชย', 3, '', 'เครื่องเจียรไฟฟ้า 9 นิ้ว เหมาะสำหรับงานหนัก มอเตอร์ประสิทธิภาพสูง', '1wVdfUhYsoiIMCcUB0rD0a3Iew0eVa3on', 'SCG', '', '', 'บริจาค', LOG_NOV25),
    mkItem('IT-mie5ub1k95ste', 'หค.7810-1201-001/2568', 'โต๊ะเทเบิลเทนนิส ขนาดมาตรฐานสากล', '', SPORT, '2025-10-31', 5000, 'เงินบริจาค', 'ห้องเรียนพลศึกษา', 'นายกิตติพงษ์ ไชยยะ', 3, '', 'กว้าง 1.525 ม. ยาว 2.747 ม. สูง 0.76 ม. พับเก็บได้ พร้อมล้อ PVC 2 นิ้ว', '1CQTY5RglxIjeb-ub2VMtM1rLMP3gdxD6', '', '', '', 'บริจาค'),
    mkItem('IT-mie5xx6crq5w8', 'หค.7810-1201-002/2568', 'โต๊ะเทเบิลเทนนิส ขนาดมาตรฐานสากล', '', SPORT, '2025-10-31', 5000, 'เงินบริจาค', 'ห้องเรียนพลศึกษา', 'นายกิตติพงษ์ ไชยยะ', 3, '', 'กว้าง 1.525 ม. ยาว 2.747 ม. สูง 0.76 ม. พับเก็บได้ พร้อมล้อ PVC 2 นิ้ว', '1m5uvkFN2wAL113w9vdRgVvEnESwSFlZd', '', '', '', 'บริจาค'),
    mkItem('IT-mimsvifdxn8sg', 'หค.3220-0302-004/2568', 'PUMPKIN สว่านกระแทกไร้สาย 10 มม. 12V', 'PUMPKIN', WOOD, '2025-12-01', 1540, 'เงินบริจาค', 'ห้องงานไม้', 'นายอนุพงษ์ อภัยรุณ', 3, '', 'แบตเตอรี่ 12V 1.5Ah แรงบิดสูงสุด 30 Nm ปรับแรงบิด 18+3 ระดับ', '1kphP3AdYTGFK1l9K5ZjfTwrnsEx6Vx7b', 'SCG', '', '', 'บริจาค'),
    mkItem('IT-mimszd63pj5az', 'หค.3220-0302-005/2568', 'PUMPKIN สว่านกระแทกไร้สาย 10 มม. 12V', 'PUMPKIN', WOOD, '2025-12-01', 1540, 'เงินบริจาค', 'ห้องงานไม้', 'นายอนุพงษ์ อภัยรุณ', 3, '', 'แบตเตอรี่ 12V 1.5Ah แรงบิดสูงสุด 30 Nm ปรับแรงบิด 18+3 ระดับ', '1Dp8FIu2yRA3sPIb_L3p652q4-f4XqrnY', 'SCG', '', '', 'บริจาค', LOG_DEC01),
    mkItem('IT-mimtcqp1jwqln', 'หค.3220-0302-008/2568', 'Pumpkin ค้อนหงอน ด้ามไฟเบอร์ เกรด A 27mm', 'Pumpkin', WOOD, '2025-12-01', 185, 'เงินบริจาค', 'ห้องงานไม้', 'นายอนุพงษ์ อภัยรุณ', 3, '', 'Pumpkin ค้อนหงอน ด้ามไฟเบอร์ เกรด A 27mm', '1giY0Bchaq6efVgad8bMmGtsvpXqokp93', 'SCG', '', '', 'บริจาค', LOG_DEC01),
    mkItem('IT-mimteshellt8o', 'หค.3220-0302-009/2568', 'Pumpkin ค้อนหงอน ด้ามไฟเบอร์ เกรด A 27mm', 'Pumpkin', WOOD, '2025-12-01', 185, 'เงินบริจาค', 'ห้องงานไม้', 'นายอนุพงษ์ อภัยรุณ', 3, '', 'Pumpkin ค้อนหงอน ด้ามไฟเบอร์ เกรด A 27mm', '1ti51P1LCZwBt8kRaHmWOz7dNXRMmx28i', 'SCG', '', '', 'บริจาค', LOG_DEC01),
    mkItem('IT-mimtgjxn9weuu', 'หค.3220-0302-010/2568', 'Pumpkin ค้อนหงอน ด้ามไฟเบอร์ เกรด A 27mm', 'Pumpkin', WOOD, '2025-12-01', 185, 'เงินบริจาค', 'ห้องงานไม้', 'นายอนุพงษ์ อภัยรุณ', 3, '', 'Pumpkin ค้อนหงอน ด้ามไฟเบอร์ เกรด A 27mm', '1rd5EUdzA_j2DNSkg4yLQ_1yYTLkm0jz2', 'SCG', '', '', 'บริจาค', LOG_DEC01),
    mkItem('IT-mimtyh4lmp4p1', 'หค.5210-1301-001/2568', 'STANLEY ตลับเมตร โกลบอลล์เทป 180 ปี', 'STANLEY', WOOD, '2025-12-01', 185, 'เงินบริจาค', 'ห้องงานไม้', 'นายอนุพงษ์ อภัยรุณ', 3, '', 'รุ่น STHT30496-180TH', '1tFBLpVpySA7O0KVTLKruiW2u7GXBGZL2', 'SCG', '', '', 'บริจาค', LOG_DEC01),
    mkItem('IT-mimu0emsfn78s', 'หค.5210-1301-002/2568', 'STANLEY ตลับเมตร โกลบอลล์เทป 180 ปี', 'STANLEY', WOOD, '2025-12-01', 185, 'เงินบริจาค', 'ห้องงานไม้', 'นายอนุพงษ์ อภัยรุณ', 3, '', 'STANLEY ตลับเมตร โกลบอลล์เทป 180 ปี', '1Ykksu-97_Fd3udfi2CeELn1FSx-lybNY', 'SCG', '', '', 'บริจาค', LOG_DEC01),
    mkItem('IT-mimu29nie7i7t', 'หค.5210-1301-003/2568', 'STANLEY ตลับเมตร โกลบอลล์เทป 180 ปี', 'STANLEY', WOOD, '2025-12-01', 185, 'เงินบริจาค', 'ห้องงานไม้', 'นายอนุพงษ์ อภัยรุณ', 3, '', 'STANLEY ตลับเมตร โกลบอลล์เทป 180 ปี', '1CTxeDy1XVzHdZ9QnbtVS_ghLX39AefWR', 'SCG', '', '', 'บริจาค', LOG_DEC01),
    mkItem('IT-mimu5xczjc5b2', 'หค.5210-1301-004/2568', 'ตลับเมตร STANLEY PowerLock 5m', 'STANLEY', WOOD, '2025-12-01', 260, 'เงินบริจาค', 'ห้องงานไม้', 'นายอนุพงษ์ อภัยรุณ', 3, '', 'ความแม่นยำ Class II โครงพลาสติก High Impact ABS ชุบโครเมียม', '1-ZRbfV8nEfc2EAYlUlIZW6jE0wMdoZVd', 'SCG', '', '', 'บริจาค', LOG_DEC01),
    mkItem('IT-mimu8kiymwfe9', 'หค.5210-1301-005/2568', 'ตลับเมตร STANLEY PowerLock 5m', 'STANLEY', WOOD, '2025-12-01', 260, 'เงินบริจาค', 'ห้องงานไม้', 'นายอนุพงษ์ อภัยรุณ', 3, '', 'ความแม่นยำ Class II โครงพลาสติก High Impact ABS ชุบโครเมียม', '1MU3wWbo0-Bw7ZloizJmewtfhUFpC6z_A', 'SCG', '', '', 'บริจาค', LOG_DEC01),
    mkItem('IT-mimuat9tooug4', 'หค.5210-1301-006/2568', 'ตลับเมตร STANLEY PowerLock 5m', 'STANLEY', WOOD, '2025-12-01', 260, 'เงินบริจาค', 'ห้องงานไม้', 'นายอนุพงษ์ อภัยรุณ', 3, '', 'ความแม่นยำ Class II โครงพลาสติก High Impact ABS ชุบโครเมียม', '1Nqt40DKJcVDLvOxOysXde2fA4RacIYW_', 'SCG', '', '', 'บริจาค', LOG_DEC01),
    mkItem('IT-mk4tduwuxaho7', 'หค.7440-0101-014/2568', 'คอมพิวเตอร์ตั้งโต๊ะ', 'Lenovo', ELEC, '2025-12-31', 1500, 'เงินงบประมาณ', 'ห้องเรียนพลศึกษา', 'นายกิตติพงษ์ ไชยะ', 3, '', '', '1mFEj8DsTcVxDe6g7Nn4CIkMJrEJPlqJE', '', '', '', 'ตกลงราคา'),
    mkItem('IT-mk4tf06zk286j', 'หค.7440-0101-015/2568', 'คอมพิวเตอร์ตั้งโต๊ะ', 'Lenovo', ELEC, '2025-12-31', 1500, 'เงินงบประมาณ', 'ชั้นประถมศึกษาปีที่ 5', 'นายปิยะพันธุ์ ขันไร่', 3, '', '', '1jdK_GvOCmcmWYf3Cis_t-fFE5Ds0DdCX', '', '', '', 'ตกลงราคา'),
    mkItem('IT-mk4tfvfa2wxyc', 'หค.7440-0101-016/2568', 'คอมพิวเตอร์ตั้งโต๊ะ', 'Lenovo', ELEC, '2025-12-31', 1500, 'เงินงบประมาณ', 'ชั้นประถมศึกษาปีที่ 6', 'นายปิยะพันธุ์ ขันไร่', 3, '', '', '1uEjHa6kdSwEelzgv4juDH_9-VS-pzhTn', '', '', '', 'ตกลงราคา'),
    mkItem('IT-mk4thdwjm5lxv', 'หค.7440-0101-017/2568', 'คอมพิวเตอร์ตั้งโต๊ะ', 'Lenovo', ELEC, '2025-12-31', 1500, 'เงินงบประมาณ', 'ห้องมัธยมศึกษาปีที่ 1', 'นายธนกฤต ปินตาสาย', 3, '', '', '1UY8PPvNY4Oq5iYNG8ldLD0fq13mQ0ATu', '', '', '', 'ตกลงราคา'),
    mkItem('IT-mk4tj4e33xnwr', 'หค.7440-0101-018/2568', 'คอมพิวเตอร์ตั้งโต๊ะ', 'Lenovo', ELEC, '2025-12-31', 1500, 'เงินงบประมาณ', 'ห้องมัธยมศึกษาปีที่ 2', 'นายจักรกฤษ เพชรไชย', 3, '', '', '15Ik2aXRGiJllLAM7Ulg84-721JPBmbxM', '', '', '', 'ตกลงราคา'),
    mkItem('IT-mk4tjwu5devy1', 'หค.7440-0101-019/2568', 'คอมพิวเตอร์ตั้งโต๊ะ', 'Lenovo', ELEC, '2025-12-31', 1500, 'เงินงบประมาณ', 'ห้องมัธยมศึกษาปีที่ 3', 'นายกิตติพงษ์ ไชยะ', 3, '', '', '1G2Q6hOQ75GXDXpm9tynz2O8KO-ZlhPxI', '', '', '', 'ตกลงราคา'),
    mkItem('IT-mk4trcvkb79vk', 'หค.4510-1801-001/2568', 'ถังน้ำไฟเบอร์กลาส', 'WAVE', SANITARY, '2026-01-04', 5800, 'เงินงบประมาณ', 'ห้องงานไม้', 'นายกิตติพงษ์ ไชยะ', 5, '', 'ผลิตจากไฟเบอร์กลาสเสริมใยแก้วคุณภาพสูง แข็งแรง ทนทาน ไม่เป็นสนิม ป้องกันตะไคร่น้ำได้ดี', '18sjxp1QVHSOq02h1CLWD5aiyIbn_buUr', '', '', '', 'ตกลงราคา'),
  ];
}

export function ensureAssetRegistryDefaults(db: PlatformDatabase): boolean {
  let changed = false;

  if (!db.assetIntegrationConfig) {
    db.assetIntegrationConfig = { ...DEFAULT_ASSET_INTEGRATION_CONFIG };
    changed = true;
  }
  if (!Array.isArray(db.assetTypes) || db.assetTypes.length === 0) {
    db.assetTypes = [...DEFAULT_ASSET_TYPES];
    changed = true;
  }
  if (!Array.isArray(db.assetLocations) || db.assetLocations.length === 0) {
    db.assetLocations = [...DEFAULT_ASSET_LOCATIONS];
    changed = true;
  }
  if (!Array.isArray(db.assetInspectionPeriods) || db.assetInspectionPeriods.length === 0) {
    db.assetInspectionPeriods = [...DEFAULT_INSPECTION_PERIODS];
    changed = true;
  }
  if (!Array.isArray(db.assetRepairRequests)) {
    db.assetRepairRequests = [...DEFAULT_REPAIR_REQUESTS];
    changed = true;
  }
  if (!Array.isArray(db.assetInspectionLogs)) {
    db.assetInspectionLogs = [...DEFAULT_INSPECTION_LOGS];
    changed = true;
  }
  if (!Array.isArray(db.assetRegistryItems) || db.assetRegistryItems.length === 0) {
    db.assetRegistryItems = createBanHatKhetRealAssets();
    changed = true;
  }
  if (!Array.isArray(db.assetReportSnapshots) || db.assetReportSnapshots.length === 0) {
    const items = db.assetRegistryItems;
    const totalValue = items.reduce((a, x) => a + (Number(x.assetPrice) || 0) * (Number(x.amount) || 1), 0);
    db.assetReportSnapshots = [
      {
        id: 'arpt-2569-001',
        reportCode: 'หค.พด.01/2569',
        reportType: 'SCHOOL_OVERVIEW_A4',
        titleTh: 'รายงานทะเบียนครุภัณฑ์ภาพรวมโรงเรียนบ้านหาดเค็ด ประจำปีงบประมาณ 2569',
        fiscalYear: '2569',
        filterSummary: 'ครุภัณฑ์ทั้งหมดในโรงเรียน (นำเข้าจากฐานข้อมูล Google Sheets เดิม)',
        totalItems: items.length,
        totalValue,
        normalCount: items.filter((i) => i.assetStatus === 'ใช้งานปกติ').length,
        damagedCount: items.filter((i) => i.assetStatus === 'ชำรุด').length,
        repairingCount: items.filter((i) => i.assetStatus === 'อยู่ระหว่างซ่อม').length,
        snapshotItems: items,
        createdBy: 'นายปิยะพันธุ์ ขันไร่',
        createdAt: new Date().toISOString(),
      },
    ];
    changed = true;
  }

  return changed;
}
