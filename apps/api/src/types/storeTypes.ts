import type {
  AcademicDocType,
  CmsContentType,
  DynamicPageConfig,
  EgpWorkflowStep,
  LycheeKnowledgeSource,
  LycheeMatchSource,
  LycheeVoiceProvider,
  MenuScope,
  MenuType,
  ObecTalentDomainKey,
  ObecTalentFormKind,
  ObecTalentLevelBand,
  ObecTalentRespondentMode,
  PillarGroup,
  PrelimScoringResult,
  Pp5AttendanceSessionInput,
  Pp5IndicatorInput,
  Pp5StudentRowInput,
  RoleCode,
  RoundingPolicy,
  SiteFooterConfig,
  SiteHeaderConfig,
  SiteSeoConfig,
  SiteThemeConfig,
  SiteWelcomePopupConfig,
  SpecificScoringResult,
} from '@obec/shared';

export type AuditActionType =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'APPROVE'
  | 'EXPORT_REPORT'
  | 'MENU_CHANGE'
  | 'LOGIN';

export interface UserEntity {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  fullName: string;
  position: string;
  academicStanding: string;
  role: RoleCode;
  assignedPillars: string[];
  /** When true, user's sidebar & API module access are governed dynamically by allowedMenuIds */
  useCustomMenuPermissions?: boolean;
  /** Explicit menu IDs granted by Super Admin via Admin Permission Matrix */
  allowedMenuIds?: string[];
  learningArea?: string;
  phone?: string;
  homeroomGradeLevel?: string;
  homeroomRoomNumber?: string;
  homeroomLevelGroup?: string;
  homeroomConfigured?: boolean;
  signatureUrl?: string;
  avatarUrl?: string;
  invitedByCode?: string;
  isActive: boolean;
  createdAt?: string;
  lastLoginAt?: string;
  passwordUpdatedAt?: string;
}

