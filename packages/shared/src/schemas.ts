import { z } from 'zod';

export const RoleCodeSchema = z.enum([
  'SUPER_ADMIN',
  'EXECUTIVE',
  'MODULE_LEAD',
  'TEACHER_STAFF',
  'VIEWER_STUDENT',
]);

export const PillarCodeSchema = z.enum([
  'CLASSROOM_ADMIN',
  'INNOVATION',
  'PROCUREMENT',
  'GENERAL_DUTIES',
  'SYSTEM',
]);

export const LoginSchema = z.object({
  username: z.string().min(2, 'กรุณาระบุชื่อผู้ใช้งาน').max(80),
  password: z.string().min(4, 'รหัสผ่านอย่างน้อย 4 ตัวอักษร').max(120),
});

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(10),
});

export const CustomFormFieldSchema = z.object({
  key: z.string().regex(/^[a-zA-Z0-9_]+$/),
  label: z.string().min(1),
  type: z.enum(['text', 'textarea', 'number', 'date', 'select', 'checkbox']),
  required: z.boolean().default(false),
  options: z.array(z.string()).optional(),
  placeholder: z.string().optional(),
});

export const DynamicPageConfigSchema = z
  .object({
    subtitle: z.string().optional(),
    badgeText: z.string().optional(),
    allowPublicView: z.boolean().optional(),
    customFields: z.array(CustomFormFieldSchema).optional(),
    externalUrl: z.string().url().optional(),
  })
  .passthrough();

export const CreateMenuSchema = z.object({
  parentId: z.string().nullable().optional(),
  pillar: PillarCodeSchema,
  title: z.string().min(1, 'กรุณาระบุชื่อเมนู').max(120),
  slug: z.string().min(2).max(100).regex(/^[a-z0-9-]+$/),
  routePath: z.string().min(1).max(200),
  iconName: z.string().min(1).max(60).default('Folder'),
  sortOrder: z.number().int().min(0).default(0),
  isVisible: z.boolean().default(true),
  allowedRoles: z.array(RoleCodeSchema).min(1),
  menuType: z.enum(['STANDARD', 'CUSTOM_PAGE', 'EXTERNAL_LINK']).default('STANDARD'),
  configJson: DynamicPageConfigSchema.nullable().optional(),
});

export const UpdateMenuSchema = CreateMenuSchema.partial();

export const ReorderMenusSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        parentId: z.string().nullable().optional(),
        sortOrder: z.number().int().min(0),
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
  traitsJson: z.record(z.string(), z.number().min(0).max(3)).optional(),
  rtwJson: z.record(z.string(), z.number().min(0).max(3)).optional(),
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
  sdqScoresJson: z.record(z.string(), z.number()).default({}),
  sdqRiskLevel: z.enum(['NORMAL', 'RISK', 'PROBLEM']).default('NORMAL'),
});

export const InnovationProjectSchema = z.object({
  code: z.string().min(2).max(50),
  title: z.string().min(2).max(240),
  category: z.enum(['STEM', 'AI', 'TEACHING_MEDIA', 'LOCAL_WISDOM', 'NONG_LYCHEE']),
  projectGroup: z.string().max(120).default('นวัตกรรมสถานศึกษา'),
  summary: z.string().min(5),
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
  mediaGalleryJson: z.array(z.object({ title: z.string(), url: z.string() })).default([]),
  awardsJson: z
    .array(z.object({ level: z.string(), title: z.string(), year: z.string() }))
    .default([]),
  status: z.enum(['DRAFT', 'ACTIVE', 'PUBLISHED', 'ARCHIVED']).default('ACTIVE'),
});

export const ProcurementItemLineSchema = z.object({
  itemName: z.string().min(1),
  specification: z.string().default(''),
  qty: z.number().positive(),
  unit: z.string().min(1),
  unitPrice: z.number().nonnegative(),
});

export const ProcurementRequestSchema = z.object({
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
  itemsJson: z.array(ProcurementItemLineSchema).min(1),
  committeeJson: z.object({
    specMaker: z.string().default(''),
    inspectorChair: z.string().default(''),
    inspectors: z.array(z.string()).default([]),
  }),
  customFieldsJson: z.record(z.string(), z.unknown()).optional(),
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
  metadataJson: z.record(z.string(), z.unknown()).optional(),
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

export const ExportReportQuerySchema = z.object({
  templateCode: z.enum(['OBEC_MEMO', 'PP5_SUMMARY', 'ASSET_REGISTER', 'PROJECT_EVAL_3STD']),
  format: z.enum(['pdf', 'excel', 'html']).default('pdf'),
  numeralStyle: z.enum(['thai', 'arabic']).default('arabic'),
  includeGaruda: z.boolean().default(true),
  recordId: z.string().optional(),
  classroomId: z.string().optional(),
  courseId: z.string().optional(),
  academicYear: z.string().optional(),
});
