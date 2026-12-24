import { z } from 'zod';

export const RoleCodeSchema = z.enum([
  'SUPER_ADMIN',
  'EXECUTIVE',
  'MODULE_LEAD',
  'TEACHER_STAFF',
  'VIEWER_STUDENT',
]);

export const PillarGroupSchema = z.enum([
  'CLASSROOM',
  'INNOVATION',
  'PROCUREMENT',
  'GENERAL',
  'SYSTEM',
]);

export const MenuTypeSchema = z.enum(['INTERNAL', 'CUSTOM_PAGE', 'EXTERNAL_LINK']);
export const MenuScopeSchema = z.enum(['PUBLIC', 'ADMIN', 'BOTH']);
export const CmsContentTypeSchema = z.enum([
  'HERO_SLIDE',
  'NEWS',
  'ANNOUNCEMENT',
  'QUICK_LINK',
  'INNOVATION_APP',
]);

export const LoginSchema = z.object({
  username: z.string().min(2, 'กรุณาระบุชื่อผู้ใช้งาน').max(80),
  password: z.string().min(4, 'รหัสผ่านอย่างน้อย 4 ตัวอักษร').max(120),
});

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(10),
});

export const CustomFieldTypeSchema = z.enum([
  'text',
  'textarea',
  'number',
  'date',
  'select',
  'file',
  'gps',
]);

export const CustomFormFieldSchema = z.object({
  field_key: z.string().regex(/^[a-zA-Z0-9_]+$/, 'ใช้ตัวอักษรอังกฤษ ตัวเลข หรือ _ เท่านั้น'),
  label_th: z.string().min(1, 'กรุณาระบุชื่อฟิลด์ภาษาไทย'),
  type: CustomFieldTypeSchema,
  required: z.boolean().default(false),
  options: z.array(z.string()).optional(),
  placeholder: z.string().optional(),
});

export const LmsUnitSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  gradeLevel: z.string().max(40).default('ทุกชั้น'),
  description: z.string().max(1000).default(''),
  resourceType: z.enum(['LESSON', 'WORKSHEET', 'VIDEO', 'QUIZ', 'ASSIGNMENT', 'LINK']).default('LESSON'),
  resourceUrl: z.string().max(1000).default(''),
  hours: z.number().min(0).max(200).default(1),
});

export const DynamicPageConfigSchema = z
  .object({
    subtitle: z.string().optional(),
    badgeText: z.string().optional(),
    badgeColor: z.string().optional(),
    iconGradient: z.string().optional(),
    externalUrl: z.string().optional(),
    openInNewTab: z.boolean().optional(),
    pageTemplate: z.enum(['FORM_CRUD', 'LMS_COURSE', 'CMS_ARTICLE', 'IFRAME_EMBED']).optional(),
    embedUrl: z.string().optional(),
    cmsHtmlContent: z.string().optional(),
    lmsUnits: z.array(LmsUnitSchema).optional(),
    fields: z.array(CustomFormFieldSchema).default([]),
  })
  .passthrough();

export const CreateMenuSchema = z.object({
  parent_id: z.string().nullable().optional(),
  pillar_group: PillarGroupSchema,
  title_th: z.string().min(1, 'กรุณาระบุชื่อเมนูภาษาไทย').max(120),
  title_en: z.string().max(120).optional().default(''),
  slug: z
    .string()
    .min(2, 'Slug อย่างน้อย 2 ตัวอักษร')
    .max(100)
    .regex(/^[a-z0-9-]+$/, 'Slug ต้องเป็นตัวพิมพ์เล็ก ตัวเลข หรือขีดกลาง (-)'),
  route_path: z.string().min(1, 'กรุณาระบุ Route Path').max(200),
  icon_name: z.string().min(1).max(60).default('Folder'),
  sort_order: z.number().int().min(0).default(0),
  is_visible: z.boolean().default(true),
  is_system_locked: z.boolean().default(false),
  allowed_role_codes: z.array(RoleCodeSchema).min(1, 'ต้องเลือกสิทธิ์อย่างน้อย 1 ระดับ'),
  menu_type: MenuTypeSchema.default('INTERNAL'),
  menu_scope: MenuScopeSchema.default('ADMIN'),
  config_json: DynamicPageConfigSchema.nullable().optional(),
});

export const UpdateMenuSchema = CreateMenuSchema.partial();

export const ReorderMenusSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        parent_id: z.string().nullable().optional(),
        sort_order: z.number().int().min(0),
      })
    )
    .min(1),
});

export const AttendanceEntrySchema = z.object({
  classroomId: z.string().min(1),
  attendanceDate: z.string().min(8),
  periodNumber: z.number().int().min(1).max(10).default(1),
  entries: z
    .array(
      z.object({
        studentId: z.string().min(1),
        status: z.enum(['PRESENT', 'LATE', 'SICK', 'PERSONAL', 'ABSENT']),
        remark: z.string().max(300).optional(),
      })
    )
    .min(1),
});

export const UpsertGradebookSchema = z.object({
  courseId: z.string().min(1),
  studentId: z.string().min(1),
  indicatorScoresJson: z.record(z.string(), z.number().min(0).max(100)),
  formativeTotal: z.number().min(0).max(100),
  midtermScore: z.number().min(0).max(100),
  finalScore: z.number().min(0).max(100),
  traitsLevel: z.number().int().min(0).max(3).default(3),
  rtwLevel: z.number().int().min(0).max(3).default(3),
  specialStatus: z.enum(['NONE', 'ร', 'มส']).default('NONE'),
});

export const HomeVisitSchema = z.object({
  studentId: z.string().min(1),
  visitDate: z.string().min(8),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  addressText: z.string().max(500).default(''),
  summaryNote: z.string().min(2).max(2000),
  photoUrlsJson: z.array(z.string()).default([]),
  sdqRiskLevel: z.enum(['NORMAL', 'RISK', 'PROBLEM']).default('NORMAL'),
});