export interface InviteCodeEntity {
  id: string;
  code: string;
  label: string;
  default_role: RoleCode;
  max_uses: number;
  used_count: number;
  expires_at: string | null;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface BackupLogEntity {
  id: string;
  backup_target:
    | 'GOOGLE_DRIVE'
    | 'LOCAL_JSON'
    | 'LOCAL_SQL'
    | 'SUPABASE_AUTO_15D'
    | 'SUPABASE_CLOUD';
  file_name: string;
  drive_file_id: string | null;
  drive_file_url: string | null;
  tables_count: number;
  total_records: number;
  size_bytes: number;
  status: 'SUCCESS' | 'FAILED';
  error_message: string | null;
  performed_by: string;
  performed_by_id: string | null;
  note: string;
  created_at: string;
}

export interface AutoBackupConfigEntity {
  enabled: boolean;
  intervalDays: number;
  cronExpression: string;
  timezone: string;
  retentionCount: number;
  alsoMirrorToDrive: boolean;
  updatedBy?: string | null;
  updatedAt?: string;
}

export interface HealthMilkMonthlyConfirmationEntity {
  key: string; // `${activity}::${grade_level}::${room_number}::${month_key}`
  activity: 'milk' | 'brushing';
  grade_level: string;
  room_number: string;
  month_key: string;
  confirmed_by: string;
  confirmed_at: string;
  active_days_count: number;
  compliance_pct: number;
  full_100_students_count: number;
  total_students_count: number;
  note?: string;
}

export interface HealthMilkReportArchiveEntity {
  id: string;
  report_code: string;
  activity: 'milk' | 'brushing';
  report_kind: 'MONTHLY_BOOK' | 'FULL_BOUND_BOOK';
  title_th: string;
  grade_level: string;
  room_number: string;
  start_month_key: string;
  end_month_key: string;
  term_range_label: string;
  include_health_analysis: boolean;
  summary_snapshot: {
    schoolName: string;
    affiliation: string;
    studentCount: number;
    monthCount: number;
    compliancePct: number;
    meetsMophPct: number;
  };
  created_by: string;
  created_at: string;
}

export interface MenuEntity {
  id: string;
  parent_id: string | null;
  pillar_group: PillarGroup;
  title_th: string;
  title_en: string;
  slug: string;
  route_path: string;
  icon_name: string;
  sort_order: number;
  is_visible: boolean;
  is_system_locked: boolean;
  allowed_role_codes: RoleCode[];
  menu_type: MenuType;
  menu_scope?: MenuScope;
  config_json: DynamicPageConfig | null;
  updatedAt: string;
}

export interface SiteSettingsEntity {
  id: 1;
  site_name_th: string;
  site_name_en: string;
  tagline_th: string;
  organization_name_th: string;
  director_name_th: string;
  active_academic_year?: string;
  active_semester?: '1' | '2';
  show_room_number?: boolean;
  logo_light_url: string;
  logo_dark_url: string;
  favicon_url: string;
  og_image_url: string;
  theme_config: SiteThemeConfig;
  header_config: SiteHeaderConfig;
  footer_config: SiteFooterConfig;
  seo_config: SiteSeoConfig;
  welcome_popup?: SiteWelcomePopupConfig;
  updated_by: string | null;
  updated_at: string;
}

export interface CmsPublicContentEntity {
  id: string;
  content_type: CmsContentType;
  title_th: string;
  summary_th: string;
  body_html: string;
  cover_image_url: string;
  action_url: string;
  icon_name?: string;
  icon_gradient?:
    | 'ios-blue'
    | 'ios-emerald'
    | 'ios-orange'
    | 'ios-purple'
    | 'ios-pink'
    | 'ios-teal'
    | 'ios-amber'
    | 'ios-indigo'
    | 'ios-slate';
  display_style?: 'IOS_ICON' | 'FLAT_CARD' | 'BOTH';
  badge_text?: string;
  category_tag?: string;
  open_in_new_tab?: boolean;
  sort_order: number;
  is_pinned: boolean;
  is_published: boolean;
  published_at: string;
  author_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface LycheeAgentConfigEntity {
  id: 1;
  mascot_name_th: string;
  mascot_role_th: string;
  avatar_url: string;
  greeting_th: string;
  system_prompt_th: string;
  voice_provider: LycheeVoiceProvider;
  gemini_voice_name: string;
  custom_voice_id: string;
  voice_style_prompt: string;
  speech_pitch: number;
  speech_rate: number;
  auto_speak: boolean;
  siri_general_mode: boolean;
  google_drive_folder_url: string;
  updated_by: string | null;
  updated_at: string;
}

export interface LycheeKnowledgeDocEntity {
  id: string;
  source_type: LycheeKnowledgeSource;
  category: string;
  title: string;
  content: string;
  keywords: string[];
  source_url: string;
  drive_file_id: string;
  is_active: boolean;
  priority: number;
  hit_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface LycheeChatLogEntity {
  id: string;
  session_id: string;
  speaker_name: string;
  student_grade: string;
  question_th: string;
  answer_th: string;
  matched_doc_ids: string[];
  match_source: LycheeMatchSource;
  confidence: number;
  helpful_rating: 'UP' | 'DOWN' | null;
  promoted_to_kb: boolean;
  audio_generated: boolean;
  created_at: string;
}

export type Pp5ReportExportMode = 'FULL_PP5' | 'RANKING' | 'INDIVIDUAL_PP6' | 'TRAITS_SUMMARY';

export type SocialSharePlatform = 'LINE' | 'FACEBOOK' | 'X' | 'EMAIL' | 'NATIVE_PDF' | 'COPY_LINK' | 'QR_CODE';

export interface AcademicDocShareLog {
  id: string;
  platform: SocialSharePlatform;
  mode: Pp5ReportExportMode;
  shared_by: string;
  created_at: string;
}

export interface AcademicDocumentEntity {
  id: string;
  doc_type: AcademicDocType;
  title_th: string;
  school_name: string;
  affiliation: string;
  academic_year: string;
  semester: string;
  grade_level: string;
  room_number: string;
  subject_code: string;
  subject_name: string;
  learning_area: string;
  subject_kind: 'CORE' | 'ADDITIONAL' | 'ACTIVITY';
  credits: number;
  total_hours: number;
  teacher_name: string;
  head_dept_name: string;
  registrar_name?: string;
  academic_head_name?: string;
  director_name: string;
  eval_period_mode: 'SEMESTER' | 'YEARLY';
  rounding_policy: RoundingPolicy;
  score_ratio: {
    formative: number;
    midterm: number;
    final: number;
    passIndicatorPct: number;
  };
  indicators: Pp5IndicatorInput[];
  students: Pp5StudentRowInput[];
  attendance_sessions: Pp5AttendanceSessionInput[];
  extra_config: Record<string, unknown>;
  completion_pct: number;
  status: 'DRAFT' | 'COMPLETED' | 'APPROVED';
  share_token?: string | null;
  share_enabled?: boolean;
  share_default_mode?: Pp5ReportExportMode;
  share_views?: number;
  share_logs?: AcademicDocShareLog[];
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudentEntity {
  id: string;
  studentCode: string;
  prefix: string;
  firstName: string;
  lastName: string;
  gender: 'M' | 'F';
  classroomId: string;
  studentNumber: number;
  guardianName: string;
  guardianPhone: string;
}

export interface AttendanceEntity {
  id: string;
  studentId: string;
  classroomId: string;
  attendanceDate: string;
  periodNumber: number;
  status: 'PRESENT' | 'LATE' | 'SICK' | 'PERSONAL' | 'ABSENT';
  remark: string;
  recordedById: string;
}

export interface GradebookEntity {
  id: string;
  courseId: string;
  studentId: string;
  indicatorScoresJson: Record<string, number>;
  formativeTotal: number;
  midtermScore: number;
  finalScore: number;
  totalScore: number;
  grade: string;
  traitsLevel: number;
  rtwLevel: number;
  specialStatus: 'NONE' | 'ร' | 'มส';
}

export interface HomeVisitEntity {
  id: string;
  studentId: string;
  visitDate: string;
  latitude: number | null;
  longitude: number | null;
  addressText: string;
  summaryNote: string;
  photoUrlsJson: string[];
  sdqRiskLevel: 'NORMAL' | 'RISK' | 'PROBLEM';
  recordedById: string;
}

export interface InnovationEntity {
  id: string;
  code: string;
  title: string;
  category: 'STEM' | 'AI' | 'TEACHING_MEDIA' | 'LOCAL_WISDOM' | 'NONG_LYCHEE';
  projectGroup: string;
  summary: string;
  pdcaProgress: number;
  pdcaJson: { plan: string; do: string; check: string; act: string };
  obecStandardsTags: string[];
  vpaIndicator: string;
  academicYear: string;
  isPublicShowcase: boolean;
  coverImageUrl?: string;
  awardsJson: Array<{ level: string; title: string; year: string }>;
  leadTeacherId: string;
  status: 'DRAFT' | 'ACTIVE' | 'PUBLISHED' | 'ARCHIVED';
  createdAt: string;
}

export interface AssetEntity {
  id: string;
  assetCode: string;
  name: string;
  brandModel: string;
  category: string;
  assetKind: 'DURABLE_ASSET' | 'CONSUMABLE_SUPPLY';
  qty: number;
  unit: string;
  unitPrice: number;
  totalValue: number;
  location: string;
  custodianName: string;
  budgetSource: string;
  acquiredDate: string;
  qrPayload: string;
  conditionStatus: 'NORMAL' | 'DAMAGED' | 'REPAIRING' | 'DISPOSED';
}

export interface AssetTxEntity {
  id: string;
  assetId: string;
  txType: 'BORROW' | 'RETURN' | 'AUDIT' | 'REPAIR';
  borrowerName: string;
  txDate: string;
  dueDate?: string;
  returnedAt?: string;
  auditMatch?: boolean;
  note: string;
}

export interface ProcurementEntity {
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
  itemsJson: Array<{
    itemName: string;
    specification: string;
    brandModel?: string;
    qty: number;
    unit: string;
    unitPrice: number;
    note?: string;
  }>;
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
  workflowStatus:
    | 'DRAFT'
    | 'PENDING_APPROVAL'
    | 'APPROVED'
    | 'INSPECTED'
    | 'COMPLETED'
    | 'REJECTED';
  requestedById: string;
  approvedById?: string;
  approvedAt?: string;
  executiveComment: string;
  createdAt: string;
}

export interface ProcurementCodeEntity {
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

export interface ProcurementVariableSlotEntity {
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

export interface PoTemplateEntity {
  id: string;
  name: string;
  sourceType: 'OBEC_SPECIFIC' | 'CUSTOM_DOC' | 'CUSTOM_PDF';
  headerLine: string;
  templateBody: string;
  footerTerms: string;
  keywordsJson: string[];
  updatedAt: string;
}

export interface GeneralTaskEntity {
  id: string;
  code: string;
  pillarTag: 'GENERAL_DUTY' | 'SCHOOL_PROJECT' | 'SONY_TFP' | 'OFFICIAL_ORDER' | 'CUSTOM_PAGE';
  customMenuId?: string;
  title: string;
  description: string;
  obecStandard: 'STD_1_LEARNER' | 'STD_2_MANAGEMENT' | 'STD_3_TEACHING' | 'OTHER';
  budgetAmount: number;
  spentAmount: number;
  kanbanStatus: 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  dueDate?: string;
  orderNumber?: string;
  assignedToId?: string;
  customFields: Record<string, unknown>;
  createdAt: string;
}

export interface AuditLogEntity {
  id: string;
  userId: string | null;
  userName: string;
  userRole: RoleCode;
  action: AuditActionType;
  module: string;
  entityType: string;
  entityId?: string;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export type TimetableColorKey =
  | 'emerald'
  | 'sky'
  | 'rose'
  | 'amber'
  | 'violet'
  | 'orange'
  | 'teal'
  | 'indigo';

export interface SchoolMasterStudentEntity {
  id: string;
  student_code: string;
  national_id?: string;
  prefix: string;
  first_name: string;
  last_name: string;
  full_name: string;
  gender: 'M' | 'F';
  birth_date_th?: string;
  grade_level: string;
  room_number: string;
  student_number: number;
  academic_year: string;
  semester?: string;
  term_key?: string;
  address?: string;
  phone?: string;
  /** Optional student profile photo (compressed Base64 Data URL stored natively in DB) */
  photo_url?: string;
  status: 'ACTIVE' | 'TRANSFERRED' | 'GRADUATED';
  guardian_name: string;
  guardian_phone: string;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface SchoolMasterTeacherEntity {
  id: string;
  prefix: string;
  first_name: string;
  last_name: string;
  full_name: string;
  /** Array of assigned grades e.g. ["ป.4", "ป.5"] or ["ม.3"] (REQUIRED >= 1) */
  assigned_grades: string[];
  /** Dual-role mode: SUPER_ADMIN (all school) or HOMEROOM_TEACHER (scoped to assigned grades/level group) */
  role_mode: 'SUPER_ADMIN' | 'HOMEROOM_TEACHER';
  /** All fields below are OPTIONAL per user request */
  position: string;
  subject_group: string;
  phone: string;
  email: string;
  line_id: string;
  employee_code: string;
  note: string;
  /** Optional homeroom/teacher profile photo (compressed Base64 Data URL stored natively in DB) */
  photo_url?: string;
  linked_user_id?: string;
  status: 'ACTIVE' | 'INACTIVE';
  created_at: string;
  updated_at: string;
}

export interface SchoolTermRosterSnapshotEntity {
  term_key: string; // e.g. '2569-2'
  academic_year: string; // '2569'
  semester: string; // '2'
  label_th: string; // 'ภาคเรียนที่ 2 ปีการศึกษา 2569'
  source_term_key?: string;
  transition_type: 'INITIAL' | 'CLONE_SAME_YEAR' | 'AUTO_PROMOTE_NEW_YEAR';
  total_students: number;
  male_count: number;
  female_count: number;
  graduated_count?: number;
  students: SchoolMasterStudentEntity[];
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface TeacherTimetableSlotEntity {
  id: string;
  teacher_user_id: string;
  academic_year: string;
  semester: string;
  day_of_week: 1 | 2 | 3 | 4 | 5;
  period_no: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  period_span?: 1 | 2;
  start_time: string;
  end_time: string;
  subject_code: string;
  subject_name: string;
  learning_area: string;
  grade_level: string;
  room_number: string;
  classroom_location: string;
  color_key: TimetableColorKey;
  linked_academic_doc_id: string | null;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface TimetableTermSnapshotEntity {
  term_key: string; // `${teacher_user_id}::${academic_year}::${semester}`
  teacher_user_id: string;
  academic_year: string;
  semester: string;
  term_label_th: string;
  slot_count: number;
  total_hours_per_week: number;
  unique_subject_count: number;
  linked_pp5_count: number;
  slots: TeacherTimetableSlotEntity[];
  saved_at: string;
  updated_at: string;
}

export interface AcademicSchoolConfigEntity {
  school_name: string;
  affiliation: string;
  academic_year: string;
  semester: string;
  timetable_term_label?: string;
  registrar_name: string;
  academic_head_name: string;
  director_name: string;
  allow_teacher_self_signup: boolean;
  signup_invite_code: string;
  default_report_font: string;
  default_report_font_size_pt: number;
  updated_at: string;
}

export interface SchoolCurriculumSubjectEntity {
  id: string;
  grade_level: string;
  subject_code: string;
  subject_name: string;
  learning_area: string;
  subject_kind: 'CORE' | 'ADDITIONAL' | 'ACTIVITY';
  hours_per_semester: number;
  hours_per_year: number;
  credits: number;
  color_key: TimetableColorKey;
  sort_order: number;
  is_school_standard: boolean;
  /** Official OBEC indicators (e.g. ว 4.1 / ว 4.2) auto-synced when creating ปพ.5 */
  obec_indicators?: Array<{ code: string; description: string; maxScore: number }>;
  created_by: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SchoolReportSubjectScoreRow {
  subject_code: string;
  subject_name: string;
  learning_area: string;
  subject_kind: 'CORE' | 'ADDITIONAL' | 'ACTIVITY';
  hours_per_semester: number;
  hours_per_year: number;
  credits: number;
  full_score: number;
  term1_score: number | null;
  term2_score: number | null;
}

export interface SchoolReportActivityRow {
  id: string;
  title: string;
  hours_label: string;
  term1_pass: boolean;
  term2_pass: boolean;
}

export interface SchoolReportHeaderFooterConfig {
  header_title: string;
  header_subtitle: string;
  header_term_line: string;
  show_logo: boolean;
  teacher_comment: string;
  footer_note: string;
  reporter1_name: string;
  reporter1_title: string;
  reporter2_name: string;
  reporter2_title: string;
  registrar_name: string;
  registrar_title: string;
  certifier_name: string;
  certifier_title: string;
  show_parent_ack: boolean;
  font_size_pt: number;
}

export interface SchoolStudentReportCardEntity {
  id: string;
  student_id: string;
  student_code: string;
  student_number: number;
  student_full_name: string;
  grade_level: string;
  room_number: string;
  academic_year: string;
  semester: string;
  scores: SchoolReportSubjectScoreRow[];
  total_school_days: number;
  attended_days: number;
  rtw_term1: string;
  rtw_term2: string;
  rtw_summary: string;
  traits_term1: string;
  traits_term2: string;
  traits_summary: string;
  activities: SchoolReportActivityRow[];
  header_footer: SchoolReportHeaderFooterConfig;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export type MilkIntakeStatus = 'DRANK_FULL' | 'DRANK_PARTIAL' | 'NOT_DRANK' | 'ABSENT';
export type BrushingStatus = 'BRUSHED' | 'NOT_BRUSHED' | 'ABSENT';

export type MophWfhStatus = 'ผอม' | 'ค่อนข้างผอม' | 'สมส่วน' | 'ท้วม' | 'เริ่มอ้วน' | 'อ้วน';

export type MophHfaStatus = 'เตี้ย' | 'ค่อนข้างเตี้ย' | 'สูงตามเกณฑ์' | 'ค่อนข้างสูง' | 'สูง';

export interface DailyMilkLogEntity {
  id: string;
  date: string; // YYYY-MM-DD
  grade_level: string;
  room_number: string;
  milk_type: 'UHT' | 'PASTEURIZED';
  records: Record<string, MilkIntakeStatus>; // key: student_id
  /** Optional daily brushing-teeth checklist after lunch (แปรงฟันหลังอาหารกลางวัน) */
  brushing_records?: Record<string, BrushingStatus>; // key: student_id
  note: string;
  recorded_by: string | null;
  updated_at: string;
}

export interface MonthlyGrowthRecordEntity {
  id: string;
  month_key: string; // e.g. '2569-12'
  student_id: string;
  grade_level: string;
  room_number: string;
  weight_kg: number;
  height_cm: number;
  bmi: number;
  wfh_status: MophWfhStatus;
  hfa_status: MophHfaStatus;
  meets_moph_standard: boolean;
  note: string;
  recorded_by: string | null;
  updated_at: string;
}

export interface StudentSavingEntryEntity {
  id: string;
  student_id: string;
  grade_level: string;
  room_number: string;
  date: string; // Gregorian YYYY-MM-DD
  month_key: string; // Buddhist YYYY-MM e.g. '2569-12'
  amount: number; // + deposit, - withdraw
  tx_type: 'DEPOSIT' | 'WITHDRAW';
  note: string;
  recorded_by: string | null;
  updated_at: string;
}

export interface AssetRegistryItemEntity {
  id: string;
  assetCode: string;
  assetName: string;
  modelBrand: string;
  assetType: string;
  assetAcquisitionDate: string;
  assetPrice: number;
  purchaseFundType: string;
  assetLocation: string;
  assetCustodian: string;
  assetStatus: string;
  usefulLife: number;
  amount: number;
  unit: string;
  specifications: string;
  transferLogs: string[];
  images: string[];
  sellerName: string;
  sellerAddress: string;
  sellerPhone: string;
  acquisitionMethod: string;
  updatedAt?: string;
}

export interface AssetTypeEntity {
  id: string;
  name: string;
}

export interface AssetLocationEntity {
  id: string;
  name: string;
  description: string;
}

export interface AssetRepairRequestEntity {
  id: string;
  assetId: string;
  reporter: string;
  description: string;
  dateReported: string;
  status: string;
  images: string[];
}

export interface AssetInspectionPeriodEntity {
  id: string;
  year: string;
  startDate: string;
  endDate: string;
}

export interface AssetInspectionLogEntity {
  id: string;
  assetCode: string;
  periodId: string;
  status: string;
  inspector: string;
  date: string;
  damageDescription: string;
  notes: string;
}

export interface AssetReportSnapshotEntity {
  id: string;
  reportCode: string;
  reportType: 'SCHOOL_OVERVIEW_A4' | 'INDIVIDUAL_LEDGER_A4';
  titleTh: string;
  fiscalYear: string;
  filterSummary: string;
  totalItems: number;
  totalValue: number;
  normalCount: number;
  damagedCount: number;
  repairingCount: number;
  snapshotItems: AssetRegistryItemEntity[];
  createdBy: string;
  createdAt: string;
}

export interface AssetIntegrationConfigEntity {
  googleSpreadsheetId: string;
  driveFolderId: string;
  appsScriptWebAppUrl: string;
  slideTemplateId: string;
  assetCodePrefix: string;
  organizationName: string;
  logoUrl: string;
}

export interface RandomizerSampleGroupEntity {
  id: string;
  name: string;
  activity_tag: string;
  description: string;
  source_kind: 'DB_SUBSET' | 'CUSTOM' | 'MIXED';
  student_ids: string[];
  custom_items: Array<{ id: string; name: string; grade_level?: string }>;
  append_grade: boolean;
  created_at: string;
  updated_at: string;
}

export interface PlatformDatabase {
  settings: {
    brandName: string;
    schoolName: string;
    schoolCode: string;
    affiliation: string;
    address: string;
    academicYear: string;
    semester: string;
    fiscalYear: string;
    creatorName: string;
    directorName: string;
    directorTitle: string;
    procurementHeadName: string;
  };
  users: UserEntity[];
  inviteCodes?: InviteCodeEntity[];
  backupLogs?: BackupLogEntity[];
  revokedRefreshTokens: string[];
  navigationMenus: MenuEntity[];
  classrooms: Array<{
    id: string;
    academicYear: string;
    semester: string;
    gradeLevel: string;
    roomNumber: string;
    homeroomTeacherId: string;
  }>;
  students: StudentEntity[];
  attendanceRecords: AttendanceEntity[];
  courses: Array<{
    id: string;
    subjectCode: string;
    subjectName: string;
    learningArea: string;
    classroomId: string;
    teacherId: string;
    indicators: Array<{ code: string; title: string; maxScore: number }>;
  }>;
  gradebookScores: GradebookEntity[];
  homeVisits: HomeVisitEntity[];
  innovations: InnovationEntity[];
  assets: AssetEntity[];
  assetTransactions: AssetTxEntity[];
  procurements: ProcurementEntity[];
  procurementCodes?: ProcurementCodeEntity[];
  procurementVariables?: ProcurementVariableSlotEntity[];
  poTemplates?: PoTemplateEntity[];
  siteSettings?: SiteSettingsEntity;
  cmsPublicContents?: CmsPublicContentEntity[];
  lycheeConfig?: LycheeAgentConfigEntity;
  lycheeKnowledgeDocs?: LycheeKnowledgeDocEntity[];
  lycheeChatLogs?: LycheeChatLogEntity[];
  academicDocuments?: AcademicDocumentEntity[];
  schoolMasterStudents?: SchoolMasterStudentEntity[];
  schoolMasterTeachers?: SchoolMasterTeacherEntity[];
  schoolTermRosterSnapshots?: SchoolTermRosterSnapshotEntity[];
  activeTermKey?: string;
  masterStudents2569T2Synced?: boolean;
  obecComputing2560Synced?: boolean;
  smartFarmQuickLinkSeeded?: boolean;
  christmasRandomizerQuickLinkSeeded?: boolean;
  christmasRandomizerHeaderMenuSeeded?: boolean;
  randomizerSampleGroups?: RandomizerSampleGroupEntity[];
  demoDataPurgedAt?: string;
  teacherTimetableSlots?: TeacherTimetableSlotEntity[];
  timetableTermSnapshots?: TimetableTermSnapshotEntity[];
  academicSchoolConfig?: AcademicSchoolConfigEntity;
  schoolCurriculumSubjects?: SchoolCurriculumSubjectEntity[];
  schoolStudentReportCards?: SchoolStudentReportCardEntity[];
  schoolReportDefaultHeaderFooter?: SchoolReportHeaderFooterConfig;
  dailyMilkLogs?: DailyMilkLogEntity[];
  healthMilkMonthlyConfirmations?: HealthMilkMonthlyConfirmationEntity[];
  healthMilkReportArchives?: HealthMilkReportArchiveEntity[];
  monthlyGrowthRecords?: MonthlyGrowthRecordEntity[];
  projectImplementationReports?: Array<Record<string, unknown>>;
  teacherAcademicCalendarEvents?: Array<Record<string, unknown>>;
  schoolSoarAnalyses?: Array<Record<string, unknown>>;
  autoBackupConfig?: AutoBackupConfigEntity;
  studentSavingEntries?: StudentSavingEntryEntity[];
  studentSavingCarryOverrides?: StudentSavingCarryOverrideEntity[];
  savingsMonthlyConfirmations?: SavingsMonthlyConfirmationEntity[];
  savingsReportArchives?: SavingsReportArchiveEntity[];
  classHomeroomAssignments?: ClassHomeroomAssignmentEntity[];
  studentIdCardTemplates?: StudentIdCardTemplateEntity[];
  savingsP4AuthenticSynced?: boolean;
  savingsSamplePurgedV2?: boolean;
  assetRegistryItems?: AssetRegistryItemEntity[];
  assetTypes?: AssetTypeEntity[];
  assetLocations?: AssetLocationEntity[];
  assetRepairRequests?: AssetRepairRequestEntity[];
  assetInspectionPeriods?: AssetInspectionPeriodEntity[];
  assetInspectionLogs?: AssetInspectionLogEntity[];
  assetReportSnapshots?: AssetReportSnapshotEntity[];
  assetIntegrationConfig?: AssetIntegrationConfigEntity;
  iotFarmProjects?: IotFarmProjectEntity[];
  iotTelemetryPoints?: IotTelemetryPointEntity[];
  iotWateringLogs?: IotWateringLogEntity[];
  talentScreeningSessions?: TalentScreeningSessionEntity[];
  aiVoiceConfig?: AiVoicePlatformConfigEntity;
  schoolGisCenter?: SchoolGisCenterConfig;
  studentHomeVisitGis?: StudentHomeVisitGisEntity[];
  generalTasks: GeneralTaskEntity[];
  auditLogs: AuditLogEntity[];
}

export interface IotFarmFaceplateConfig {
  appTitle: string;
  subtitle: string;
  themeColor: 'emerald' | 'sky' | 'amber' | 'violet' | 'rose';
  cropEmoji: string;
  buttonLabelOn: string;
  buttonLabelOff: string;
  showSoilGauge: boolean;
  showTempLight: boolean;
  showQuickTimers: boolean;
  showAutoToggle: boolean;
  requirePin: boolean;
  pinCode: string;
}

export interface IotFarmScheduleItem {
  id: string;
  label: string;
  time: string;
  durationSec: number;
  enabled: boolean;
}

export interface IotMqttBrokerConfig {
  provider: 'EMQX_PUBLIC' | 'HIVEMQ_PUBLIC' | 'HIVEMQ_CLOUD' | 'NETPIE_2020' | 'CUSTOM';
  wsUrl: string;
  tcpHost: string;
  tcpPort: number;
  useTls: boolean;
  username: string;
  password: string;
  clientIdPrefix: string;
  exactClientId?: boolean;
  sensorTopic: string;
  controlTopic: string;
  simpleControlTopic?: string;
  controlPayloadFormat?: 'JSON_AND_CMD' | 'NUMERIC_1_0' | 'PLAIN_ON_OFF';
  autoConnectWs: boolean;
  autoPublishFromServer: boolean;
  dbLogIntervalMin: number; // 5..15 minutes recommended
}

export interface IotTelegramBotConfig {
  enabled: boolean;
  botToken: string;
  botUsername: string;
  chatId: string;
  webhookSecret: string;
  alertLowMoistureEnabled: boolean;
  alertCooldownMin: number;
  notifyOnValveChange: boolean;
  lastAlertSentAt: string | null;
  webhookRegisteredAt: string | null;
  lastAutorunAt?: string | null;
  lastAutorunSummary?: string | null;
}

export interface IotCropGrowthProfile {
  cropPresetKey: string;
  cropName: string;
  plantedDate: string; // YYYY-MM-DD
  harvestDays: number;
  optimalMoistureMin: number;
  optimalMoistureMax: number;
  optimalTempMin: number;
  optimalTempMax: number;
  optimalLightMin: number;
  optimalLightMax: number;
  plotAreaSqm: number;
  notes?: string;
}

export interface IotAiGrowthAdvice {
  generatedAt: string;
  engine: 'GEMINI_AI' | 'SMART_AGRONOMY_FALLBACK';
  modelUsed: string;
  healthScore: number;
  healthGrade: 'ดีเยี่ยม' | 'ดี' | 'ควรเฝ้าระวัง' | 'เร่งแก้ไข';
  summaryTh: string;
  dryingPatternTh: string;
  growthStageAdviceTh: string;
  recommendedAutoMin: number;
  recommendedAutoMax: number;
  actionChecklist: string[];
}

export interface IotFarmProjectEntity {
  id: string;
  shareCode: string;
  deviceKey: string;
  projectName: string;
  cropType: string;
  gradeLevel: string;
  studentTeam: string;
  advisorName: string;
  boardModel: string;
  valvePin: 'OUT1' | 'OUT2' | 'USB';
  protocolMode: 'HTTP_POLLING_WEBHOOK' | 'MQTT_NETPIE_HIVEMQ' | 'HYBRID';
  mqttBrokerUrl: string;
  mqttTopic: string;
  mqttConfig?: IotMqttBrokerConfig;
  telegramConfig?: IotTelegramBotConfig;
  cropProfile?: IotCropGrowthProfile;
  lastTelemetryLoggedAt?: string | null;
  lastAiAdvice?: IotAiGrowthAdvice | null;
  valveStatus: 'ON' | 'OFF';
  controlMode: 'AUTO' | 'MANUAL';
  autoMoistureMin: number;
  autoMoistureMax: number;
  defaultDurationSec: number;
  valveExpiresAt: string | null;
  schedules: IotFarmScheduleItem[];
  latestTelemetry: {
    soilMoisture: number;
    temperatureC: number;
    lightLux: number;
    waterFlowLitersToday: number;
    wifiRssi: number;
    boardOnline: boolean;
    lastSeenAt: string;
  };
  faceplate: IotFarmFaceplateConfig;
  createdAt: string;
  updatedAt: string;
}

export interface IotTelemetryPointEntity {
  id: string;
  projectId: string;
  recordedAt: string;
  timeLabel: string;
  soilMoisture: number;
  temperatureC: number;
  lightLux: number;
  valveStatus: 'ON' | 'OFF';
  waterLiters?: number;
  source?: string;
}

export interface StudentSavingCarryOverrideEntity {
  student_id: string;
  grade_level: string;
  room_number: string;
  month_key: string;
  amount: number;
  updated_by: string;
  updated_at: string;
}

export interface SavingsMonthlyConfirmationEntity {
  key: string;
  grade_level: string;
  room_number: string;
  month_key: string;
  confirmed_by: string;
  confirmed_at: string;
  class_carry_forward: number;
  class_month_total: number;
  class_cumulative_total: number;
  note?: string;
}

export interface SavingsCoverConfig {
  theme: 'royal_gold' | 'emerald_school' | 'sunset_modern' | 'indigo_obec';
  titleTh: string;
  subtitleTh: string;
  academicYearLabel: string;
  showAutoStrengths: boolean;
  showKpiBadges: boolean;
  advisorNote: string;
}

export interface SavingsReportArchiveEntity {
  id: string;
  share_token: string;
  report_code: string;
  report_kind:
    | 'MONTHLY_BOOK'
    | 'FULL_BOUND_BOOK'
    | 'COMPARISON_OVERVIEW_A4_L'
    | 'INFOGRAPHIC_PORTRAIT_A4_P';
  title_th: string;
  grade_level: string;
  start_month_key: string;
  end_month_key: string;
  term_range_label: string;
  cover_config: SavingsCoverConfig;
  summary_snapshot: {
    schoolName: string;
    affiliation: string;
    scopeTitle: string;
    totalStudents: number;
    activeSavers: number;
    participationPct: number;
    totalDeposit: number;
    cumulativeTotal: number;
    avgPerStudent: number;
    isBalanced: boolean;
    missingAllCount: number;
    highSpikeCount: number;
    lowFreqCount: number;
    autoStrengths: string[];
    top3: Array<{
      full_name: string;
      grade_level: string;
      month_total: number;
      cumulative_total: number;
    }>;
    levelComparison: Array<{
      labelTh: string;
      student_count: number;
      month_total: number;
      cumulative_total: number;
      avg_per_student: number;
    }>;
    spiderAxes: Array<{
      axis: string;
      highGroup: number;
      averageAll: number;
      lowRiskGroup: number;
    }>;
  };
  created_by: string;
  created_at: string;
}

export interface StudentIdCardTemplateEntity {
  id: string;
  name_th: string;
  project_title: string;
  school_name_th?: string;
  school_subtitle_th?: string;
  footer_text?: string;
  orientation: 'LANDSCAPE' | 'PORTRAIT';
  card_width_mm?: number;
  card_height_mm?: number;
  border_radius_mm?: number;
  theme_key: string;
  custom_primary_color?: string;
  custom_accent_color?: string;
  custom_badge_bg?: string;
  school_logo_url?: string;
  logo_size_mm?: number;
  custom_bg_data_url?: string;
  academic_year: string;
  expiry_label: string;
  fields_config: {
    showLogo?: boolean;
    showPhoto: boolean;
    showStudentCode: boolean;
    showNationalId: boolean;
    maskNationalIdPdpa: boolean;
    showBirthDate: boolean;
    showPhone: boolean;
    showAddress: boolean;
    showQrCode: boolean;
    showDirectorSign?: boolean;
  };
  created_by: string;
  updated_at: string;
}

export interface ClassHomeroomTeacherEntry {
  id: string;
  fullName: string;
  position: string;
  isPrimary: boolean;
  userId?: string;
  photo_url?: string;
}

export interface ClassHomeroomAssignmentEntity {
  grade_level: string;
  room_number: string;
  teachers: ClassHomeroomTeacherEntry[];
  updated_at: string;
}

export interface IotWateringLogEntity {
  id: string;
  projectId: string;
  action: 'VALVE_ON' | 'VALVE_OFF' | 'AUTO_TRIGGER' | 'WEBHOOK_SYNC' | 'TELEGRAM_ALERT';
  source:
    | 'WEB_DASHBOARD'
    | 'MOBILE_QR_APP'
    | 'KIDBRIGHT_AUTO'
    | 'WEBHOOK_API'
    | 'MQTT_REALTIME'
    | 'TELEGRAM_BOT';
  actorName: string;
  durationSec: number;
  soilMoistureAtTime: number;
  notes: string;
  createdAt: string;
}

export interface SchoolGisCenterConfig {
  school_name: string;
  address: string;
  subdistrict: string;
  district: string;
  province: string;
  postal_code: string;
  latitude: number;
  longitude: number;
  default_cluster_radius_km: number;
  updated_at: string;
}

export interface StudentHomeVisitGisEntity {
  student_id: string;
  latitude: number;
  longitude: number;
  coordinate_source: 'VERIFIED_GPS' | 'ADDRESS_MOOBAN' | 'ESTIMATED';
  moo_no: string;
  village_name: string;
  service_village_key?: 'muang_luang_m1' | 'had_ket' | 'mai_samakkhi' | 'sop_yao' | 'other';
  other_village_name?: string;
  address_text: string;
  google_maps_url?: string;
  /** Optional compressed Base64 Data URL of the student's home photo */
  house_photo_url?: string;
  visit_status: 'PENDING' | 'VISITED' | 'FOLLOW_UP';
  visit_date?: string;
  visitor_name?: string;
  sdq_risk_level: 'NORMAL' | 'RISK' | 'PROBLEM';
  sdq_score?: number;
  /** Optional external questionnaire link (e.g. Google Forms / Student Survey) */
  questionnaire_url?: string;
  questionnaire_completed?: boolean;
  living_with?: string;
  housing_type?: string;
  travel_mode?: string;
  household_income_band?: string;
  internet_access?: string;
  support_needs?: string;
  family_note?: string;
  summary_note?: string;
  updated_at: string;
}

export type AiVoiceProviderType =
  | 'BROWSER_THAI'
  | 'GEMINI_VOICE_CLONE'
  | 'ELEVENLABS_VOICE_CLONE'
  | 'BOTNOI_VOICE';

export interface AiVoicePlatformConfigEntity {
  gemini_api_key: string;
  gemini_chat_model: string;
  gemini_tts_model: string;
  elevenlabs_api_key: string;
  elevenlabs_model: string;
  botnoi_token: string;
  // Special Talent Screening voice config
  talent_voice_provider: AiVoiceProviderType;
  talent_gemini_voice_id: string;
  talent_elevenlabs_voice_id: string;
  talent_botnoi_speaker_id: string;
  talent_voice_style_th: string;
  // Nong Lychee AI brain + voice config
  lychee_use_central_key: boolean;
  lychee_voice_provider: AiVoiceProviderType;
  lychee_gemini_voice_id: string;
  lychee_elevenlabs_voice_id: string;
  lychee_botnoi_speaker_id: string;
  lychee_voice_style_th: string;
  updated_by: string | null;
  updated_at: string;
}

export interface TalentScreeningSessionEntity {
  id: string;
  student_id: string;
  student_code: string;
  student_full_name: string;
  grade_level: string;
  room_number: string;
  student_number: number;
  level_group: 'EARLY_CHILDHOOD' | 'LOWER_PRIMARY' | 'UPPER_PRIMARY' | 'LOWER_SECONDARY';
  level_band: ObecTalentLevelBand;
  academic_year: string;
  semester: string;
  form_kind: ObecTalentFormKind;
  specific_domain?: ObecTalentDomainKey;
  respondent_mode: ObecTalentRespondentMode;
  respondent_name: string;
  used_audio_reader: boolean;
  answers: Record<string, boolean>;
  /** Domains cleared individually by teacher so student can re-answer ONLY those domains cleanly */
  cleared_domains?: ObecTalentDomainKey[];
  /** Per-domain isolated answer overrides when student re-answers a cleared preliminary domain */
  domain_answer_overrides?: Partial<Record<ObecTalentDomainKey, Record<string, boolean>>>;
  prelim_result?: PrelimScoringResult;
  specific_result?: SpecificScoringResult;
  duration_seconds?: number;
  note?: string;
  created_at: string;
  updated_at: string;
}
