import React, { useMemo, useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import {
  CreateMenuSchema,
  CustomFieldTypeSchema,
  CustomFormFieldInput,
  MenuScope,
  MenuType,
  PILLAR_METADATA,
  PillarGroup,
  ROLE_METADATA,
  RoleCode,
} from '@obec/shared';
import {
  CheckCircle2,
  Edit3,
  Eye,
  GripVertical,
  Lock,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, MenuNodeDto } from '../../lib/apiClient';
import { CURATED_LUCIDE_ICONS, DynamicLucideIcon } from '../../components/DynamicIcon';

type MenuFormValues = z.infer<typeof CreateMenuSchema>;

const PILLAR_FILTERS: Array<{ code: 'ALL' | PillarGroup; label: string }> = [
  { code: 'ALL', label: 'ทั้งหมด' },
  { code: 'CLASSROOM', label: 'ธุรการชั้นเรียน' },
  { code: 'INNOVATION', label: 'นวัตกรรม' },
  { code: 'PROCUREMENT', label: 'พัสดุ' },
  { code: 'GENERAL', label: 'งานอื่นๆ' },
  { code: 'SYSTEM', label: 'ระบบ' },
];

const FIELD_TYPES: Array<{ value: z.infer<typeof CustomFieldTypeSchema>; label: string }> = [
  { value: 'text', label: 'ข้อความสั้น (text)' },
  { value: 'textarea', label: 'ข้อความยาว (textarea)' },
  { value: 'number', label: 'ตัวเลข (number)' },
  { value: 'date', label: 'วันที่ (date)' },
  { value: 'select', label: 'ตัวเลือก (select)' },
  { value: 'file', label: 'แนบไฟล์ (file)' },
  { value: 'gps', label: 'พิกัด GPS (gps)' },
];

interface SortableMenuCardProps {
  menu: MenuNodeDto;
  isChild: boolean;
  isSelected: boolean;
  onSelectEdit: (m: MenuNodeDto) => void;
  onAddChild: (parent: MenuNodeDto) => void;
  onToggleVisible: (m: MenuNodeDto) => void;
  onDelete: (m: MenuNodeDto) => void;
}

const SortableMenuCard: React.FC<SortableMenuCardProps> = ({
  menu,
  isChild,
  isSelected,
  onSelectEdit,
  onAddChild,
  onToggleVisible,
  onDelete,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: menu.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  };

  const pillarMeta = PILLAR_METADATA[menu.pillar_group];

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-2xl border p-3.5 bg-white dark:bg-slate-900 transition flex flex-wrap items-center justify-between gap-3 ${
        isChild ? 'ml-6 border-l-4 border-l-indigo-300 dark:border-l-indigo-700' : ''
      } ${
        isSelected
          ? 'border-indigo-500 ring-2 ring-indigo-500/20'
          : 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-grab active:cursor-grabbing shrink-0"
          title="ลากเพื่อจัดลำดับเมนู"
        >
          <GripVertical className="w-4 h-4" />
        </button>

        <span
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${pillarMeta.iconBgClass}`}
        >
          <DynamicLucideIcon name={menu.icon_name} className="w-4 h-4" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs sm:text-sm font-extrabold truncate">{menu.title_th}</span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-300">
              {menu.route_path}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                menu.menu_type === 'CUSTOM_PAGE'
                  ? 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950/60 dark:text-fuchsia-200'
                  : menu.menu_type === 'EXTERNAL_LINK'
                  ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              {menu.menu_type}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                menu.menu_scope === 'PUBLIC'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : menu.menu_scope === 'BOTH'
                  ? 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200'
                  : 'bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              {menu.menu_scope || 'ADMIN'}
            </span>
          </div>
          {menu.title_en && (
            <div className="text-[11px] text-slate-400 truncate">{menu.title_en}</div>
          )}
          <div className="flex flex-wrap items-center gap-1 mt-1.5">
            {menu.allowed_role_codes.map((r) => (
              <span
                key={r}
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${ROLE_METADATA[r].pillClass}`}
              >
                {ROLE_METADATA[r].code}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Controls: Visibility switch + Submenu + Edit + Delete */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onToggleVisible(menu)}
          aria-label="เปิด/ปิดการแสดงผล"
          className={`w-10 h-5 rounded-full p-0.5 transition cursor-pointer flex items-center ${
            menu.is_visible ? 'bg-emerald-500 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
          }`}
          title={menu.is_visible ? 'กำลังแสดงผลใน Sidebar' : 'ซ่อนอยู่'}
        >
          <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
        </button>

        {!menu.parent_id && (
          <button
            type="button"
            onClick={() => onAddChild(menu)}
            className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold cursor-pointer"
            title="เพิ่มเมนูย่อยภายใต้เมนูนี้"
          >
            + เมนูย่อย
          </button>
        )}

        <button
          type="button"
          onClick={() => onSelectEdit(menu)}
          className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
        >
          <Edit3 className="w-3.5 h-3.5" /> แก้ไข
        </button>

        <button
          type="button"
          disabled={menu.is_system_locked}
          onClick={() => onDelete(menu)}
          title={
            menu.is_system_locked
              ? 'เมนูล็อกโดยระบบ (is_system_locked = true) ไม่สามารถลบได้'
              : 'ลบเมนูนี้'
          }
          className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
        >
          {menu.is_system_locked ? <Lock className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
};

export const MenuBuilderPage: React.FC<{
  onNavigate?: (route: string) => void;
}> = () => {
  const { setPreviewRole, previewRole } = useAuth();
  const qc = useQueryClient();

  const [pillarFilter, setPillarFilter] = useState<'ALL' | PillarGroup>('ALL');
  const [searchText, setSearchText] = useState('');
  const [livePreviewRole, setLivePreviewRole] = useState<RoleCode | ''>('');
  const [editingMenu, setEditingMenu] = useState<MenuNodeDto | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'general' | 'rbac' | 'custom'>('general');
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [iconSearch, setIconSearch] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Custom Page + LMS/CMS Builder state
  const [customFields, setCustomFields] = useState<CustomFormFieldInput[]>([]);
  const [pageTemplate, setPageTemplate] = useState<'FORM_CRUD' | 'LMS_COURSE' | 'CMS_ARTICLE' | 'IFRAME_EMBED'>('FORM_CRUD');
  const [iconGradient, setIconGradient] = useState<string>('indigo');
  const [badgeText, setBadgeText] = useState<string>('');
  const [embedUrl, setEmbedUrl] = useState<string>('');
  const [cmsHtmlContent, setCmsHtmlContent] = useState<string>('');
  const [lmsUnits, setLmsUnits] = useState<
    Array<{
      id: string;
      title: string;
      gradeLevel: string;
      description: string;
      resourceType: 'LESSON' | 'WORKSHEET' | 'VIDEO' | 'QUIZ' | 'ASSIGNMENT' | 'LINK';
      resourceUrl: string;
      hours: number;
    }>
  >([]);
  const [newUnitTitle, setNewUnitTitle] = useState('');
  const [newUnitGrade, setNewUnitGrade] = useState('ป.1–ม.3');
  const [newUnitType, setNewUnitType] = useState<'LESSON' | 'WORKSHEET' | 'VIDEO' | 'QUIZ' | 'ASSIGNMENT' | 'LINK'>('LESSON');
  const [newUnitUrl, setNewUnitUrl] = useState('');
  const [newUnitDesc, setNewUnitDesc] = useState('');
  const [newUnitHours, setNewUnitHours] = useState(2);

  const [newFieldKey, setNewFieldKey] = useState('');
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<CustomFormFieldInput['type']>('text');
  const [newFieldOptions, setNewFieldOptions] = useState('');
  const [newFieldReq, setNewFieldReq] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const { data: manageData, isLoading } = useQuery({
    queryKey: ['menus', 'manage'],
    queryFn: () =>
      apiRequest<{ ok: boolean; items: MenuNodeDto[]; tree: MenuNodeDto[] }>('/menus/manage'),
  });

  const { data: previewTreeData } = useQuery({
    queryKey: ['menus', 'preview-drawer', livePreviewRole],
    queryFn: () =>
      apiRequest<{ ok: boolean; tree: MenuNodeDto[] }>('/menus/tree', {
        previewRole: livePreviewRole || undefined,
      }),
    enabled: Boolean(livePreviewRole),
  });

  const form = useForm<MenuFormValues>({
    resolver: zodResolver(CreateMenuSchema),
    defaultValues: {
      parent_id: null,
      pillar_group: 'GENERAL',
      title_th: '',
      title_en: '',
      slug: '',
      route_path: '/custom/',
      icon_name: 'Folder',
      sort_order: 100,
      is_visible: true,
      is_system_locked: false,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
      menu_type: 'INTERNAL',
      menu_scope: 'ADMIN',
      config_json: { fields: [] },
    },
  });

  const menuTypeWatch = form.watch('menu_type');
  const menuScopeWatch = form.watch('menu_scope');
  const allowedRolesWatch = form.watch('allowed_role_codes');
  const iconWatch = form.watch('icon_name');

  const invalidateMenus = () => {
    void qc.invalidateQueries({ queryKey: ['menus'] });
    void qc.invalidateQueries({ queryKey: ['cms-public-bootstrap'] });
  };

  const createMutation = useMutation({
    mutationFn: (payload: MenuFormValues) =>
      apiRequest<{ ok: boolean; item: MenuNodeDto }>('/menus', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      invalidateMenus();
      showToast(`สร้างเมนู "${res.item.title_th}" เรียบร้อยแล้ว`);
      startCreateMode();
    },
    onError: (e) => showToast(`ผิดพลาด: ${e instanceof Error ? e.message : 'Error'}`),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<MenuFormValues> }) =>
      apiRequest<{ ok: boolean; item: MenuNodeDto }>(`/menus/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      invalidateMenus();
      setEditingMenu(res.item);
      showToast(`บันทึกการแก้ไข "${res.item.title_th}" แล้ว`);
    },
    onError: (e) => showToast(`ผิดพลาด: ${e instanceof Error ? e.message : 'Error'}`),
  });

  const toggleVisibleMutation = useMutation({
    mutationFn: (menu: MenuNodeDto) =>
      apiRequest(`/menus/${menu.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_visible: !menu.is_visible }),
      }),
    onMutate: async (target) => {
      await qc.cancelQueries({ queryKey: ['menus', 'manage'] });
      const prev = qc.getQueryData<{ ok: boolean; items: MenuNodeDto[] }>(['menus', 'manage']);
      if (prev) {
        qc.setQueryData(['menus', 'manage'], {
          ...prev,
          items: prev.items.map((m) =>
            m.id === target.id ? { ...m, is_visible: !m.is_visible } : m
          ),
        });
      }
      return { prev };
    },
    onSettled: () => invalidateMenus(),
  });

  const reorderMutation = useMutation({
    mutationFn: (items: Array<{ id: string; parent_id?: string | null; sort_order: number }>) =>
      apiRequest('/menus/reorder', {
        method: 'PUT',
        body: JSON.stringify({ items }),
      }),
    onSuccess: () => {
      invalidateMenus();
      showToast('จัดลำดับเมนูและบันทึกลงฐานข้อมูลเรียบร้อยแล้ว');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/menus/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      invalidateMenus();
      if (editingMenu) startCreateMode();
      showToast('ลบเมนูเรียบร้อยแล้ว');
    },
    onError: (e) => showToast(`ไม่สามารถลบได้: ${e instanceof Error ? e.message : '403'}`),
  });

  const startCreateMode = (
    parentMenu?: MenuNodeDto,
    presetTemplate?: 'FORM_CRUD' | 'LMS_COURSE' | 'CMS_ARTICLE' | 'IFRAME_EMBED'
  ) => {
    setEditingMenu(null);
    const tpl = presetTemplate || 'FORM_CRUD';
    setPageTemplate(tpl);
    setIconGradient(
      tpl === 'LMS_COURSE' ? 'violet' : tpl === 'CMS_ARTICLE' ? 'emerald' : tpl === 'IFRAME_EMBED' ? 'sky' : 'indigo'
    );
    setBadgeText(
      tpl === 'LMS_COURSE' ? 'LMS' : tpl === 'CMS_ARTICLE' ? 'CMS' : tpl === 'IFRAME_EMBED' ? 'APP' : ''
    );
    setEmbedUrl('');
    setCmsHtmlContent('');
    setLmsUnits([]);
    setInspectorTab(presetTemplate ? 'custom' : 'general');
    setCustomFields([]);
    const slugAuto = `${tpl === 'LMS_COURSE' ? 'lms' : tpl === 'CMS_ARTICLE' ? 'cms' : 'app'}-${Date.now().toString().slice(-4)}`;
    form.reset({
      parent_id: parentMenu ? parentMenu.id : null,
      pillar_group: parentMenu
        ? parentMenu.pillar_group
        : tpl === 'LMS_COURSE'
        ? 'CLASSROOM'
        : 'GENERAL',
      title_th:
        tpl === 'LMS_COURSE'
          ? 'ห้องเรียนออนไลน์ (LMS)'
          : tpl === 'CMS_ARTICLE'
          ? 'ศูนย์ข้อมูล/ประกาศ (CMS)'
          : tpl === 'IFRAME_EMBED'
          ? 'ระบบฝังแอป / แบบฟอร์ม'
          : '',
      title_en: '',
      slug: presetTemplate ? slugAuto : '',
      route_path: presetTemplate
        ? `/custom/${slugAuto}`
        : parentMenu
        ? `${parentMenu.route_path}/`
        : '/custom/',
      icon_name:
        tpl === 'LMS_COURSE'
          ? 'BookOpen'
          : tpl === 'CMS_ARTICLE'
          ? 'FileText'
          : tpl === 'IFRAME_EMBED'
          ? 'Globe'
          : 'FolderKanban',
      sort_order: 99,
      is_visible: true,
      is_system_locked: false,
      allowed_role_codes: ['SUPER_ADMIN', 'TEACHER_STAFF'],
      menu_type: presetTemplate ? 'CUSTOM_PAGE' : 'INTERNAL',
      menu_scope: 'ADMIN',
      config_json: { fields: [], pageTemplate: tpl },
    });
  };

  const loadIntoInspector = (m: MenuNodeDto) => {
    setEditingMenu(m);
    const cfg = (m.config_json || {}) as Record<string, unknown>;
    setCustomFields(m.config_json?.fields || []);
    setPageTemplate(
      (cfg.pageTemplate as 'FORM_CRUD' | 'LMS_COURSE' | 'CMS_ARTICLE' | 'IFRAME_EMBED') || 'FORM_CRUD'
    );
    setIconGradient((cfg.iconGradient as string) || 'indigo');
    setBadgeText((cfg.badgeText as string) || '');
    setEmbedUrl((cfg.embedUrl as string) || '');
    setCmsHtmlContent((cfg.cmsHtmlContent as string) || '');
    setLmsUnits(Array.isArray(cfg.lmsUnits) ? (cfg.lmsUnits as typeof lmsUnits) : []);
    form.reset({
      parent_id: m.parent_id,
      pillar_group: m.pillar_group,
      title_th: m.title_th,
      title_en: m.title_en || '',
      slug: m.slug,
      route_path: m.route_path,
      icon_name: m.icon_name,
      sort_order: m.sort_order,
      is_visible: m.is_visible,
      is_system_locked: m.is_system_locked,
      allowed_role_codes: m.allowed_role_codes,
      menu_type: m.menu_type,
      menu_scope: m.menu_scope || 'ADMIN',
      config_json: m.config_json || { fields: [] },
    });
  };

  const onSubmitForm = (values: MenuFormValues) => {
    const payload: MenuFormValues = {
      ...values,
      route_path:
        values.menu_type === 'CUSTOM_PAGE' && !values.route_path.startsWith('/custom/')
          ? `/custom/${values.slug}`
          : values.route_path,
      config_json: {
        ...(values.config_json || {}),
        iconGradient,
        badgeText: badgeText.trim() || undefined,
        pageTemplate: values.menu_type === 'CUSTOM_PAGE' ? pageTemplate : undefined,
        embedUrl: pageTemplate === 'IFRAME_EMBED' ? embedUrl.trim() : undefined,
        cmsHtmlContent: pageTemplate === 'CMS_ARTICLE' ? cmsHtmlContent : undefined,
        lmsUnits: pageTemplate === 'LMS_COURSE' ? lmsUnits : undefined,
        fields: values.menu_type === 'CUSTOM_PAGE' ? customFields : values.config_json?.fields || [],
      },
    };

    if (editingMenu) {
      updateMutation.mutate({ id: editingMenu.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const allMenus = manageData?.items || [];
  const filteredMenus = useMemo(() => {
    return allMenus.filter((m) => {
      if (pillarFilter !== 'ALL' && m.pillar_group !== pillarFilter) return false;
      if (searchText.trim()) {
        const q = searchText.trim().toLowerCase();
        return (
          m.title_th.toLowerCase().includes(q) ||
          m.title_en.toLowerCase().includes(q) ||
          m.slug.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allMenus, pillarFilter, searchText]);

  const groupedByPillar = useMemo(() => {
    const groups: PillarGroup[] = ['CLASSROOM', 'INNOVATION', 'PROCUREMENT', 'GENERAL', 'SYSTEM'];
    return groups
      .map((pg) => ({
        pillar: pg,
        meta: PILLAR_METADATA[pg],
        items: filteredMenus.filter((m) => m.pillar_group === pg).sort((a, b) => a.sort_order - b.sort_order),
      }))
      .filter((g) => g.items.length > 0);
  }, [filteredMenus]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = allMenus.findIndex((m) => m.id === active.id);
    const newIndex = allMenus.findIndex((m) => m.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const moved = arrayMove(allMenus, oldIndex, newIndex).map((m, idx) => ({
      ...m,
      sort_order: (idx + 1) * 10,
    }));

    // Optimistic update
    qc.setQueryData(['menus', 'manage'], { ok: true, items: moved });
    reorderMutation.mutate(
      moved.map((m) => ({
        id: m.id,
        parent_id: m.parent_id,
        sort_order: m.sort_order,
      }))
    );
  };

  const addCustomField = () => {
    const safeKey =
      newFieldKey.trim().replace(/[^a-zA-Z0-9_]/g, '') ||
      `field_${Date.now().toString().slice(-4)}`;
    if (!newFieldLabel.trim()) return;
    setCustomFields((prev) => [
      ...prev,
      {
        field_key: safeKey,
        label_th: newFieldLabel.trim(),
        type: newFieldType,
        required: newFieldReq,
        options:
          newFieldType === 'select'
            ? newFieldOptions
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined,
      },
    ]);
    setNewFieldKey('');
    setNewFieldLabel('');
    setNewFieldOptions('');
    setNewFieldReq(false);
  };

  const filteredIcons = CURATED_LUCIDE_ICONS.filter(
    (ic) =>
      !iconSearch.trim() ||
      ic.name.toLowerCase().includes(iconSearch.toLowerCase()) ||
      ic.keywords.toLowerCase().includes(iconSearch.toLowerCase())
  );

  return (
    <div className="space-y-5">
      {toastMsg && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-4 py-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Action Toolbar */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-indigo-600" />
              จัดการเมนูไดนามิก &amp; ตัวสร้างหน้ากำหนดเอง (SUPER_ADMIN)
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              ลากวางจัดเรียงลำดับเมนู เปิด/ปิดสิทธิ์ 5 ระดับ และสร้างหน้า Custom Page โดยไม่ต้องแก้โค้ด
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-xl">
              <Eye className="w-4 h-4 text-amber-600" />
              <select
                value={livePreviewRole}
                onChange={(e) => {
                  const val = e.target.value as RoleCode | '';
                  setLivePreviewRole(val);
                  setPreviewRole(val || null);
                }}
                className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer"
              >
                <option value="">จำลองมุมมองสิทธิ์ (Preview as Role)</option>
                {(Object.keys(ROLE_METADATA) as RoleCode[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_METADATA[r].labelTh} ({r})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => startCreateMode()}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-indigo-600 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" /> + เพิ่มเมนูใหม่
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {PILLAR_FILTERS.map((pf) => (
              <button
                key={pf.code}
                type="button"
                onClick={() => setPillarFilter(pf.code)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  pillarFilter === pf.code
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                {pf.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ค้นหาชื่อเมนู หรือ slug..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Live Sidebar Preview Drawer */}
      {livePreviewRole && (
        <div className="rounded-2xl border-2 border-amber-400 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <Eye className="w-4 h-4" />
              Live Sidebar Preview สำหรับสิทธิ์: {ROLE_METADATA[livePreviewRole].labelTh} ({livePreviewRole}) — อัปเดตแถบด้านซ้ายจริงด้วยแล้ว
            </div>
            <button
              type="button"
              onClick={() => {
                setLivePreviewRole('');
                setPreviewRole(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
            >
              ปิด Preview
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {(previewTreeData?.tree || []).map((root) => (
              <div
                key={root.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs"
              >
                <div className="font-bold flex items-center gap-1.5">
                  <DynamicLucideIcon name={root.icon_name} className="w-3.5 h-3.5 text-indigo-600" />
                  {root.title_th}
                </div>
                {root.children && root.children.length > 0 && (
                  <div className="text-[11px] text-slate-500 mt-1 pl-4 space-y-0.5">
                    {root.children.map((ch) => (
                      <div key={ch.id}>• {ch.title_th}</div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Split Pane Workspace: Left Drag & Drop Tree (7 cols) / Right Sticky Inspector (5 cols) */}
      {/* LMS & CMS 1-Click Menu Composer Templates */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
        {(
          [
            {
              tpl: 'LMS_COURSE' as const,
              title: '+ สร้างคอร์สเรียน LMS',
              desc: 'หน่วยการเรียนรู้ ใบงาน วิดีโอ แบบทดสอบ แยกชั้น',
              grad: 'from-violet-600 to-fuchsia-600',
            },
            {
              tpl: 'CMS_ARTICLE' as const,
              title: '+ สร้างหน้าเนื้อหา CMS',
              desc: 'หน้าข่าวสาร คู่มือ ประกาศ และเอกสารดาวน์โหลด',
              grad: 'from-emerald-600 to-teal-600',
            },
            {
              tpl: 'IFRAME_EMBED' as const,
              title: '+ ฝัง Google Form / แอป',
              desc: 'ฝังเว็บ แบบสอบถาม Looker Studio ในเมนูทันที',
              grad: 'from-sky-600 to-cyan-600',
            },
            {
              tpl: 'FORM_CRUD' as const,
              title: '+ ฟอร์มเก็บข้อมูล (DB)',
              desc: 'สร้างฟิลด์บันทึกข้อมูล/พิกัด GPS ลงฐานข้อมูลกลาง',
              grad: 'from-indigo-600 to-blue-600',
            },
          ]
        ).map((card) => (
          <button
            key={card.tpl}
            type="button"
            onClick={() => startCreateMode(undefined, card.tpl)}
            className={`text-left p-3.5 rounded-2xl bg-gradient-to-br ${card.grad} text-white shadow-sm hover:brightness-105 transition cursor-pointer`}
          >
            <div className="font-black text-xs">{card.title}</div>
            <div className="text-[10.5px] opacity-90 mt-0.5 leading-snug">{card.desc}</div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT PANE */}
        <div className="xl:col-span-7 space-y-4">
          {isLoading ? (
            <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800 animate-pulse" />
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={filteredMenus.map((m) => m.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-5">
                  {groupedByPillar.map((grp) => (
                    <div key={grp.pillar} className="space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <span className={`px-2.5 py-1 rounded-lg border text-xs font-extrabold ${grp.meta.badgeClass}`}>
                          {grp.meta.titleTh} ({grp.items.length})
                        </span>
                      </div>
                      <div className="space-y-2">
                        {grp.items.map((m) => (
                          <SortableMenuCard
                            key={m.id}
                            menu={m}
                            isChild={Boolean(m.parent_id)}
                            isSelected={editingMenu?.id === m.id}
                            onSelectEdit={loadIntoInspector}
                            onAddChild={(parent) => startCreateMode(parent)}
                            onToggleVisible={(item) => toggleVisibleMutation.mutate(item)}
                            onDelete={(item) => {
                              if (confirm(`ยืนยันลบเมนู "${item.title_th}" ?`)) {
                                deleteMutation.mutate(item.id);
                              }
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>

        {/* RIGHT PANE: Sticky Inspector */}
        <div className="xl:col-span-5 xl:sticky xl:top-20 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-extrabold">
                {editingMenu ? `แก้ไข: ${editingMenu.title_th}` : 'สร้างเมนู / หน้าใหม่'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {editingMenu ? `ID: ${editingMenu.id}` : 'กรอกข้อมูลด้านล่างแล้วกดบันทึก'}
              </p>
            </div>
            {editingMenu && (
              <button
                type="button"
                onClick={() => startCreateMode()}
                className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
              >
                + สร้างใหม่
              </button>
            )}
          </div>

          {/* 3 Inspector Tabs */}
          <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setInspectorTab('general')}
              className={`py-1.5 rounded-lg cursor-pointer ${
                inspectorTab === 'general'
                  ? 'bg-white dark:bg-slate-900 shadow-2xs text-slate-900 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              1. ข้อมูลทั่วไป
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('rbac')}
              className={`py-1.5 rounded-lg cursor-pointer ${
                inspectorTab === 'rbac'
                  ? 'bg-white dark:bg-slate-900 shadow-2xs text-slate-900 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              2. สิทธิ์ (RBAC)
            </button>
            <button
              type="button"
              disabled={menuTypeWatch !== 'CUSTOM_PAGE'}
              onClick={() => setInspectorTab('custom')}
              className={`py-1.5 rounded-lg cursor-pointer disabled:opacity-40 ${
                inspectorTab === 'custom'
                  ? 'bg-white dark:bg-slate-900 shadow-2xs text-fuchsia-600'
                  : 'text-slate-500'
              }`}
            >
              3. LMS / CMS / Form
            </button>
          </div>

          <form onSubmit={form.handleSubmit(onSubmitForm)} className="space-y-4 text-xs">
            {/* TAB 1: GENERAL */}
            {inspectorTab === 'general' && (
              <div className="space-y-3">
                <div>
                  <label className="block font-bold mb-1">ชื่อเมนูภาษาไทย (title_th) *</label>
                  <input
                    {...form.register('title_th')}
                    onChange={(e) => {
                      form.setValue('title_th', e.target.value);
                      if (!editingMenu && !form.getValues('slug')) {
                        const auto = `page-${Date.now().toString().slice(-4)}`;
                        form.setValue('slug', auto);
                      }
                    }}
                    placeholder="เช่น ทะเบียนข้อมูล Sony TFP ประจำวัน"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                  {form.formState.errors.title_th && (
                    <p className="text-rose-500 text-[11px] mt-1">{form.formState.errors.title_th.message}</p>
                  )}
                </div>

                <div>
                  <label className="block font-bold mb-1">ชื่อภาษาอังกฤษ (title_en)</label>
                  <input
                    {...form.register('title_en')}
                    placeholder="Optional English label"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold mb-1">เสาหลัก (pillar_group)</label>
                    <select
                      {...form.register('pillar_group')}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold"
                    >
                      {(Object.keys(PILLAR_METADATA) as PillarGroup[]).map((pg) => (
                        <option key={pg} value={pg}>
                          {PILLAR_METADATA[pg].shortTitleTh}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold mb-1">เมนูหลัก (parent_id)</label>
                    <select
                      value={form.watch('parent_id') || ''}
                      onChange={(e) => form.setValue('parent_id', e.target.value || null)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    >
                      <option value="">ระดับบนสุด (Root Menu)</option>
                      {allMenus
                        .filter((m) => !m.parent_id && m.id !== editingMenu?.id)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            ↳ ใต้: {m.title_th}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Menu Type Segmented Control */}
                <div>
                  <label className="block font-bold mb-1">ประเภทเมนู (menu_type)</label>
                  <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                    {(['INTERNAL', 'CUSTOM_PAGE', 'EXTERNAL_LINK'] as MenuType[]).map((mt) => (
                      <button
                        key={mt}
                        type="button"
                        onClick={() => {
                          form.setValue('menu_type', mt);
                          if (mt === 'CUSTOM_PAGE') {
                            const sl = form.getValues('slug') || `custom-${Date.now().toString().slice(-4)}`;
                            form.setValue('slug', sl);
                            form.setValue('route_path', `/custom/${sl}`);
                            setInspectorTab('custom');
                          }
                        }}
                        className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                          menuTypeWatch === mt
                            ? 'bg-slate-900 text-white dark:bg-indigo-600'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {mt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Menu Scope Segmented Control (PUBLIC / ADMIN / BOTH) */}
                <div>
                  <label className="block font-bold mb-1">ขอบเขตการแสดงผล (menu_scope)</label>
                  <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                    {(
                      [
                        { code: 'ADMIN', label: 'ADMIN (หลังบ้าน)' },
                        { code: 'PUBLIC', label: 'PUBLIC (หน้าบ้าน)' },
                        { code: 'BOTH', label: 'BOTH (ทั้งสองฝั่ง)' },
                      ] as Array<{ code: MenuScope; label: string }>
                    ).map((sc) => (
                      <button
                        key={sc.code}
                        type="button"
                        onClick={() => form.setValue('menu_scope', sc.code)}
                        className={`py-1.5 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                          (menuScopeWatch || 'ADMIN') === sc.code
                            ? sc.code === 'PUBLIC'
                              ? 'bg-emerald-600 text-white'
                              : sc.code === 'BOTH'
                              ? 'bg-violet-600 text-white'
                              : 'bg-slate-900 text-white dark:bg-indigo-600'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {sc.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold mb-1">Slug *</label>
                    <input
                      {...form.register('slug')}
                      onChange={(e) => {
                        const sl = e.target.value;
                        form.setValue('slug', sl);
                        if (form.getValues('menu_type') === 'CUSTOM_PAGE') {
                          form.setValue('route_path', `/custom/${sl}`);
                        }
                      }}
                      placeholder="custom-form-1"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Route Path *</label>
                    <input
                      {...form.register('route_path')}
                      placeholder="/custom/form-1"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono"
                    />
                  </div>
                </div>

                {menuTypeWatch === 'EXTERNAL_LINK' && (
                  <div>
                    <label className="block font-bold mb-1">External URL</label>
                    <input
                      type="url"
                      value={form.watch('config_json')?.externalUrl || ''}
                      onChange={(e) =>
                        form.setValue('config_json', {
                          ...(form.getValues('config_json') || {}),
                          fields: customFields,
                          externalUrl: e.target.value,
                        })
                      }
                      placeholder="https://www.gprocurement.go.th"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                )}

                {/* Searchable Lucide Icon Picker */}
                <div className="relative">
                  <label className="block font-bold mb-1">ไอคอนเมนู (60+ Lucide Icons)</label>
                  <button
                    type="button"
                    onClick={() => setIconPickerOpen((v) => !v)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <DynamicLucideIcon name={iconWatch} className="w-4 h-4 text-indigo-600" />
                      <span>{iconWatch}</span>
                    </span>
                    <span className="text-indigo-600 font-bold">เลือกไอคอน</span>
                  </button>

                  {iconPickerOpen && (
                    <div className="mt-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl space-y-2 z-20">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={iconSearch}
                          onChange={(e) => setIconSearch(e.target.value)}
                          placeholder="ค้นหาเช่น พัสดุ, นักเรียน, ปพ.5, ai, chart..."
                          className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setIconPickerOpen(false)}
                          className="p-1 rounded hover:bg-slate-100 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-6 gap-1.5 max-h-48 overflow-y-auto">
                        {filteredIcons.map((ic) => {
                          const IconComp = ic.component;
                          return (
                            <button
                              key={ic.name}
                              type="button"
                              onClick={() => {
                                form.setValue('icon_name', ic.name);
                                setIconPickerOpen(false);
                              }}
                              title={ic.name}
                              className={`p-2 rounded-xl border flex flex-col items-center gap-1 hover:border-indigo-500 cursor-pointer ${
                                iconWatch === ic.name
                                  ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60'
                                  : 'border-slate-100 dark:border-slate-800'
                              }`}
                            >
                              <IconComp className="w-4 h-4" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Icon Gradient Color & Badge Tag for React Sidebar Popover */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold mb-1">สีไล่เฉดไอคอน (React Sidebar)</label>
                    <select
                      value={iconGradient}
                      onChange={(e) => setIconGradient(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 font-bold"
                    >
                      <option value="indigo">Indigo / Violet</option>
                      <option value="emerald">Emerald / Teal</option>
                      <option value="amber">Amber / Orange</option>
                      <option value="rose">Rose / Pink</option>
                      <option value="sky">Sky / Cyan</option>
                      <option value="violet">Violet / Fuchsia</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">ป้ายกำกับสั้น (Badge)</label>
                    <input
                      value={badgeText}
                      onChange={(e) => setBadgeText(e.target.value)}
                      placeholder="เช่น LMS, CMS, ใหม่"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="flex items-center gap-2 font-bold cursor-pointer">
                    <input type="checkbox" {...form.register('is_visible')} />
                    แสดงในแถบเมนู (is_visible)
                  </label>
                  <label className="flex items-center gap-2 font-bold cursor-pointer">
                    <input type="checkbox" {...form.register('is_system_locked')} />
                    ล็อกป้องกันการลบ (is_system_locked)
                  </label>
                </div>
              </div>
            )}

            {/* TAB 2: RBAC MATRIX */}
            {inspectorTab === 'rbac' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      form.setValue('allowed_role_codes', [
                        'SUPER_ADMIN',
                        'EXECUTIVE',
                        'MODULE_LEAD',
                        'TEACHER_STAFF',
                        'VIEWER_STUDENT',
                      ])
                    }
                    className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold hover:bg-slate-200 cursor-pointer"
                  >
                    เลือกทั้งหมด
                  </button>
                  <button
                    type="button"
                    onClick={() => form.setValue('allowed_role_codes', ['SUPER_ADMIN', 'EXECUTIVE'])}
                    className="px-3 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-200 font-bold cursor-pointer"
                  >
                    เฉพาะผู้บริหารและแอดมิน
                  </button>
                </div>

                <div className="space-y-2">
                  {(Object.keys(ROLE_METADATA) as RoleCode[]).map((roleCode) => {
                    const rm = ROLE_METADATA[roleCode];
                    const checked = allowedRolesWatch.includes(roleCode);
                    return (
                      <label
                        key={roleCode}
                        className={`block rounded-xl border p-3 cursor-pointer transition ${
                          checked
                            ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  form.setValue('allowed_role_codes', [...allowedRolesWatch, roleCode]);
                                } else {
                                  form.setValue(
                                    'allowed_role_codes',
                                    allowedRolesWatch.filter((r) => r !== roleCode)
                                  );
                                }
                              }}
                            />
                            <span className="font-extrabold">
                              Lv.{rm.level} {rm.labelTh}
                            </span>
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${rm.pillClass}`}>
                            {rm.code}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 pl-5">{rm.descriptionTh}</div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: LMS / CMS / EMBED / CUSTOM FORM BUILDER */}
            {inspectorTab === 'custom' && (
              <div className="space-y-3">
                <div>
                  <label className="block font-bold mb-1">รูปแบบหน้าเมนู (LMS / CMS Template)</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { k: 'LMS_COURSE', label: 'คอร์สเรียน LMS' },
                        { k: 'CMS_ARTICLE', label: 'หน้าเนื้อหา CMS' },
                        { k: 'IFRAME_EMBED', label: 'ฝังเว็บ / Google Form' },
                        { k: 'FORM_CRUD', label: 'ฟอร์มเก็บข้อมูล' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.k}
                        type="button"
                        onClick={() => setPageTemplate(opt.k)}
                        className={`py-1.5 px-2.5 rounded-xl font-black text-[11px] border cursor-pointer ${
                          pageTemplate === opt.k
                            ? 'bg-fuchsia-600 text-white border-fuchsia-600'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {pageTemplate === 'LMS_COURSE' && (
                  <div className="space-y-2.5">
                    <div className="rounded-xl bg-violet-50 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 p-2.5 text-[11px] text-violet-900 dark:text-violet-200">
                      เพิ่มหน่วยการเรียนรู้ ใบงาน วิดีโอ หรือแบบทดสอบสำหรับหน้า <strong>LMS Course</strong>
                    </div>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {lmsUnits.map((u, idx) => (
                        <div key={u.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold truncate">{u.title}</div>
                            <div className="text-[10px] text-slate-500">{u.gradeLevel} · {u.resourceType} · {u.hours} ชม.</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setLmsUnits((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 space-y-2 bg-slate-50/70 dark:bg-slate-950/60">
                      <input
                        value={newUnitTitle}
                        onChange={(e) => setNewUnitTitle(e.target.value)}
                        placeholder="ชื่อบทเรียน/หน่วย เช่น หน่วยที่ 1 แนวคิดเชิงคำนวณ"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                      />
                      <div className="grid grid-cols-3 gap-1.5">
                        <input value={newUnitGrade} onChange={(e) => setNewUnitGrade(e.target.value)} placeholder="ชั้น" className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5" />
                        <select value={newUnitType} onChange={(e) => setNewUnitType(e.target.value as typeof newUnitType)} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5">
                          <option value="LESSON">บทเรียน</option>
                          <option value="WORKSHEET">ใบงาน</option>
                          <option value="VIDEO">วิดีโอ</option>
                          <option value="QUIZ">แบบทดสอบ</option>
                          <option value="ASSIGNMENT">งานมอบหมาย</option>
                          <option value="LINK">ลิงก์เสริม</option>
                        </select>
                        <input type="number" min={1} value={newUnitHours} onChange={(e) => setNewUnitHours(Number(e.target.value) || 1)} placeholder="ชม." className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-center" />
                      </div>
                      <input value={newUnitUrl} onChange={(e) => setNewUnitUrl(e.target.value)} placeholder="ลิงก์สื่อ/วิดีโอ/ใบงาน (URL)" className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5" />
                      <input value={newUnitDesc} onChange={(e) => setNewUnitDesc(e.target.value)} placeholder="คำอธิบายสั้นๆ" className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5" />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newUnitTitle.trim()) return;
                          setLmsUnits((prev) => [
                            ...prev,
                            {
                              id: `u-${Date.now().toString().slice(-5)}`,
                              title: newUnitTitle.trim(),
                              gradeLevel: newUnitGrade.trim() || 'ทุกชั้น',
                              resourceType: newUnitType,
                              resourceUrl: newUnitUrl.trim(),
                              description: newUnitDesc.trim(),
                              hours: newUnitHours || 1,
                            },
                          ]);
                          setNewUnitTitle('');
                          setNewUnitUrl('');
                          setNewUnitDesc('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-violet-600 text-white font-bold cursor-pointer"
                      >
                        + เพิ่มหน่วยการเรียนรู้
                      </button>
                    </div>
                  </div>
                )}

                {pageTemplate === 'CMS_ARTICLE' && (
                  <div className="space-y-2">
                    <label className="block font-bold">เนื้อหาหน้า CMS (รองรับข้อความยาว / ประกาศ / คู่มือ)</label>
                    <textarea
                      rows={7}
                      value={cmsHtmlContent}
                      onChange={(e) => setCmsHtmlContent(e.target.value)}
                      placeholder="พิมพ์เนื้อหา ประกาศ ขั้นตอนการใช้งาน หรือรายการลิงก์สำหรับหน้า CMS นี้..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs"
                    />
                  </div>
                )}

                {pageTemplate === 'IFRAME_EMBED' && (
                  <div className="space-y-2">
                    <label className="block font-bold">ลิงก์สำหรับฝังหน้าเว็บ (Google Form / Sheet / Looker Studio / App)</label>
                    <input
                      type="url"
                      value={embedUrl}
                      onChange={(e) => setEmbedUrl(e.target.value)}
                      placeholder="https://docs.google.com/forms/d/e/.../viewform?embedded=true"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                )}

                {pageTemplate === 'FORM_CRUD' && (
                  <>
                    <div className="rounded-xl bg-fuchsia-50 dark:bg-fuchsia-950/40 border border-fuchsia-200 dark:border-fuchsia-800 p-3 text-[11px] text-fuchsia-900 dark:text-fuchsia-200">
                      ออกแบบฟิลด์ข้อมูลสำหรับ <strong>CUSTOM_PAGE</strong> (เก็บลงฐานข้อมูลกลาง Supabase)
                    </div>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {customFields.map((f, idx) => (
                        <div
                          key={`${f.field_key}-${idx}`}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-bold">
                              {f.label_th} {f.required && <span className="text-rose-500">*</span>}
                            </div>
                            <div className="text-[10.5px] font-mono text-slate-500">
                              {f.field_key} · {f.type}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setCustomFields((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 bg-slate-50/70 dark:bg-slate-950/60">
                      <div className="font-bold">เพิ่มฟิลด์ใหม่</div>
                      <input
                        type="text"
                        value={newFieldLabel}
                        onChange={(e) => setNewFieldLabel(e.target.value)}
                        placeholder="ชื่อฟิลด์ภาษาไทย เช่น ชื่อกิจกรรม, งบประมาณ"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={newFieldKey}
                          onChange={(e) => setNewFieldKey(e.target.value)}
                          placeholder="field_key (อังกฤษ)"
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                        />
                        <select
                          value={newFieldType}
                          onChange={(e) =>
                            setNewFieldType(e.target.value as CustomFormFieldInput['type'])
                          }
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                        >
                          {FIELD_TYPES.map((ft) => (
                            <option key={ft.value} value={ft.value}>
                              {ft.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      {newFieldType === 'select' && (
                        <input
                          type="text"
                          value={newFieldOptions}
                          onChange={(e) => setNewFieldOptions(e.target.value)}
                          placeholder="ตัวเลือกคั่นด้วยลูกน้ำ เช่น ผ่าน, ปรับปรุง, ดีเยี่ยม"
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                        />
                      )}
                      <div className="flex items-center justify-between pt-1">
                        <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newFieldReq}
                            onChange={(e) => setNewFieldReq(e.target.checked)}
                          />
                          บังคับกรอก (Required)
                        </label>
                        <button
                          type="button"
                          onClick={addCustomField}
                          className="px-3 py-1 rounded-lg bg-fuchsia-600 text-white font-bold cursor-pointer"
                        >
                          + เพิ่มฟิลด์
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={createMutation.isPending || updateMutation.isPending}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-indigo-600 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white font-bold text-xs cursor-pointer transition"
            >
              {editingMenu ? 'บันทึกการแก้ไขเมนู' : 'สร้างเมนูใหม่เข้าสู่ระบบ'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
