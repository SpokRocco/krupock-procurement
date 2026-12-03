import bcrypt from 'bcryptjs';
import { PrismaClient, RoleCode, PillarCode } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Ban Hat Khet Smart Teacher & School Innovation Platform (OBEC)...');

  const passwordHash = await bcrypt.hash('1234', 10);

  // 1. School Settings (Admin = นายปิยะพันธุ์ ขันไร่, Director intentionally blank to fill later)
  await prisma.schoolSetting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      schoolName: 'โรงเรียนบ้านหาดเค็ด',
      schoolCode: '1055010042',
      affiliation: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาน่าน เขต 1 (สพฐ.)',
      address: '207 หมู่ที่ 1 ตำบลเมืองจัง อำเภอภูเพียง จังหวัดน่าน 55000',
      phone: '084-949-3448',
      academicYear: '2569',
      semester: '2',
      fiscalYear: '2570',
      adminDisplayName: 'นายปิยะพันธุ์ ขันไร่',
      directorName: '', // Blank by owner's preference
      directorTitle: 'ผู้อำนวยการโรงเรียนบ้านหาดเค็ด',
      procurementHeadName: 'นายปิยะพันธุ์ ขันไร่',
      garudaEnabledByDefault: true,
    },
  });

  // 2. 5 Hierarchical Roles Seed Users
  const superAdmin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: { fullName: 'นายปิยะพันธุ์ ขันไร่', role: RoleCode.SUPER_ADMIN },
    create: {
      username: 'admin',
      email: 'piyapun.kh@gmail.com',
      passwordHash,
      fullName: 'นายปิยะพันธุ์ ขันไร่',
      position: 'ครู วิทยฐานะครูชำนาญการ / ผู้ดูแลระบบ',
      academicStanding: 'ครูชำนาญการ',
      role: RoleCode.SUPER_ADMIN,
      assignedPillars: [
        'CLASSROOM',
        'INNOVATION',
        'PROCUREMENT',
        'GENERAL',
      ],
    },
  });

  await prisma.user.upsert({
    where: { username: 'executive' },
    update: {},
    create: {
      username: 'executive',
      email: 'director@banhatkhet.ac.th',
      passwordHash,
      fullName: 'ผู้บริหารสถานศึกษา (รอกรอกชื่อภายหลัง)',
      position: 'ผู้อำนวยการโรงเรียนบ้านหาดเค็ด',
      role: RoleCode.EXECUTIVE,
      assignedPillars: [],
    },
  });

  await prisma.user.upsert({
    where: { username: 'lead_innovation' },
    update: {},
    create: {
      username: 'lead_innovation',
      email: 'lead.inno@banhatkhet.ac.th',
      passwordHash,
      fullName: 'นางสาวเสาวนีย์ เทพคำ',
      position: 'หัวหน้ากลุ่มงานวิชาการและนวัตกรรม',
      role: RoleCode.MODULE_LEAD,
      assignedPillars: ['INNOVATION', 'CLASSROOM'],
    },
  });

  await prisma.user.upsert({
    where: { username: 'teacher' },
    update: {},
    create: {
      username: 'teacher',
      email: 'teacher@banhatkhet.ac.th',
      passwordHash,
      fullName: 'นางสาวอนุสรา อนันต์',
      position: 'ครูผู้สอน / คณะกรรมการตรวจรับ',
      role: RoleCode.TEACHER_STAFF,
      assignedPillars: ['CLASSROOM'],
    },
  });

  await prisma.user.upsert({
    where: { username: 'student' },
    update: {},
    create: {
      username: 'student',
      email: 'student@banhatkhet.ac.th',
      passwordHash,
      fullName: 'ตัวแทนนักเรียนโครงงาน "น้องลิ้นจี่"',
      position: 'นักเรียน / ผู้เยี่ยมชม',
      role: RoleCode.VIEWER_STUDENT,
      assignedPillars: ['INNOVATION'],
    },
  });

  // 3. Dynamic Navigation Menus (4 Pillars + System Manager)
  const menuDefinitions: Array<{
    slug: string;
    parentSlug?: string;
    pillar_group: PillarCode;
    title_th: string;
    title_en: string;
    route_path: string;
    icon_name: string;
    sort_order: number;
    is_system_locked: boolean;
    allowed_role_codes: RoleCode[];
    config_json?: object;
  }> = [
    {
      slug: 'pillar-classroom',
      pillar_group: PillarCode.CLASSROOM,
      title_th: 'งานธุรการชั้นเรียน & วิชาการ',
      title_en: 'Classroom Admin & Pp.5',
      route_path: '/classroom',
      icon_name: 'GraduationCap',
      sort_order: 10,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
    },
    {
      slug: 'classroom-attendance',
      parentSlug: 'pillar-classroom',
      pillar_group: PillarCode.CLASSROOM,
      title_th: 'เช็กชื่อรายวัน & สถิติมาเรียน',
      title_en: 'Daily Attendance',
      route_path: '/classroom/attendance',
      icon_name: 'CheckSquare',
      sort_order: 11,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
    },
    {
      slug: 'classroom-pp5-gradebook',
      parentSlug: 'pillar-classroom',
      pillar_group: PillarCode.CLASSROOM,
      title_th: 'วัดผล ปพ.5 ตามตัวชี้วัด',
      title_en: 'OBEC Gradebook (Pp.5)',
      route_path: '/classroom/gradebook',
      icon_name: 'BookOpenCheck',
      sort_order: 12,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
    },
    {
      slug: 'classroom-homevisit-sdq',
      parentSlug: 'pillar-classroom',
      pillar_group: PillarCode.CLASSROOM,
      title_th: 'เยี่ยมบ้าน (GPS) & ประเมิน SDQ',
      title_en: 'Home Visit & SDQ',
      route_path: '/classroom/home-visits',
      icon_name: 'MapPin',
      sort_order: 13,
      is_system_locked: false,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
    },
    {
      slug: 'pillar-innovation',
      pillar_group: PillarCode.INNOVATION,
      title_th: 'งานนวัตกรรม & น้องลิ้นจี่',
      title_en: 'Innovation & Nong Lychee',
      route_path: '/innovation',
      icon_name: 'Lightbulb',
      sort_order: 20,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF', 'VIEWER_STUDENT'],
    },
    {
      slug: 'innovation-registry',
      parentSlug: 'pillar-innovation',
      pillar_group: PillarCode.INNOVATION,
      title_th: 'ทะเบียนโครงงาน PDCA & น้องลิ้นจี่',
      title_en: 'Innovation Registry',
      route_path: '/innovation/projects',
      icon_name: 'Sparkles',
      sort_order: 21,
      is_system_locked: false,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF', 'VIEWER_STUDENT'],
    },
    {
      slug: 'innovation-showcase',
      parentSlug: 'pillar-innovation',
      pillar_group: PillarCode.INNOVATION,
      title_th: 'Public Showcase เว็บแสดงผลงาน',
      title_en: 'Public Showcase',
      route_path: '/showcase',
      icon_name: 'Globe',
      sort_order: 22,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF', 'VIEWER_STUDENT'],
    },
    {
      slug: 'pillar-procurement',
      pillar_group: PillarCode.PROCUREMENT,
      title_th: 'งานพัสดุและครุภัณฑ์ (สพฐ.)',
      title_en: 'Procurement & Assets',
      route_path: '/procurement',
      icon_name: 'PackageCheck',
      sort_order: 30,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
    },
    {
      slug: 'procurement-requests',
      parentSlug: 'pillar-procurement',
      pillar_group: PillarCode.PROCUREMENT,
      title_th: 'จัดซื้อจัดจ้าง & e-GP (4 บค.+2 คำสั่ง)',
      title_en: 'Procurement & e-GP',
      route_path: '/procurement/requests',
      icon_name: 'FileSpreadsheet',
      sort_order: 31,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
    },
    {
      slug: 'procurement-assets-qr',
      parentSlug: 'pillar-procurement',
      pillar_group: PillarCode.PROCUREMENT,
      title_th: 'ทะเบียนครุภัณฑ์ หค. & QR Scan',
      title_en: 'Asset Registry & QR',
      route_path: '/procurement/assets',
      icon_name: 'QrCode',
      sort_order: 32,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
    },
    {
      slug: 'pillar-general',
      pillar_group: PillarCode.GENERAL,
      title_th: 'งานอื่นๆ บริหาร & Sony TFP',
      title_en: 'General Duties & Sony TFP',
      route_path: '/general',
      icon_name: 'Briefcase',
      sort_order: 40,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
    },
    {
      slug: 'general-sony-tfp',
      parentSlug: 'pillar-general',
      pillar_group: PillarCode.GENERAL,
      title_th: 'โครงการ & งาน Sony TFP (Kanban)',
      title_en: 'Sony TFP & Projects',
      route_path: '/general/projects',
      icon_name: 'KanbanSquare',
      sort_order: 41,
      is_system_locked: false,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
      config_json: {
        subtitle: 'พื้นที่ติดตามงาน Sony TFP และโครงการมาตรฐาน 3 ด้าน',
        badgeText: 'Sony TFP',
      },
    },
    {
      slug: 'system-reports',
      pillar_group: PillarCode.SYSTEM,
      title_th: 'ศูนย์รายงานราชการ สพฐ. (PDF/Excel)',
      title_en: 'OBEC Report Center',
      route_path: '/reports',
      icon_name: 'Award',
      sort_order: 50,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE', 'MODULE_LEAD', 'TEACHER_STAFF'],
    },
    {
      slug: 'system-menu-builder',
      pillar_group: PillarCode.SYSTEM,
      title_th: 'จัดการเมนูไดนามิก & Custom Pages',
      title_en: 'Menu & Module Builder',
      route_path: '/system/menus',
      icon_name: 'Sliders',
      sort_order: 60,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN'],
    },
    {
      slug: 'system-audit-users',
      pillar_group: PillarCode.SYSTEM,
      title_th: 'ผู้ใช้งาน 5 ระดับ & Audit Logs',
      title_en: 'Users & Audit Logs',
      route_path: '/system/audit',
      icon_name: 'ShieldCheck',
      sort_order: 70,
      is_system_locked: true,
      allowed_role_codes: ['SUPER_ADMIN', 'EXECUTIVE'],
    },
  ];

  const slugToId: Record<string, string> = {};
  for (const item of menuDefinitions) {
    const parent_id = item.parentSlug ? slugToId[item.parentSlug] ?? null : null;
    const saved = await prisma.navigationMenu.upsert({
      where: { slug: item.slug },
      update: {
        title_th: item.title_th,
        title_en: item.title_en,
        pillar_group: item.pillar_group,
        parent_id,
        route_path: item.route_path,
        icon_name: item.icon_name,
        sort_order: item.sort_order,
        allowed_role_codes: item.allowed_role_codes,
      },
      create: {
        parent_id,
        pillar_group: item.pillar_group,
        title_th: item.title_th,
        title_en: item.title_en,
        slug: item.slug,
        route_path: item.route_path,
        icon_name: item.icon_name,
        sort_order: item.sort_order,
        is_visible: true,
        is_system_locked: item.is_system_locked,
        allowed_role_codes: item.allowed_role_codes,
        menu_type: 'INTERNAL',
        config_json: item.config_json ?? undefined,
      },
    });
    slugToId[item.slug] = saved.id;
  }

  // 4. Pillar 1 Sample Classroom, Students, Attendance & Pp.5 Course
  const classroom = await prisma.academicClassroom.upsert({
    where: {
      academicYear_semester_gradeLevel_roomNumber: {
        academicYear: '2569',
        semester: '2',
        gradeLevel: 'ป.6',
        roomNumber: '1',
      },
    },
    update: {},
    create: {
      academicYear: '2569',
      semester: '2',
      gradeLevel: 'ป.6',
      roomNumber: '1',
      homeroomTeacherId: superAdmin.id,
      studentCountGoal: 18,
    },
  });

  const sampleStudents = [
    { studentCode: 'HK-69001', prefix: 'เด็กชาย', firstName: 'ธนกฤต', lastName: 'ไชยวงศ์', studentNumber: 1, gender: 'M' },
    { studentCode: 'HK-69002', prefix: 'เด็กหญิง', firstName: 'ศรัญญา', lastName: 'วงศ์พนาสิน', studentNumber: 2, gender: 'F' },
    { studentCode: 'HK-69003', prefix: 'เด็กหญิง', firstName: 'กุลภรณ์', lastName: 'วิไชยยา', studentNumber: 3, gender: 'F' },
    { studentCode: 'HK-69004', prefix: 'เด็กชาย', firstName: 'ธนิสรณ์', lastName: 'ชาวชัยนาท', studentNumber: 4, gender: 'M' },
  ];

  const savedStudents = [];
  for (const st of sampleStudents) {
    const row = await prisma.student.upsert({
      where: { studentCode: st.studentCode },
      update: {},
      create: {
        ...st,
        classroomId: classroom.id,
        guardianName: 'ผู้ปกครองตัวอย่าง',
        guardianPhone: '081-000-0000',
      },
    });
    savedStudents.push(row);
  }

  const course = await prisma.subjectCourse.upsert({
    where: {
      subjectCode_classroomId: {
        subjectCode: 'ว16101',
        classroomId: classroom.id,
      },
    },
    update: {},
    create: {
      subjectCode: 'ว16101',
      subjectName: 'วิทยาศาสตร์และเทคโนโลยี (วิทยาการคำนวณ)',
      learningArea: 'วิทยาศาสตร์และเทคโนโลยี',
      subjectType: 'พื้นฐาน',
      credits: 1.0,
      hoursPerYear: 40,
      classroomId: classroom.id,
      teacherId: superAdmin.id,
      scoreConfigJson: {
        formativeRatio: 60,
        midtermRatio: 20,
        finalRatio: 20,
        indicators: [
          { code: 'ว 4.2 ป.6/1', maxScore: 20, title: 'การใช้เหตุผลเชิงตรรกะแก้ปัญหา' },
          { code: 'ว 4.2 ป.6/2', maxScore: 20, title: 'การออกแบบและเขียนโปรแกรมอย่างง่าย' },
          { code: 'ว 4.2 ป.6/3', maxScore: 20, title: 'การใช้อินเทอร์เน็ตค้นหาข้อมูลอย่างปลอดภัย' },
        ],
      },
    },
  });

  if (savedStudents[0]) {
    await prisma.gradebookScore.upsert({
      where: { courseId_studentId: { courseId: course.id, studentId: savedStudents[0].id } },
      update: {},
      create: {
        courseId: course.id,
        studentId: savedStudents[0].id,
        indicatorScoresJson: { 'ว 4.2 ป.6/1': 18, 'ว 4.2 ป.6/2': 19, 'ว 4.2 ป.6/3': 17 },
        formativeTotal: 54,
        midtermScore: 17,
        finalScore: 18,
        totalScore: 89,
        grade: '4',
        traitsLevel: 3,
        rtwLevel: 3,
      },
    });

    await prisma.homeVisitAndSdqLog.create({
      data: {
        studentId: savedStudents[0].id,
        visitDate: new Date('2026-11-20'),
        latitude: 18.8124,
        longitude: 100.8152,
        addressText: 'บ้านหาดเค็ด หมู่ 1 ต.เมืองจัง อ.ภูเพียง จ.น่าน',
        summaryNote: 'นักเรียนอาศัยอยู่กับครอบครัว บรรยากาศเอื้อต่อการเรียนรู้ สนใจโครงงานคอมพิวเตอร์',
        photoUrlsJson: [],
        sdqScoresJson: { emotional: 1, conduct: 1, hyperactivity: 2, peer: 1, prosocial: 9 },
        sdqRiskLevel: 'NORMAL',
        recordedById: superAdmin.id,
      },
    });
  }

  // 5. Pillar 2 Innovation Registry + "น้องลิ้นจี่" Project (Public Showcase)
  await prisma.innovationProject.upsert({
    where: { code: 'INNO-LYCHEE-2569' },
    update: {},
    create: {
      code: 'INNO-LYCHEE-2569',
      title: 'นวัตกรรม "น้องลิ้นจี่" — สื่อการเรียนรู้เชิงรุกและผู้ช่วยอัจฉริยะส่งเสริมทักษะผู้เรียน',
      category: 'NONG_LYCHEE',
      projectGroup: 'นวัตกรรมสถานศึกษา (กลุ่มงานวิชาการและเทคโนโลยี)',
      summary:
        'การบูรณาการโครงการ "น้องลิ้นจี่" เข้าสู่แพลตฟอร์มการเรียนรู้ของโรงเรียนบ้านหาดเค็ด เพื่อพัฒนาทักษะการคิดวิเคราะห์ การสร้างสื่อ และการใช้เทคโนโลยีดิจิทัลตามกรอบ PDCA',
      pdcaJson: {
        plan: 'วิเคราะห์บริบทผู้เรียนโรงเรียนบ้านหาดเค็ดและออกแบบต้นแบบนวัตกรรม "น้องลิ้นจี่"',
        do: 'จัดกิจกรรมการเรียนรู้เชิงรุกและทดลองใช้จริงร่วมกับนักเรียนระดับประถมและมัธยมต้น',
        check: 'ประเมินผลสัมฤทธิ์ทางการเรียนและความพึงพอใจเทียบเกณฑ์ สพฐ.',
        act: 'ปรับปรุงชุดกิจกรรมและเผยแพร่ผ่านหน้า Public Showcase ของสถานศึกษา',
      },
      obecStandardsTags: [
        'มาตรฐานที่ 1 คุณภาพของผู้เรียน',
        'มาตรฐานที่ 3 กระบวนการจัดการเรียนการสอนที่เน้นผู้เรียนเป็นสำคัญ',
      ],
      vpaIndicator: 'ประเด็นท้าทาย วPA ด้านการสร้างและพัฒนาสื่อ นวัตกรรม เทคโนโลยี',
      academicYear: '2569',
      isPublicShowcase: true,
      mediaGalleryJson: [],
      awardsJson: [
        { level: 'เขตพื้นที่การศึกษา', title: 'นวัตกรรมสถานศึกษาต้นแบบ สพป.น่าน เขต 1', year: '2569' },
      ],
      leadTeacherId: superAdmin.id,
      status: 'PUBLISHED',
    },
  });

  // 6. Pillar 3 Assets ("หค.") & Procurement Requests (2570 Sheet Seed)
  const sampleAssets = [
    {
      assetCode: 'หค.6730-0100-001/2562',
      name: 'โปรเจคเตอร์ Viewsonics',
      brandModel: 'Viewsonics',
      category: 'อุปกรณ์ส่วนประกอบเครื่องไฟฟ้า , เครื่องอิเลคทรอนิค',
      qty: 1,
      unitPrice: 12000,
      totalValue: 12000,
      location: 'ห้องคอมพิวเตอร์',
      custodianName: 'นายปิยะพันธุ์ ขันไร่',
      budgetSource: 'เงินบริจาค',
      acquiredDate: new Date('2019-01-30'),
      qrPayload: 'OBEC-ASSET://1055010042/หค.6730-0100-001/2562',
    },
    {
      assetCode: 'หค.7440-0101-011/2568',
      name: 'คอมพิวเตอร์ตั้งโต๊ะ Asus',
      brandModel: 'Asus',
      category: 'อุปกรณ์ส่วนประกอบเครื่องไฟฟ้า , เครื่องอิเลคทรอนิค',
      qty: 1,
      unitPrice: 15990,
      totalValue: 15990,
      location: 'ชั้นประถมศึกษาปีที่ 1',
      custodianName: 'นางเบญจววรณ อุ่นกาศ',
      budgetSource: 'เงินงบประมาณ',
      acquiredDate: new Date('2025-09-27'),
      qrPayload: 'OBEC-ASSET://1055010042/หค.7440-0101-011/2568',
    },
  ];

  for (const a of sampleAssets) {
    await prisma.assetItem.upsert({
      where: { assetCode: a.assetCode },
      update: {},
      create: a,
    });
  }

  const existingProcurement = await prisma.procurementRequest.findFirst({
    where: { poNumber: '2/2570' },
  });
  if (!existingProcurement) {
    await prisma.procurementRequest.create({
      data: {
        poNumber: '2/2570',
        memoSeries: '23-26/2570',
        orderSeries: '192-193/2569',
        bookVolume: '01/2570',
        pageRange: '11-20',
        egpProjectNo: '69119488315',
        egpContractControlNo: '691114420879',
        egpInspectControlNo: '6911A1610591',
        title: 'โครงการพัฒนาหลักสูตรสถานศึกษาและกระบวนการเรียนรู้ (28 รายการ)',
        method: 'SPECIFIC',
        budgetSource: 'เงินอุดหนุนรายหัว (เรียนฟรี 15 ปี)',
        vendorName: 'ห้างหุ้นส่วนจำกัด เทพฐานะกิจ กรุ๊ป',
        vendorTaxId: '3559900044380',
        totalAmount: 6310,
        itemsJson: [
          {
            itemName: 'กระดาษถ่ายเอกสาร A4 70g Double A และวัสดุการเรียนรู้ (28 รายการ)',
            specification: 'ตามรายละเอียดใบสั่งซื้อ 2/2570',
            qty: 1,
            unit: 'ชุด',
            unitPrice: 6310,
          },
        ],
        committeeJson: {
          specMaker: 'นางสาวเสาวนีย์ เทพคำ',
          inspectorChair: 'นางสาวอนุสรา อนันต์',
          inspectors: ['นางสาวอนุสรา อนันต์'],
        },
        workflowStatus: 'PENDING_APPROVAL',
        requestedById: superAdmin.id,
      },
    });
  }

  // 7. Pillar 4 General Duties & "Sony TFP" Project
  await prisma.schoolProjectTask.upsert({
    where: { code: 'SONY-TFP-2569' },
    update: {},
    create: {
      code: 'SONY-TFP-2569',
      pillarTag: 'SONY_TFP',
      title: 'งานบูรณาการ Sony TFP (งานอื่นๆ และงานบริหาร)',
      description:
        'รวบรวมข้อมูล แผนปฏิบัติการ เอกสารอ้างอิง และตัวชี้วัดของโปรเจกต์ Sony TFP เข้าสู่พื้นที่งานเสาหลักที่ 4 รองรับการต่อยอดฟิลด์ข้อมูลเฉพาะผ่าน JSONB customFields',
      obecStandard: 'STD_2_MANAGEMENT',
      budgetAmount: 0,
      spentAmount: 0,
      kanbanStatus: 'IN_PROGRESS',
      priority: 'HIGH',
      assignedToId: superAdmin.id,
      customFields: {
        sourceSystem: 'Sony TFP',
        ownerAccount: 'piyapun.kh@gmail.com',
        integrationScope: 'Pillar 4 — General Duties & Administration',
      },
    },
  });

  // 8. 4 Official OBEC Report Templates
  const reportTemplates = [
    {
      code: 'OBEC_MEMO' as const,
      name: 'บันทึกข้อความขออนุมัติ (โครงการ / จัดซื้อจัดจ้าง)',
      description: 'แบบฟอร์มบันทึกข้อความตราครุฑ 1.5 ซม. ตามระเบียบงานสารบรรณ',
      showGaruda: true,
      marginsConfigJson: { topCm: 2.5, leftCm: 3.0, rightCm: 2.0, bottomCm: 2.0 },
      htmlLayoutTemplate: '<div>{{content}}</div>',
    },
    {
      code: 'PP5_SUMMARY' as const,
      name: 'แบบสรุปผลสัมฤทธิ์และเวลาเรียนรายวิชา (ปพ.5)',
      description: 'รายงานสรุปคะแนนตัวชี้วัด เกรด 8 ระดับ คุณลักษณะอันพึงประสงค์ และเวลาเรียน',
      showGaruda: false,
      marginsConfigJson: { topCm: 2.0, leftCm: 2.5, rightCm: 2.0, bottomCm: 2.0 },
      htmlLayoutTemplate: '<div>{{content}}</div>',
    },
    {
      code: 'ASSET_REGISTER' as const,
      name: 'ทะเบียนคุมทรัพย์สินและรายงานตรวจนับพัสดุประจำปี (หค.)',
      description: 'บัญชีคุมครุภัณฑ์รหัสสถานศึกษา หค. และสรุปการตรวจนับประจำปี สพฐ.',
      showGaruda: true,
      marginsConfigJson: { topCm: 2.5, leftCm: 3.0, rightCm: 2.0, bottomCm: 2.0 },
      htmlLayoutTemplate: '<div>{{content}}</div>',
    },
    {
      code: 'PROJECT_EVAL_3STD' as const,
      name: 'รายงานผลการดำเนินงานโครงการและนวัตกรรมตามมาตรฐานการศึกษา 3 ด้าน',
      description: 'รายงานโครงการ Sony TFP นวัตกรรมน้องลิ้นจี่ และงานสถานศึกษาตามมาตรฐาน สพฐ.',
      showGaruda: true,
      marginsConfigJson: { topCm: 2.5, leftCm: 3.0, rightCm: 2.0, bottomCm: 2.0 },
      htmlLayoutTemplate: '<div>{{content}}</div>',
    },
  ];

  for (const rt of reportTemplates) {
    await prisma.obecReportTemplate.upsert({
      where: { code: rt.code },
      update: {},
      create: {
        ...rt,
        paperSize: 'A4',
        useThaiNumeralsDefault: false,
        isSystem: true,
      },
    });
  }

  console.log('Seed complete:', {
    superAdmin: superAdmin.username,
    classroom: `${classroom.gradeLevel}/${classroom.roomNumber}`,
    course: course.subjectCode,
  });
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