export const InnovationProjectSchema = z.object({
  code: z.string().min(2).max(50),
  title: z.string().min(2).max(240),
  category: z.enum(['STEM', 'AI', 'TEACHING_MEDIA', 'LOCAL_WISDOM', 'NONG_LYCHEE']),
  projectGroup: z.string().max(120).default('นวัตกรรมสถานศึกษา'),
  summary: z.string().min(5),
  pdcaProgress: z.number().int().min(0).max(100).default(75),
  pdcaJson: z.object({
    plan: z.string().default(''),
    do: z.string().default(''),
    check: z.string().default(''),
    act: z.string().default(''),
  }),
  obecStandardsTags: z.array(z.string()).default([]),
  vpaIndicator: z.string().max(200).default(''),
  academicYear: z.string().default('2569'),
  isPublicShowcase: z.boolean().default(false),
  coverImageUrl: z.string().optional(),
  awardsJson: z
    .array(z.object({ level: z.string(), title: z.string(), year: z.string() }))
    .default([]),
  status: z.enum(['DRAFT', 'ACTIVE', 'PUBLISHED', 'ARCHIVED']).default('ACTIVE'),
});

export const EgpWorkflowStepSchema = z.enum([
  'DRAFT',
  'SPEC_APPOINTED',
  'PURCHASE_REPORT',
  'INSPECTOR_APPOINTED',
  'EGP_RECORDED',
  'PO_ISSUED',
  'INSPECTED',
  'CONFIRMED_DONE',
]);

export const ProcurementItemLineSchema = z.object({
  itemName: z.string().min(1),
  specification: z.string().default(''),
  brandModel: z.string().default(''),
  qty: z.number().positive(),
  unit: z.string().min(1),
  unitPrice: z.number().nonnegative(),
  note: z.string().default(''),
});

export const ProcurementRequestSchema = z.object({
  sequenceNo: z.number().int().min(1).optional(),
  fiscalYear: z.string().max(10).default('2570'),
  poNumber: z.string().min(1).max(60),
  memoSeries: z.string().max(120).default(''),
  orderSeries: z.string().max(120).default(''),
  bookVolume: z.string().max(40).default('01/2570'),
  pageRange: z.string().max(40).default('1-10'),
  egpProjectNo: z.string().max(50).default(''),
  egpContractControlNo: z.string().max(50).default(''),
  egpInspectControlNo: z.string().max(50).default(''),
  title: z.string().min(2).max(300),
  method: z.enum(['SPECIFIC', 'EBIDDING', 'SELECTION']).default('SPECIFIC'),
  budgetSource: z.string().min(1).max(200),
  vendorName: z.string().min(1).max(240),
  vendorTaxId: z.string().max(30).default(''),
  vendorAddress: z.string().max(400).default(''),
  vendorPhone: z.string().max(60).default(''),
  deliveryDays: z.number().int().min(1).max(365).default(5),
  docDateTh: z.string().max(80).default(''),
  specDateTh: z.string().max(80).default(''),
  orderDateTh: z.string().max(80).default(''),
  poDateTh: z.string().max(80).default(''),
  inspectDateTh: z.string().max(80).default(''),
  egpStep: EgpWorkflowStepSchema.default('DRAFT'),
  isConfirmedSaved: z.boolean().default(false),
  poCustomBody: z.string().default(''),
  poWebSourceText: z.string().default(''),
  variableMapJson: z.record(z.string(), z.string()).default({}),
  itemsJson: z.array(ProcurementItemLineSchema).min(1),
  committeeJson: z.object({
    specMaker: z.string().default(''),
    inspectorChair: z.string().default(''),
    inspectors: z.array(z.string()).default([]),
  }),
});

export const ProcurementCodeRecordSchema = z.object({
  sequenceNo: z.number().int().min(1).default(1),
  fiscalYear: z.string().max(10).default('2570'),
  bookVolume: z.string().max(40).default('01/2570'),
  pageRange: z.string().max(40).default('1-10'),
  memoSeries: z.string().max(120).default(''),
  orderSeries: z.string().max(120).default(''),
  poNumber: z.string().max(60).default(''),
  egpProjectNo: z.string().max(60).default(''),
  egpContractControlNo: z.string().max(60).default(''),
  egpInspectControlNo: z.string().max(60).default(''),
  projectTitle: z.string().max(300).default(''),
  docDateTh: z.string().max(80).default(''),
  amount: z.number().nonnegative().default(0),
  status: z.enum(['USED', 'RESERVED', 'VOID']).default('USED'),
  sourceType: z.enum(['MANUAL', 'AI_BOOK_SCAN', 'PROJECT_SYNC']).default('MANUAL'),
  linkedProcurementId: z.string().optional(),
  note: z.string().max(400).default(''),
});

export const ProcurementVariableSlotSchema = z.object({
  variableKey: z
    .string()
    .min(2)
    .max(80)
    .regex(/^[a-zA-Z0-9_]+$/, 'ใช้ตัวอักษรอังกฤษ ตัวเลข หรือ _ เท่านั้น'),
  labelTh: z.string().min(1).max(160),
  sectionName: z.string().min(1).max(160),
  pageAnchor: z.string().max(80).default('หน้า 1'),
  highlightColor: z.string().max(20).default('#EF4444'),
  dataType: z.enum(['TEXT', 'THAI_NUMBER', 'DATE_TH', 'CURRENCY', 'TABLE']).default('TEXT'),
  sampleValue: z.string().max(300).default(''),
  dbColumnPath: z.string().max(120).default(''),
  isRequired: z.boolean().default(true),
});

export const PoTemplatePresetSchema = z.object({
  name: z.string().min(2).max(200),
  sourceType: z.enum(['OBEC_SPECIFIC', 'CUSTOM_DOC', 'CUSTOM_PDF']).default('OBEC_SPECIFIC'),
  headerLine: z.string().max(300).default('ใบสั่งซื้อ (วิธีเฉพาะเจาะจง - แบบ สพฐ.)'),
  templateBody: z.string().min(10),
  footerTerms: z.string().default(''),
  keywordsJson: z.array(z.string()).default([]),
});

