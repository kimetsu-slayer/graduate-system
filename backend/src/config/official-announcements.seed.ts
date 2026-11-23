import type { PrismaClient, MemoCategory } from "@prisma/client";

export interface OfficialAnnouncementSeedItem {
  slug: string;
  category: MemoCategory;
  publishedAt: string;
  title: string;
  content: string;
  isPinned: boolean;
  images: Array<{
    staticPublicPath: string;
    caption: string;
    originalFilename: string;
  }>;
}

/**
 * Authoritative EARIST Graduate School landing-page News & Announcements
 * backed by verified static posters in `frontend/public/images/landing/news/`.
 *
 * Idempotently seeded by `slug` so Administrators can edit, pin, unpublish,
 * or archive them in `/admin/memos` without losing changes on subsequent runs.
 */
export const OFFICIAL_LANDING_ANNOUNCEMENTS: OfficialAnnouncementSeedItem[] = [
  {
    slug: "comprehensive-exam-passers-2026",
    category: "EXAMINATION_RESULTS",
    publishedAt: "2026-09-06T08:00:00.000Z",
    title: "Congratulations, Comprehensive Examination Passers!",
    content: `The EARIST Graduate School proudly congratulates all graduate students who successfully passed the Comprehensive Examination held on September 6, 2026!

Your success is a testament to your dedication, perseverance, and commitment to academic excellence. This achievement marks another significant milestone in your graduate school journey and brings you one step closer to completing your degree.

May this accomplishment inspire you to continue pursuing excellence as you move forward to the next stage of your academic journey.

Congratulations, Passers!
Excellence • Integrity • Service`,
    isPinned: true,
    images: [
      {
        staticPublicPath:
          "/images/landing/news/comprehensive-exam-passers-cover.jpg",
        caption:
          "EARIST Graduate School List of Passers poster for the Comprehensive Examination held on September 6, 2026.",
        originalFilename: "comprehensive-exam-passers-cover.jpg",
      },
      {
        staticPublicPath:
          "/images/landing/news/comprehensive-exam-passers-edd.jpg",
        caption:
          "List of Comprehensive Examination passers for Doctor of Education Major in Educational Management (13 passers).",
        originalFilename: "comprehensive-exam-passers-edd.jpg",
      },
      {
        staticPublicPath:
          "/images/landing/news/comprehensive-exam-passers-phd-psych.jpg",
        caption:
          "List of Comprehensive Examination passers for Doctor of Philosophy in Industrial Psychology (4 passers).",
        originalFilename: "comprehensive-exam-passers-phd-psych.jpg",
      },
      {
        staticPublicPath:
          "/images/landing/news/comprehensive-exam-passers-maed.jpg",
        caption:
          "List of Comprehensive Examination passers for Master of Arts in Education Major in Administration and Supervision (7 passers).",
        originalFilename: "comprehensive-exam-passers-maed.jpg",
      },
    ],
  },
  {
    slug: "comprehensive-exam-rescheduled-2026",
    category: "IMPORTANT_ANNOUNCEMENT",
    publishedAt: "2026-09-06T06:00:00.000Z",
    title: "Comprehensive Examination Rescheduled to September 6, 2026",
    content: `Please be informed that the Graduate School Comprehensive Examination has been RESCHEDULED to September 6, 2026 (Sunday).

Call Time: 7:00 AM
Testing Rooms: The list of assigned testing rooms will be available at the Graduate School Office.

All examinees are reminded to arrive at their assigned testing rooms by 7:00 AM, bring the necessary examination requirements, and observe proper examination protocols.

See you tomorrow, examinees!
Please stay safe, and good luck!

GRADUATE SCHOOL
EARIST`,
    isPinned: false,
    images: [
      {
        staticPublicPath:
          "/images/landing/news/comprehensive-exam-rescheduled.jpg",
        caption:
          "EARIST Graduate School announcement poster: Comprehensive Examination rescheduled to September 6, 2026 (Sunday) with 7:00 AM call time.",
        originalFilename: "comprehensive-exam-rescheduled.jpg",
      },
    ],
  },
  {
    slug: "enrollment-extended-habagat-2026",
    category: "ENROLLMENT_ADVISORY",
    publishedAt: "2026-09-03T08:00:00.000Z",
    title: "Graduate School Enrollment Extended Until September 3, 2026",
    content: `Dear EARIST Graduate School Students,

In consideration of the prevailing Southwest Monsoon (Habagat) and to provide students from affected areas sufficient time to complete their enrollment, the Graduate School enrollment period is extended until September 3, 2026.

We encourage all students who have not yet completed their enrollment to take advantage of this extension and accomplish the necessary requirements within the extended period.

Most importantly, please prioritize your safety. Avoid unnecessary travel, stay updated with weather advisories, and follow the guidance of local authorities, especially those in areas affected by heavy rains and flooding.

Stay safe, everyone! Take care and be guided accordingly.

EARIST Graduate School
Excellence. Innovation. Service. Since 1945.`,
    isPinned: false,
    images: [
      {
        staticPublicPath:
          "/images/landing/news/enrollment-extended-habagat.jpg",
        caption:
          "EARIST Graduate School announcement poster: Enrollment extended until September 3, 2026 due to the Southwest Monsoon.",
        originalFilename: "enrollment-extended-habagat.jpg",
      },
    ],
  },
];

/**
 * Ensures the 3 official EARIST landing announcements exist in `memos`
 * with their multi-photo `memo_attachments`. Never overwrites existing rows
 * so Admin edits/archiving remain authoritative.
 */
export async function reconcileOfficialLandingAnnouncements(
  prisma: PrismaClient,
): Promise<{ created: number; skipped: number }> {
  const adminUser = await prisma.user.findFirst({
    where: { role: "ADMIN", isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  if (!adminUser) {
    return { created: 0, skipped: OFFICIAL_LANDING_ANNOUNCEMENTS.length };
  }

  let created = 0;
  let skipped = 0;

  for (const item of OFFICIAL_LANDING_ANNOUNCEMENTS) {
    const existing = await prisma.memo.findUnique({
      where: { slug: item.slug },
      select: { id: true },
    });

    if (existing) {
      skipped += 1;
      continue;
    }

    const publishedDate = new Date(item.publishedAt);
    await prisma.memo.create({
      data: {
        slug: item.slug,
        createdById: adminUser.id,
        title: item.title,
        content: item.content,
        category: item.category,
        targetAudience: "ALL",
        isPublic: true,
        isPinned: item.isPinned,
        isArchived: false,
        publishedAt: publishedDate,
        sentAt: publishedDate,
        attachments: {
          create: item.images.map((img, index) => ({
            kind: "IMAGE",
            staticPublicPath: img.staticPublicPath,
            originalFilename: img.originalFilename,
            verifiedMimeType: "image/jpeg",
            caption: img.caption,
            displayOrder: index,
          })),
        },
      },
    });
    created += 1;
  }

  return { created, skipped };
}
