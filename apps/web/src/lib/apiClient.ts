import type {
  AcademicDocType,
  CmsContentType,
  DynamicPageConfig,
  LycheeKnowledgeSource,
  LycheeMatchSource,
  LycheeVoiceProvider,
  MenuScope,
  MenuType,
  PillarGroup,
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
} from '@obec/shared';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  position: string;
  academicStanding: string;
  learningArea?: string;
  phone?: string;
  avatarUrl?: string;
  role: RoleCode;
  assignedPillars: string[];
  useCustomMenuPermissions?: boolean;
  allowedMenuIds?: string[];
  homeroomGradeLevel?: string;
  homeroomRoomNumber?: string;
  homeroomLevelGroup?: string;
  homeroomConfigured?: boolean;
  usingDefaultPassword?: boolean;
  passwordUpdatedAt?: string;
}

export interface SchoolSettingsDto {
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
}

export interface MenuNodeDto {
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
  children?: MenuNodeDto[];
}

export interface SiteSettingsDto {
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

export interface CmsPublicContentDto {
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

export interface CmsPublicBootstrapDto {
  ok: boolean;
  siteSettings: SiteSettingsDto;
  publicMenus: MenuNodeDto[];
  contents: CmsPublicContentDto[];
  grouped: {
    heroSlides: CmsPublicContentDto[];
    news: CmsPublicContentDto[];
    announcements: CmsPublicContentDto[];
    quickLinks: CmsPublicContentDto[];
    innovationApps?: CmsPublicContentDto[];
  };
}

export interface LycheeAgentConfigDto {
  id?: 1;
  mascot_name_th: string;
  mascot_role_th: string;
  avatar_url: string;
  greeting_th: string;
  system_prompt_th?: string;
  voice_provider: LycheeVoiceProvider;
  gemini_voice_name: string;
  custom_voice_id: string;
  voice_style_prompt?: string;
  speech_pitch: number;
  speech_rate: number;
  auto_speak: boolean;
  siri_general_mode: boolean;
  google_drive_folder_url?: string;
  updated_at?: string;
}

export interface LycheeKnowledgeDocDto {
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
  created_at: string;
  updated_at: string;
}

export interface LycheeChatLogDto {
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

export interface LycheeAudioPayloadDto {
  mode: 'gemini-3.8-tts' | 'elevenlabs-tts' | 'botnoi-tts' | 'browser-tts';
  audioBase64?: string;
  mimeType?: string;
  voiceUsed: string;
  pitch: number;
  rate: number;
  note?: string;
}

export type Pp5ExportMode = 'FULL_PP5' | 'RANKING' | 'INDIVIDUAL_PP6' | 'TRAITS_SUMMARY';

export type SocialSharePlatform =
  | 'LINE'
  | 'FACEBOOK'
  | 'X'
  | 'EMAIL'
  | 'NATIVE_PDF'
  | 'COPY_LINK'
  | 'QR_CODE';

export interface AcademicDocShareLogDto {
  id: string;
  platform: SocialSharePlatform;
  mode: Pp5ExportMode;
  shared_by: string;
  created_at: string;
}

export interface AcademicDocumentDto {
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
  share_default_mode?: Pp5ExportMode;
  share_views?: number;
  share_logs?: AcademicDocShareLogDto[];
  created_at: string;
  updated_at: string;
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

export interface SchoolMasterStudentDto {
  id: string;
  student_code: string;
  prefix: string;
  first_name: string;
  last_name: string;
  full_name: string;
  gender: 'M' | 'F';
  grade_level: string;
  room_number: string;
  student_number: number;
  academic_year: string;
  status: 'ACTIVE' | 'TRANSFERRED' | 'GRADUATED';
  guardian_name: string;
  guardian_phone: string;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface TeacherTimetableSlotDto {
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
  roster_student_count?: number;
  subject_weekly_hours?: number;
  subject_slot_count?: number;
  subject_schedule_labels?: string[];
  linked_doc_summary?: {
    id: string;
    title_th: string;
    student_count: number;
    attendance_sessions_count: number;
    completion_pct: number;
  } | null;
}

export interface TimetableSubjectSummaryDto {
  canonical_key: string;
  subject_code: string;
  subject_name: string;
  grade_level: string;
  room_number: string;
  learning_area: string;
  color_key: TimetableColorKey;
  slot_count: number;
  hours_per_week: number;
  schedule_labels: string[];
  slot_ids: string[];
  linked_academic_doc_id: string | null;
  linked_doc_title: string | null;
  student_count: number;
  attendance_sessions_count: number;
  completion_pct: number;
}

export interface TimetableTermOverviewDto {
  academic_year: string;
  semester: string;
  term_label_th: string;
  slot_count: number;
  total_hours_per_week: number;
  unique_subject_count: number;
  linked_pp5_count: number;
  saved_at: string | null;
}

export interface AcademicSchoolConfigDto {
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

export interface SchoolCurriculumSubjectDto {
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
  obec_indicators?: Array<{ code: string; description: string; maxScore: number }>;
  created_by: string | null;
  is_active: boolean;
}

export interface SchoolReportSubjectScoreRowDto {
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

export interface SchoolReportActivityRowDto {
  id: string;
  title: string;
  hours_label: string;
  term1_pass: boolean;
  term2_pass: boolean;
}

export interface SchoolReportHeaderFooterDto {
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

export interface SchoolStudentReportCardDto {
  id: string;
  student_id: string;
  student_code: string;
  student_number: number;
  student_full_name: string;
  grade_level: string;
  room_number: string;
  academic_year: string;
  semester: string;
  scores: SchoolReportSubjectScoreRowDto[];
  total_school_days: number;
  attended_days: number;
  rtw_term1: string;
  rtw_term2: string;
  rtw_summary: string;
  traits_term1: string;
  traits_term2: string;
  traits_summary: string;
  activities: SchoolReportActivityRowDto[];
  header_footer: SchoolReportHeaderFooterDto;
  gpa_term1?: number;
  gpa_yearly?: number;
  updated_at?: string;
}

const API_BASE = import.meta.env.VITE_API_URL || '/api';

const KEYS = {
  accessToken: 'krupock_access_token',
  refreshToken: 'krupock_refresh_token',
  user: 'krupock_user',
  previewRole: 'krupock_preview_role',
  previewGrade: 'krupock_preview_grade',
};

export function getStoredSession(): {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
  previewRole: RoleCode | null;
  previewGrade: string | null;
} {
  try {
    const rawUser = localStorage.getItem(KEYS.user);
    return {
      accessToken: localStorage.getItem(KEYS.accessToken),
      refreshToken: localStorage.getItem(KEYS.refreshToken),
      user: rawUser ? (JSON.parse(rawUser) as AuthUser) : null,
      previewRole: (localStorage.getItem(KEYS.previewRole) as RoleCode | null) || null,
      previewGrade: localStorage.getItem(KEYS.previewGrade) || null,
    };
  } catch {
    return { accessToken: null, refreshToken: null, user: null, previewRole: null, previewGrade: null };
  }
}

export function saveStoredSession(
  accessToken: string,
  refreshToken: string,
  user: AuthUser
): void {
  localStorage.setItem(KEYS.accessToken, accessToken);
  localStorage.setItem(KEYS.refreshToken, refreshToken);
  localStorage.setItem(KEYS.user, JSON.stringify(user));
}

export function clearStoredSession(): void {
  localStorage.removeItem(KEYS.accessToken);
  localStorage.removeItem(KEYS.refreshToken);
  localStorage.removeItem(KEYS.user);
  localStorage.removeItem(KEYS.previewRole);
  localStorage.removeItem(KEYS.previewGrade);
}

export function setStoredPreviewRole(role: RoleCode | null): void {
  if (role) localStorage.setItem(KEYS.previewRole, role);
  else localStorage.removeItem(KEYS.previewRole);
}

export function setStoredPreviewGrade(grade: string | null): void {
  if (grade) localStorage.setItem(KEYS.previewGrade, grade);
  else localStorage.removeItem(KEYS.previewGrade);
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { previewRole?: RoleCode | null; previewGrade?: string | null } = {}
): Promise<T> {
  const session = getStoredSession();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (session.accessToken) {
    headers.set('Authorization', `Bearer ${session.accessToken}`);
  }
  const activePreview =
    options.previewRole !== undefined ? options.previewRole : session.previewRole;
  if (activePreview) {
    headers.set('X-Preview-Role', activePreview);
  }
  const activeGrade =
    options.previewGrade !== undefined ? options.previewGrade : session.previewGrade;
  if (activeGrade) {
    headers.set('X-Preview-Grade', encodeURIComponent(activeGrade));
  }

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && session.refreshToken) {
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    });
    if (refreshRes.ok) {
      const refreshJson = (await refreshRes.json()) as { accessToken?: string };
      if (refreshJson.accessToken) {
        localStorage.setItem(KEYS.accessToken, refreshJson.accessToken);
        headers.set('Authorization', `Bearer ${refreshJson.accessToken}`);
        res = await fetch(`${API_BASE}${path}`, { ...options, headers });
      }
    }
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`;
    if (contentType.includes('application/json')) {
      const errBody = (await res.json()) as { error?: string };
      if (errBody.error) errMsg = errBody.error;
    }
    throw new Error(errMsg);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export function buildReportDownloadUrl(
  templateCode: string,
  format: 'pdf' | 'excel' | 'html',
  numeralStyle: 'thai' | 'arabic',
  includeGaruda: boolean
): string {
  const token = getStoredSession().accessToken || '';
  const qs = new URLSearchParams({
    templateCode,
    format,
    numeralStyle,
    includeGaruda: String(includeGaruda),
    token,
  });
  return `${API_BASE}/reports/export?${qs.toString()}`;
}

export async function downloadAuthorizedFile(path: string, fallbackFilename: string): Promise<void> {
  const session = getStoredSession();
  const headers = new Headers();
  if (session.accessToken) headers.set('Authorization', `Bearer ${session.accessToken}`);
  if (session.previewRole) headers.set('X-Preview-Role', session.previewRole);
  if (session.previewGrade) headers.set('X-Preview-Grade', encodeURIComponent(session.previewGrade));

  const res = await fetch(`${API_BASE}${path}`, { headers });
  if (!res.ok) {
    throw new Error(`ดาวน์โหลดไม่สำเร็จ (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const disp = res.headers.get('content-disposition') || '';
  const utf8Match = disp.match(/filename\*=UTF-8''([^;\s]+)/i);
  const asciiMatch = disp.match(/filename="([^"]+)"/);
  let filename = fallbackFilename;
  if (utf8Match?.[1]) {
    try {
      filename = decodeURIComponent(utf8Match[1]);
    } catch {
      filename = asciiMatch?.[1] || fallbackFilename;
    }
  } else if (asciiMatch?.[1]) {
    filename = asciiMatch[1];
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Converts any report HTML into a 100% genuine Microsoft Word Office 365 & Google Docs
 * compatible OOXML `.docx` file (TH Sarabun New 16/18/20pt) via the server `docx` engine.
 */
export async function downloadGenuineDocxFromHtml(
  html: string,
  filename: string,
  orientation: 'portrait' | 'landscape' | 'auto' = 'auto'
): Promise<void> {
  const session = getStoredSession();
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (session.accessToken) headers.set('Authorization', `Bearer ${session.accessToken}`);
  if (session.previewRole) headers.set('X-Preview-Role', session.previewRole);
  if (session.previewGrade) headers.set('X-Preview-Grade', encodeURIComponent(session.previewGrade));

  const safeBase = filename.replace(/\.docx?$/i, '');
  const res = await fetch(`${API_BASE}/reports/html-to-docx`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ html, filename: safeBase, orientation }),
  });
  if (!res.ok) {
    throw new Error(`สร้างไฟล์ Word (.docx) ไม่สำเร็จ (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeBase}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function openAuthorizedPrintWindow(path: string): Promise<void> {
  const session = getStoredSession();
  const headers = new Headers();
  if (session.accessToken) headers.set('Authorization', `Bearer ${session.accessToken}`);
  if (session.previewRole) headers.set('X-Preview-Role', session.previewRole);

  const res = await fetch(`${API_BASE}${path}`, { headers });
  if (!res.ok) {
    throw new Error(`เปิดหน้าพิมพ์ PDF ไม่สำเร็จ (HTTP ${res.status})`);
  }
  const html = await res.text();
  const win = window.open('', '_blank', 'width=980,height=880');
  if (!win) {
    throw new Error('เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาต Pop-up เพื่อพิมพ์ PDF');
  }
  win.document.write(html);
  win.document.close();
  win.addEventListener('load', () => {
    setTimeout(() => win.print(), 350);
  });
}