export const AssetItemSchema = z.object({
  assetCode: z.string().min(2).max(80),
  name: z.string().min(1).max(240),
  brandModel: z.string().max(160).default(''),
  category: z.string().min(1).max(160),
  assetKind: z.enum(['DURABLE_ASSET', 'CONSUMABLE_SUPPLY']).default('DURABLE_ASSET'),
  qty: z.number().int().nonnegative().default(1),
  unit: z.string().min(1).default('เครื่อง'),
  unitPrice: z.number().nonnegative(),
  location: z.string().min(1).max(160),
  custodianName: z.string().min(1).max(160),
  budgetSource: z.string().default('เงินงบประมาณ'),
  acquiredDate: z.string().min(4),
  conditionStatus: z.enum(['NORMAL', 'DAMAGED', 'REPAIRING', 'DISPOSED']).default('NORMAL'),
});

export const SchoolProjectTaskSchema = z.object({
  code: z.string().min(2).max(60),
  pillarTag: z.enum(['GENERAL_DUTY', 'SCHOOL_PROJECT', 'SONY_TFP', 'OFFICIAL_ORDER']),
  title: z.string().min(2).max(240),
  description: z.string().default(''),
  obecStandard: z.enum(['STD_1_LEARNER', 'STD_2_MANAGEMENT', 'STD_3_TEACHING', 'OTHER']).default('STD_2_MANAGEMENT'),
  budgetAmount: z.number().nonnegative().default(0),
  spentAmount: z.number().nonnegative().default(0),
  kanbanStatus: z.enum(['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE']).default('TODO'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
  dueDate: z.string().optional(),
  orderNumber: z.string().max(100).optional(),
  customFields: z.record(z.string(), z.unknown()).optional(),
});

export const SiteThemeConfigSchema = z.object({
  primaryColor: z.string().max(30).default('#4F46E5'),
  accentColor: z.string().max(30).default('#FF5200'),
  headerStyle: z.enum(['glass', 'solid', 'gradient']).default('glass'),
  defaultMode: z.enum(['light', 'dark']).default('light'),
  fontFamily: z.string().max(120).default('Sukhumvit Set'),
});

export const HeaderNavMenuItemSchema = z.object({
  id: z.string().min(1).max(80),
  labelTh: z.string().min(1, 'กรุณาระบุชื่อเมนูหัวเว็บ').max(120),
  url: z.string().min(1, 'กรุณาระบุลิงก์หรือเส้นทาง').max(1000),
  iconName: z.string().max(50).default('Globe'),
  badgeText: z.string().max(30).default(''),
  colorTheme: z
    .enum(['indigo', 'emerald', 'amber', 'rose', 'sky', 'violet', 'slate'])
    .default('indigo'),
  openInNewTab: z.boolean().default(false),
  enabled: z.boolean().default(true),
});

export type HeaderNavMenuItem = z.infer<typeof HeaderNavMenuItemSchema>;

export const DEFAULT_HEADER_NAV_MENUS: HeaderNavMenuItem[] = [
  {
    id: 'hdr-showcase',
    labelTh: 'คลังนวัตกรรม & สื่อเรียน',
    url: '/showcase',
    iconName: 'LayoutGrid',
    badgeText: 'สาธารณะ',
    colorTheme: 'indigo',
    openInNewTab: false,
    enabled: true,
  },
  {
    id: 'hdr-talent',
    labelTh: 'วัดแวว 8 ด้าน สพฐ.',
    url: '/talent-kiosk',
    iconName: 'Sparkles',
    badgeText: '',
    colorTheme: 'violet',
    openInNewTab: false,
    enabled: true,
  },
  {
    id: 'hdr-smart-farm',
    labelTh: 'Smart Farm IoT ม.3',
    url: '/smart-farm',
    iconName: 'Sprout',
    badgeText: 'LIVE',
    colorTheme: 'emerald',
    openInNewTab: false,
    enabled: true,
  },
  {
    id: 'hdr-christmas-randomizer',
    labelTh: 'สุ่มคริสต์มาส & กิจกรรม',
    url: '/randomizer',
    iconName: 'Gift',
    badgeText: 'XMAS',
    colorTheme: 'rose',
    openInNewTab: false,
    enabled: true,
  },
  {
    id: 'hdr-lychee',
    labelTh: 'น้องลิ้นจี่ AI',
    url: '/lychee',
    iconName: 'Bot',
    badgeText: '',
    colorTheme: 'rose',
    openInNewTab: true,
    enabled: true,
  },
];

export const SiteHeaderConfigSchema = z.object({
  showTopBar: z.boolean().default(true),
  announcementText: z.string().max(300).default(''),
  announcementLink: z.string().max(500).default('/showcase'),
  showSearch: z.boolean().default(true),
  showThemeToggle: z.boolean().default(true),
  loginButtonLabel: z.string().max(80).default('เข้าสู่ระบบบุคลากร'),
  headerMenus: z.array(HeaderNavMenuItemSchema).max(20).default(DEFAULT_HEADER_NAV_MENUS),
  showSystemPublicMenus: z.boolean().default(false),
  showcaseDefaultView: z.enum(['IOS_ICONS', 'FLAT_CARDS']).default('IOS_ICONS'),
});

export const SiteFooterSocialLinksSchema = z.object({
  facebook: z.string().max(300).default(''),
  line: z.string().max(300).default(''),
  youtube: z.string().max(300).default(''),
  tiktok: z.string().max(300).default(''),
});

export const SiteFooterExternalLinkSchema = z.object({
  label: z.string().min(1).max(160),
  url: z.string().min(1).max(300),
});

export const SiteAuthorCreditSchema = z.object({
  showCredit: z.boolean().default(true),
  prefixText: z.string().max(100).default('ออกแบบและพัฒนาโดย'),
  authorName: z.string().max(150).default('นายปิยะพันธุ์ ขันไร่'),
  authorRole: z.string().max(200).default('ครูชำนาญการ โรงเรียนบ้านหาดเค็ด'),
  authorUrl: z.string().max(300).default(''),
  copyrightText: z.string().max(120).default('สงวนลิขสิทธิ์'),
  systemVersion: z.string().max(40).default('v3.0.0'),
});

export const SiteFooterConfigSchema = z.object({
  aboutText: z.string().max(600).default(''),
  address: z.string().max(300).default(''),
  phone: z.string().max(60).default(''),
  email: z.string().max(120).default(''),
  googleMapsUrl: z.string().max(400).default(''),
  socialLinks: SiteFooterSocialLinksSchema.default({
    facebook: '',
    line: '',
    youtube: '',
    tiktok: '',
  }),
  externalLinks: z.array(SiteFooterExternalLinkSchema).default([]),
  authorCredit: SiteAuthorCreditSchema.default({
    showCredit: true,
    prefixText: 'ออกแบบและพัฒนาโดย',
    authorName: 'นายปิยะพันธุ์ ขันไร่',
    authorRole: 'ครูชำนาญการ โรงเรียนบ้านหาดเค็ด',
    authorUrl: '',
    copyrightText: 'สงวนลิขสิทธิ์',
    systemVersion: 'v3.0.0',
  }),
});

export const SiteSeoConfigSchema = z.object({
  metaTitle: z.string().max(200).default('ระบบบริหารจัดการและนวัตกรรมครูมืออาชีพ'),
  metaDescription: z.string().max(500).default(''),
  keywords: z.array(z.string().max(80)).default([]),
});

export const WelcomePopupQuickLinkSchema = z.object({
  id: z.string().min(1).max(80),
  labelTh: z.string().min(1, 'กรุณาระบุชื่อปุ่มลิงก์').max(120),
  descriptionTh: z.string().max(180).default(''),
  url: z.string().min(1, 'กรุณาระบุลิงก์ URL หรือเส้นทางเมนู').max(500),
  iconName: z.string().max(50).default('Sparkles'),
  colorTheme: z.enum(['indigo', 'emerald', 'amber', 'rose', 'sky', 'violet']).default('indigo'),
  openInNewTab: z.boolean().default(false),
  enabled: z.boolean().default(true),
});

export const WelcomePopupSlideSchema = z.object({
  id: z.string().min(1).max(80),
  imageUrl: z.string().min(1).max(2_000_000),
  titleTh: z.string().max(160).default(''),
  captionTh: z.string().max(300).default(''),
  linkUrl: z.string().max(500).default(''),
  openInNewTab: z.boolean().default(false),
});

export const PhotoSlidePopupRuleSchema = z.object({
  id: z.string().min(1).max(80),
  enabled: z.boolean().default(true),
  titleTh: z.string().min(1, 'กรุณาระบุชื่อหัวข้อป๊อปอัปสไลด์ภาพ').max(200),
  subtitleTh: z.string().max(300).default(''),
  badgeText: z.string().max(80).default('PHOTO SLIDE · ประชาสัมพันธ์'),
  targetRoute: z.string().min(1).max(200).default('/'),
  matchMode: z.enum(['EXACT', 'PREFIX']).default('EXACT'),
  showAfterWelcome: z.boolean().default(true),
  dismissMode: z.enum(['ONCE_PER_DAY', 'ALWAYS']).default('ONCE_PER_DAY'),
  autoSlide: z.boolean().default(true),
  slideIntervalSec: z.number().min(2).max(60).default(5),
  slides: z.array(WelcomePopupSlideSchema).max(20).default([]),
});

export type PhotoSlidePopupRule = z.infer<typeof PhotoSlidePopupRuleSchema>;

export const PHOTO_SLIDE_TARGET_ROUTES: Array<{ route: string; labelTh: string; group: string }> = [
  { route: '/', labelTh: 'หน้าแรก / หน้าเข้าสู่ระบบ (แสดงเป็นหน้าต่างที่ 2 ต่อจากป๊อปอัปข้อความ)', group: 'สาธารณะ' },
  { route: '/showcase', labelTh: 'คลังนวัตกรรมสาธารณะ & แอป iOS (/showcase · ไม่ต้องล็อกอิน)', group: 'สาธารณะ' },
  { route: '/smart-farm', labelTh: 'Smart Farm IoT ม.3 หน้าบ้าน (/smart-farm)', group: 'สาธารณะ' },
  { route: '/randomizer', labelTh: 'สุ่มคริสต์มาส & กิจกรรมโรงเรียนบ้านหาดเค็ด (/randomizer)', group: 'สาธารณะ' },
  { route: '/talent-kiosk', labelTh: 'ระบบวัดแวว 8 ด้าน สพฐ. (/talent-kiosk)', group: 'สาธารณะ' },
  { route: '/dashboard', labelTh: 'หน้าหลักแดชบอร์ดครู (/dashboard)', group: 'ระบบงานครู' },
  { route: '/innovation', labelTh: 'งานนวัตกรรม & น้องลิ้นจี่ (/innovation)', group: 'งานนวัตกรรม' },
  { route: '/innovation/iot-farm', labelTh: 'ระบบรดน้ำผัก IoT KidBright หลังบ้าน (/innovation/iot-farm)', group: 'งานนวัตกรรม' },
  { route: '/innovation/talent-screening', labelTh: 'ระบบวัดแววความสามารถพิเศษ (/innovation/talent-screening)', group: 'งานนวัตกรรม' },
  { route: '/innovation/soar-analysis', labelTh: 'วิเคราะห์ SOAR / SAR (/innovation/soar-analysis)', group: 'งานนวัตกรรม' },
  { route: '/classroom', labelTh: 'งานธุรการชั้นเรียนทั้งหมด (/classroom · ใช้ร่วมกับโหมดรวมหน้าย่อย)', group: 'งานธุรการชั้นเรียน' },
  { route: '/classroom/pp5-hub', labelTh: 'ศูนย์เอกสาร ปพ.5 / ปพ.6 (/classroom/pp5-hub)', group: 'งานธุรการชั้นเรียน' },
  { route: '/classroom/savings', labelTh: 'บันทึกการออมเงินนักเรียน (/classroom/savings)', group: 'งานธุรการชั้นเรียน' },
  { route: '/classroom/health-milk', labelTh: 'บันทึกการดื่มนม & แปรงฟัน (/classroom/health-milk)', group: 'งานธุรการชั้นเรียน' },
  { route: '/classroom/home-visits-gis', labelTh: 'เยี่ยมบ้าน GIS & ประเมิน SDQ (/classroom/home-visits-gis)', group: 'งานธุรการชั้นเรียน' },
  { route: '/classroom/project-reports', labelTh: 'รายงานผลการดำเนินงานโครงการ (/classroom/project-reports)', group: 'งานธุรการชั้นเรียน' },
  { route: '/classroom/academic-calendar', labelTh: 'ปฏิทินปีการศึกษา & วPA (/classroom/academic-calendar)', group: 'งานธุรการชั้นเรียน' },
  { route: '/classroom/student-id-cards', labelTh: 'ทำบัตรประจำตัวนักเรียน (/classroom/student-id-cards)', group: 'งานธุรการชั้นเรียน' },
  { route: '/procurement', labelTh: 'งานพัสดุ & e-GP (/procurement)', group: 'งานพัสดุ & บริหาร' },
  { route: '/general', labelTh: 'งานบริหารทั่วไป & Sony TFP (/general)', group: 'งานพัสดุ & บริหาร' },
];

export const DEFAULT_WELCOME_POPUP_QUICK_LINKS: Array<z.infer<typeof WelcomePopupQuickLinkSchema>> = [
  {
    id: 'wp-link-talent',
    labelTh: 'วัดแววความสามารถพิเศษ 8 ด้าน',
    descriptionTh: 'เด็กเข้าทำแบบสำรวจ สพฐ. ได้เองทันที (มีเสียงอ่าน)',
    url: '/talent-kiosk',
    iconName: 'Sparkles',
    colorTheme: 'violet',
    openInNewTab: false,
    enabled: true,
  },
  {
    id: 'wp-link-smart-farm',
    labelTh: 'Smart Farm IoT ม.3 (เรียลไทม์)',
    descriptionTh: 'ดูผลเซนเซอร์ วิเคราะห์พืช 7 วัน & ล็อกอินนักเรียนสั่งรดน้ำ',
    url: '/smart-farm',
    iconName: 'Sprout',
    colorTheme: 'emerald',
    openInNewTab: false,
    enabled: true,
  },
  {
    id: 'wp-link-christmas-randomizer',
    labelTh: 'สุ่มคริสต์มาส & กิจกรรมบ้านหาดเค็ด',
    descriptionTh: '14 ฉากคริสต์มาส-ปีใหม่ + วงล้อ/กาชาปอง ดึงชื่อนักเรียน & กลุ่มตัวอย่าง ไม่ต้องล็อกอิน',
    url: '/randomizer',
    iconName: 'Gift',
    colorTheme: 'rose',
    openInNewTab: false,
    enabled: true,
  },
  {
    id: 'wp-link-lychee',
    labelTh: 'คุยกับน้องลิ้นจี่ AI โรงเรียน',
    descriptionTh: 'ผู้ช่วยอัจฉริยะตอบคำถามและข้อมูลโรงเรียนบ้านหาดเค็ด',
    url: '/lychee',
    iconName: 'Bot',
    colorTheme: 'rose',
    openInNewTab: true,
    enabled: true,
  },
  {
    id: 'wp-link-showcase',
    labelTh: 'คลังนวัตกรรม & ข่าวสาธารณะ',
    descriptionTh: 'ชมผลงานนักเรียนและข่าวสารโดยไม่ต้องเข้าสู่ระบบ',
    url: '/showcase',
    iconName: 'Globe',
    colorTheme: 'emerald',
    openInNewTab: false,
    enabled: true,
  },
];

export const SiteWelcomePopupConfigSchema = z.object({
  enabled: z.boolean().default(true),
  badgeText: z.string().max(120).default('KRUPOCK.COM · SMART SCHOOL PLATFORM'),
  titleTh: z
    .string()
    .max(200)
    .default('ยินดีต้อนรับสู่ KRUPOCK.COM'),
  subtitleTh: z
    .string()
    .max(260)
    .default('แพลตฟอร์มบริหารจัดการงานโรงเรียนและนวัตกรรมการศึกษา โรงเรียนบ้านหาดเค็ด (สพฐ.)'),
  descriptionTh: z
    .string()
    .max(1200)
    .default(
      'บูรณาการงานธุรการชั้นเรียน ปพ.5 บันทึกออมเงิน ดื่มนม-สุขภาพ เยี่ยมบ้าน GIS นวัตกรรมวัดแววความสามารถพิเศษ น้องลิ้นจี่ AI และงานพัสดุ e-GP ครบจบในระบบเดียว'
    ),
  creatorNameTh: z.string().max(160).default('นายปิยะพันธุ์ ขันไร่'),
  creatorPositionTh: z
    .string()
    .max(220)
    .default('ครู วิทยฐานะครูชำนาญการ · โรงเรียนบ้านหาดเค็ด สพป.น่าน เขต 1'),
  creatorPhotoUrl: z.string().max(2_000_000).default(''),
  primaryCtaLabel: z.string().max(80).default('เข้าสู่เว็บไซต์'),
  secondaryCtaLabel: z.string().max(80).default('เข้าสู่ระบบสำหรับคุณครู'),
  quickLinks: z.array(WelcomePopupQuickLinkSchema).max(12).default(DEFAULT_WELCOME_POPUP_QUICK_LINKS),
  slides: z.array(WelcomePopupSlideSchema).max(20).default([]),
  autoSlide: z.boolean().default(true),
  slideIntervalSec: z.number().min(2).max(60).default(5),
  photoSlidePopups: z.array(PhotoSlidePopupRuleSchema).max(20).default([]),
});

export const UpdateSiteSettingsSchema = z.object({
  site_name_th: z.string().min(1).max(200).optional(),
  site_name_en: z.string().max(200).optional(),
  tagline_th: z.string().max(255).optional(),
  organization_name_th: z.string().max(200).optional(),
  director_name_th: z.string().max(150).optional(),
  active_academic_year: z.string().regex(/^\d{4}$/).optional(),
  active_semester: z.enum(['1', '2']).optional(),
  show_room_number: z.boolean().optional(),
  logo_light_url: z.string().max(2_000_000).nullable().optional(),
  logo_dark_url: z.string().max(2_000_000).nullable().optional(),
  favicon_url: z.string().max(2_000_000).nullable().optional(),
  og_image_url: z.string().max(2_000_000).nullable().optional(),
  theme_config: SiteThemeConfigSchema.partial().optional(),
  header_config: SiteHeaderConfigSchema.partial().optional(),
  footer_config: SiteFooterConfigSchema.partial().optional(),
  seo_config: SiteSeoConfigSchema.partial().optional(),
  welcome_popup: SiteWelcomePopupConfigSchema.partial().optional(),
});

export const IosIconGradientSchema = z.enum([
  'ios-blue',
  'ios-emerald',
  'ios-orange',
  'ios-purple',
  'ios-pink',
  'ios-teal',
  'ios-amber',
  'ios-indigo',
  'ios-slate',
]);

export type IosIconGradient = z.infer<typeof IosIconGradientSchema>;

export const CmsDisplayStyleSchema = z.enum(['IOS_ICON', 'FLAT_CARD', 'BOTH']);
export type CmsDisplayStyle = z.infer<typeof CmsDisplayStyleSchema>;

export const CreateCmsContentSchema = z.object({
  content_type: CmsContentTypeSchema,
  title_th: z.string().min(1, 'กรุณาระบุหัวข้อภาษาไทย').max(255),
  summary_th: z.string().max(2000).optional().default(''),
  body_html: z.string().max(50_000).optional().default(''),
  cover_image_url: z.string().max(2_000_000).optional().default(''),
  action_url: z.string().max(2000).optional().default(''),
  icon_name: z.string().max(60).optional().default('Sparkles'),
  icon_gradient: IosIconGradientSchema.optional().default('ios-indigo'),
  display_style: CmsDisplayStyleSchema.optional().default('BOTH'),
  badge_text: z.string().max(40).optional().default(''),
  category_tag: z.string().max(80).optional().default(''),
  open_in_new_tab: z.boolean().optional().default(true),
  sort_order: z.number().int().min(0).default(0),
  is_pinned: z.boolean().default(false),
  is_published: z.boolean().default(true),
  published_at: z.string().optional(),
});

export const UpdateCmsContentSchema = CreateCmsContentSchema.partial();

export const LycheeVoiceProviderSchema = z.enum(['AUTO', 'GEMINI_TTS', 'BROWSER_THAI']);
export const LycheeKnowledgeSourceSchema = z.enum([
  'SCHOOL_CORE',
  'CREATOR_INFO',
  'ADMIN_UPLOAD',
  'GOOGLE_DRIVE',
  'CONVERSATION_QA',
]);
export const LycheeMatchSourceSchema = z.enum([
  'KNOWLEDGE_BASE',
  'GEMINI_RAG',
  'SIRI_GENERAL',
  'SMART_FALLBACK',
]);

export const UpdateLycheeConfigSchema = z.object({
  mascot_name_th: z.string().min(1).max(100).optional(),
  mascot_role_th: z.string().max(200).optional(),
  avatar_url: z.string().max(2_000_000).optional(),
  greeting_th: z.string().min(1).max(1000).optional(),
  system_prompt_th: z.string().min(10).max(4000).optional(),
  voice_provider: LycheeVoiceProviderSchema.optional(),
  gemini_voice_name: z.string().min(1).max(60).optional(),
  custom_voice_id: z.string().max(120).optional(),
  voice_style_prompt: z.string().max(500).optional(),
  speech_pitch: z.number().min(0.6).max(2.0).optional(),
  speech_rate: z.number().min(0.6).max(1.8).optional(),
  auto_speak: z.boolean().optional(),
  siri_general_mode: z.boolean().optional(),
  google_drive_folder_url: z.string().max(500).optional(),
});

export const CreateLycheeKnowledgeSchema = z.object({
  source_type: LycheeKnowledgeSourceSchema.default('ADMIN_UPLOAD'),
  category: z.string().min(1).max(80).default('ข้อมูลโรงเรียน'),
  title: z.string().min(1, 'กรุณาระบุหัวข้อความรู้').max(255),
  content: z.string().min(2, 'กรุณาระบุเนื้อหาความรู้').max(50_000),
  keywords: z.array(z.string().max(80)).default([]),
  source_url: z.string().max(500).optional().default(''),
  drive_file_id: z.string().max(160).optional().default(''),
  is_active: z.boolean().default(true),
  priority: z.number().int().min(1).max(100).default(70),
});

export const UpdateLycheeKnowledgeSchema = CreateLycheeKnowledgeSchema.partial();

export const LycheeChatRequestSchema = z.object({
  sessionId: z.string().min(1).max(100).optional(),
  message: z.string().min(1, 'กรุณาพิมพ์หรือพูดคำถามภาษาไทย').max(2000),
  speakerName: z.string().max(120).optional().default('นักเรียน/ผู้เยี่ยมชม'),
  studentGrade: z.string().max(40).optional().default('ทั่วไป'),
  includeAudio: z.boolean().optional().default(true),
  apiKey: z.string().max(200).optional(),
});

export const LycheeTtsRequestSchema = z.object({
  text: z.string().min(1).max(1500),
  voiceName: z.string().max(120).optional(),
  stylePrompt: z.string().max(400).optional(),
  apiKey: z.string().max(200).optional(),
});

export const LycheeDriveImportSchema = z.object({
  urlOrFileId: z.string().min(5, 'กรุณาระบุลิงก์ Google Drive หรือ File ID').max(500),
  title: z.string().max(255).optional(),
  category: z.string().max(80).optional().default('เอกสาร Google Drive'),
  keywords: z.array(z.string().max(80)).optional().default([]),
});

export type LycheeVoiceProvider = z.infer<typeof LycheeVoiceProviderSchema>;
export type LycheeKnowledgeSource = z.infer<typeof LycheeKnowledgeSourceSchema>;
export type LycheeMatchSource = z.infer<typeof LycheeMatchSourceSchema>;
export type UpdateLycheeConfigInput = z.infer<typeof UpdateLycheeConfigSchema>;
export type CreateLycheeKnowledgeInput = z.infer<typeof CreateLycheeKnowledgeSchema>;
export type UpdateLycheeKnowledgeInput = z.infer<typeof UpdateLycheeKnowledgeSchema>;

// ---------------------------------------------------------------------------
// Section 10: OBEC Academic Documents (ปพ.4-8 / อบ.1-3) & Weekly Pen Attendance
// ---------------------------------------------------------------------------
export const AcademicDocTypeSchema = z.enum([
  'PP5_SUBJECT',
  'PP5_CLASSROOM',
  'PP5_P13_2568',
  'PP1_COMPARE_2568',
  'PP6_INDIVIDUAL',
  'PP4_TRAITS',
  'PP7_CERT',
  'PP8_PROFILE',
  'OB1_DEV',
  'OB2_BOOK',
  'OB3_SUMMARY',
  'OB1_2568',
  'OB2_2568',
  'OB3_2568',
]);

export const AttendancePenCodeSchema = z.enum([
  'PRESENT',
  'LATE',
  'SICK',
  'PERSONAL',
  'ABSENT',
]);

export const Pp5IndicatorSchema = z.object({
  id: z.string().min(1),
  orderNo: z.number().int().min(1),
  code: z.string().max(60).default(''),
  description: z.string().min(1).max(600),
  maxScore: z.number().min(0).max(100).default(15),
});

export const Pp5StudentRowSchema = z.object({
  id: z.string().min(1),
  no: z.number().int().min(1),
  studentCode: z.string().max(40).default(''),
  fullName: z.string().min(1).max(160),
  attendedHours: z.number().min(0).max(400).default(20),
  indicatorScores: z.record(z.string(), z.number().min(0).max(100)).default({}),
  formativeScore: z.number().min(0).max(100).default(0),
  midtermScore: z.number().min(0).max(100).default(0),
  finalScore: z.number().min(0).max(100).default(0),
  specialStatus: z.enum(['', 'ร', 'มส', 'มผ']).default(''),
  retest1: z.string().max(20).default(''),
  retest2: z.string().max(20).default(''),
  finalAfterRetest: z.string().max(20).default(''),
  traitsScores: z.array(z.number().int().min(0).max(3)).length(8).default([3, 3, 3, 3, 3, 3, 3, 3]),
  rtwLevel: z.number().int().min(0).max(3).default(3),
  note: z.string().max(200).default(''),
});

export const Pp5AttendanceSessionSchema = z.object({
  date: z.string().min(8).max(20), // YYYY-MM-DD
  hours: z.number().min(0.5).max(8).default(1),
  marks: z.record(z.string(), AttendancePenCodeSchema).default({}), // studentId -> mark
});

export const UpsertAcademicDocSchema = z.object({
  doc_type: AcademicDocTypeSchema.default('PP5_SUBJECT'),
  title_th: z.string().min(1).max(255),
  school_name: z.string().max(200).default('โรงเรียนบ้านหาดเค็ด'),
  affiliation: z.string().max(220).default('สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1'),
  academic_year: z.string().max(10).default('2569'),
  semester: z.string().max(10).default('1'),
  grade_level: z.string().max(20).default('ม.1'),
  room_number: z.string().max(20).default('1'),
  subject_code: z.string().max(40).default(''),
  subject_name: z.string().max(180).default(''),
  learning_area: z.string().max(160).default('วิทยาศาสตร์และเทคโนโลยี'),
  subject_kind: z.enum(['CORE', 'ADDITIONAL', 'ACTIVITY']).default('ADDITIONAL'),
  credits: z.number().min(0).max(10).default(0.5),
  total_hours: z.number().int().min(1).max(400).default(20),
  teacher_name: z.string().max(160).default('นายปิยะพันธุ์ ขันไร่'),
  head_dept_name: z.string().max(160).default(''),
  registrar_name: z.string().max(160).default(''),
  academic_head_name: z.string().max(160).default(''),
  director_name: z.string().max(160).default(''),
  eval_period_mode: z.enum(['SEMESTER', 'YEARLY']).default('SEMESTER'),
  rounding_policy: z.enum(['NO_ROUND', 'ROUND_HALF_UP']).default('NO_ROUND'),
  score_ratio: z
    .object({
      formative: z.number().min(0).max(100).default(60),
      midterm: z.number().min(0).max(100).default(20),
      final: z.number().min(0).max(100).default(20),
      passIndicatorPct: z.number().min(0).max(100).default(50),
    })
    .default({ formative: 60, midterm: 20, final: 20, passIndicatorPct: 50 }),
  indicators: z.array(Pp5IndicatorSchema).default([]),
  students: z.array(Pp5StudentRowSchema).default([]),
  attendance_sessions: z.array(Pp5AttendanceSessionSchema).default([]),
  extra_config: z.record(z.string(), z.unknown()).default({}),
  status: z.enum(['DRAFT', 'COMPLETED', 'APPROVED']).optional(),
});

export const TimetableColorKeySchema = z.enum([
  'emerald',
  'sky',
  'rose',
  'amber',
  'violet',
  'orange',
  'teal',
  'indigo',
]);

export const UpsertMasterStudentSchema = z.object({
  student_code: z.string().max(40).default(''),
  prefix: z.string().max(30).default('เด็กชาย'),
  first_name: z.string().min(1).max(120),
  last_name: z.string().max(120).default(''),
  full_name: z.string().max(240).optional(),
  gender: z.enum(['M', 'F']).default('M'),
  grade_level: z.string().min(1).max(20).default('ม.1'),
  room_number: z.string().min(1).max(20).default('1'),
  student_number: z.number().int().min(1).max(999).default(1),
  academic_year: z.string().max(10).default('2569'),
  status: z.enum(['ACTIVE', 'TRANSFERRED', 'GRADUATED']).default('ACTIVE'),
  guardian_name: z.string().max(160).default(''),
  guardian_phone: z.string().max(40).default(''),
  note: z.string().max(300).default(''),
});

export const UpsertTimetableSlotSchema = z.object({
  teacher_user_id: z.string().max(80).optional(),
  academic_year: z.string().max(10).default('2569'),
  semester: z.string().max(10).default('2'),
  day_of_week: z.number().int().min(1).max(5),
  period_no: z.number().int().min(1).max(7),
  period_span: z.number().int().min(1).max(2).default(1),
  start_time: z.string().max(16).optional(),
  end_time: z.string().max(16).optional(),
  subject_code: z.string().max(40).default(''),
  subject_name: z.string().min(1).max(180),
  learning_area: z.string().max(160).default('วิทยาศาสตร์และเทคโนโลยี'),
  grade_level: z.string().min(1).max(20).default('ม.1'),
  room_number: z
    .string()
    .max(20)
    .optional()
    .transform((v) => (v && v.trim() ? v.trim() : '1')),
  classroom_location: z.string().max(120).default(''),
  color_key: TimetableColorKeySchema.default('emerald'),
  linked_academic_doc_id: z.string().max(64).nullable().optional(),
  note: z.string().max(300).default(''),
  autoCreatePp5: z.boolean().optional(),
});

export const RegisterTeacherSchema = z.object({
  username: z
    .string()
    .min(3, 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร')
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'ชื่อผู้ใช้ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และ . _ -'),
  password: z.string().min(4, 'รหัสผ่านต้องมีอย่างน้อย 4 ตัวอักษร').max(80),
  fullName: z.string().min(2, 'กรุณากรอกชื่อ-นามสกุลครูผู้สอน').max(150),
  email: z.string().email('รูปแบบอีเมลไม่ถูกต้อง').optional().or(z.literal('')),
  position: z.string().max(150).default('ครูผู้สอน'),
  academicStanding: z.string().max(80).default('ครู'),
  learningArea: z.string().max(160).optional().default(''),
  phone: z.string().max(40).optional().default(''),
  homeroomGradeLevel: z.string().max(20).optional().default('ป.4'),
  avatarUrl: z.string().max(2_000_000).optional().default(''),
  inviteCode: z.string().min(2, 'กรุณากรอกรหัสคำเชิญจากผู้ดูแลระบบ').max(60),
});

export const VerifyInviteCodeSchema = z.object({
  code: z.string().min(2, 'กรุณากรอกรหัสคำเชิญ').max(60),
});

export const CreateInviteCodeSchema = z.object({
  code: z
    .string()
    .max(40)
    .regex(/^[A-Za-z0-9_-]*$/, 'รหัสคำเชิญใช้ได้เฉพาะ A-Z, 0-9, _ หรือ -')
    .optional()
    .default(''),
  label: z.string().max(200).optional().default('รหัสคำเชิญคณะครูโรงเรียนบ้านหาดเค็ด'),
  defaultRole: RoleCodeSchema.optional().default('TEACHER_STAFF'),
  maxUses: z.number().int().min(1).max(500).default(30),
  expiresAt: z.string().nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const UpdateInviteCodeSchema = z.object({
  label: z.string().max(200).optional(),
  maxUses: z.number().int().min(1).max(500).optional(),
  expiresAt: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const UpdateUserPermissionsSchema = z.object({
  role: RoleCodeSchema.optional(),
  isActive: z.boolean().optional(),
  useCustomMenuPermissions: z.boolean().optional(),
  allowedMenuIds: z.array(z.string()).optional(),
  assignedPillars: z.array(z.string()).optional(),
  homeroomGradeLevel: z.string().max(20).optional(),
  learningArea: z.string().max(160).optional(),
  phone: z.string().max(40).optional(),
  position: z.string().max(160).optional(),
  academicStanding: z.string().max(100).optional(),
});

export const UpsertCurriculumSubjectSchema = z.object({
  grade_level: z.string().min(1).max(20),
  subject_code: z.string().min(1, 'กรุณาระบุรหัสวิชา').max(40),
  subject_name: z.string().min(1, 'กรุณาระบุชื่อรายวิชา').max(180),
  learning_area: z.string().max(160).default('ภาษาไทย'),
  subject_kind: z.enum(['CORE', 'ADDITIONAL', 'ACTIVITY']).default('CORE'),
  hours_per_semester: z.number().int().min(1).max(400).default(40),
  hours_per_year: z.number().int().min(1).max(800).default(80),
  credits: z.number().min(0).max(10).default(1.0),
  color_key: TimetableColorKeySchema.default('emerald'),
  sort_order: z.number().int().min(1).max(999).default(10),
  is_school_standard: z.boolean().optional(),
});

export type Pp5IndicatorInput = z.infer<typeof Pp5IndicatorSchema>;
export type Pp5StudentRowInput = z.infer<typeof Pp5StudentRowSchema>;
export type Pp5AttendanceSessionInput = z.infer<typeof Pp5AttendanceSessionSchema>;
export type UpsertAcademicDocInput = z.infer<typeof UpsertAcademicDocSchema>;

export type MenuScope = z.infer<typeof MenuScopeSchema>;
export type CmsContentType = z.infer<typeof CmsContentTypeSchema>;
export type SiteThemeConfig = z.infer<typeof SiteThemeConfigSchema>;
export type SiteHeaderConfig = z.infer<typeof SiteHeaderConfigSchema>;
export type SiteFooterConfig = z.infer<typeof SiteFooterConfigSchema>;
export type SiteSeoConfig = z.infer<typeof SiteSeoConfigSchema>;
export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'กรุณากรอกรหัสผ่านปัจจุบัน').max(120),
  newPassword: z
    .string()
    .min(6, 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร')
    .max(120),
  newUsername: z
    .string()
    .min(3, 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร')
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'ชื่อผู้ใช้ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข . _ หรือ -')
    .optional(),
  refreshToken: z.string().optional(),
});

export const AdminUpdateUserCredentialsSchema = z.object({
  newUsername: z
    .string()
    .min(3, 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร')
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'ชื่อผู้ใช้ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข . _ หรือ -')
    .optional(),
  newPassword: z
    .string()
    .min(6, 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร')
    .max(120)
    .optional(),
  isActive: z.boolean().optional(),
});

export type WelcomePopupQuickLink = z.infer<typeof WelcomePopupQuickLinkSchema>;
export type WelcomePopupSlide = z.infer<typeof WelcomePopupSlideSchema>;
export type SiteWelcomePopupConfig = z.infer<typeof SiteWelcomePopupConfigSchema>;
export type UpdateSiteSettingsInput = z.infer<typeof UpdateSiteSettingsSchema>;
export type CreateCmsContentInput = z.infer<typeof CreateCmsContentSchema>;
export type UpdateCmsContentInput = z.infer<typeof UpdateCmsContentSchema>;
export type CreateMenuInput = z.infer<typeof CreateMenuSchema>;
export type UpdateMenuInput = z.infer<typeof UpdateMenuSchema>;
export type CustomFormFieldInput = z.infer<typeof CustomFormFieldSchema>;
export type DynamicPageConfig = z.infer<typeof DynamicPageConfigSchema>;
