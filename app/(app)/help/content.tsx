// Shareable help content (server components, no data). ScoringGuide is the
// full points reference also shown on /help; UsageGuide is the short
// how-to shown in the settings sheet. All copy is spec-factual
// (docs/03-scoring-rules.md, docs/05-timezone-and-deadlines.md).

import { Badge } from "@/components/ui/badge";
import { GlassCard } from "@/components/ui/glass-card";
import { InfoCard } from "@/components/ui/info-card";
import { SectionHeader } from "@/components/ui/section-header";
import { SummaryRow } from "@/components/ui/summary-row";

const calendarIcon = (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth="2.5"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
    />
  </svg>
);

const shieldIcon = (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth="2.5"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
    />
  </svg>
);

const sumIcon = (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth="2.5"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15 8.25H9m6 3H9m3 6-3-3h1.5a3 3 0 1 0 0-6M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
    />
  </svg>
);

export function ScoringGuide() {
  return (
    <div className="space-y-5">
      <div>
        <SectionHeader title="القاعدة اليومية: 100 نقطة" />
        <GlassCard>
          <div className="space-y-2">
            <SummaryRow
              label="الصلاة (5 فروض × 8)"
              value={<span dir="ltr">40</span>}
              valueClass="text-banhafade-accent"
            />
            <SummaryRow
              label="النظام الغذائي"
              value={<span dir="ltr">15</span>}
            />
            <SummaryRow label="النوم" value={<span dir="ltr">10</span>} />
            <SummaryRow label="القرآن" value={<span dir="ltr">10</span>} />
            <SummaryRow
              label="الدراسة / الإنتاجية"
              value={<span dir="ltr">15</span>}
            />
            <SummaryRow
              label="تجنّب الريلز"
              value={<span dir="ltr">10</span>}
            />
          </div>
        </GlassCard>
      </div>

      <div>
        <SectionHeader title="نقاط كل صلاة" />
        <GlassCard>
          <div className="space-y-2">
            <SummaryRow
              label="في وقتها + جماعة"
              value={<span dir="ltr">8</span>}
              valueClass="text-banhafade-accent"
            />
            <SummaryRow
              label="في وقتها + في البيت"
              value={<span dir="ltr">6</span>}
            />
            <SummaryRow
              label="متأخرة + جماعة"
              value={<span dir="ltr">6</span>}
            />
            <SummaryRow
              label="متأخرة + في البيت"
              value={<span dir="ltr">4</span>}
            />
            <SummaryRow label="لم تُصلَّ" value={<span dir="ltr">0</span>} />
          </div>
        </GlassCard>
      </div>

      <div>
        <SectionHeader title="التمرين (السبت – الجمعة)" />
        <GlassCard>
          <div className="space-y-2">
            <SummaryRow
              label="الالتزام الأسبوعي"
              value={
                <Badge color="accent">
                  <span dir="ltr">+20</span>
                </Badge>
              }
            />
            <SummaryRow
              label="عدم الالتزام"
              value={
                <Badge color="gray">
                  <span dir="ltr">0</span>
                </Badge>
              }
            />
          </div>
        </GlassCard>
        <div className="mt-2">
          <InfoCard
            className=""
            color="accent"
            icon={calendarIcon}
            title="التسجيل متاح يوم الجمعة فقط."
          />
        </div>
      </div>

      <div>
        <SectionHeader title="العادات السيئة (نقاط إضافية بدون سقف)" />
        <GlassCard>
          <div className="space-y-2">
            <SummaryRow
              label="التدخين"
              value={
                <Badge color="accent">
                  <span dir="ltr">+7</span>
                  <span>&nbsp;/ يوم</span>
                </Badge>
              }
            />
            <SummaryRow
              label="الفيب / الشيشة الإلكترونية"
              value={
                <Badge color="accent">
                  <span dir="ltr">+7</span>
                  <span>&nbsp;/ يوم</span>
                </Badge>
              }
            />
            <SummaryRow
              label="الإباحية والعادة السرية"
              value={
                <Badge color="accent">
                  <span dir="ltr">+8</span>
                  <span>&nbsp;/ يوم</span>
                </Badge>
              }
            />
            <SummaryRow
              label="الغيبة"
              value={
                <Badge color="accent">
                  <span dir="ltr">+4</span>
                  <span>&nbsp;/ يوم</span>
                </Badge>
              }
            />
            <SummaryRow
              label="السب والشتم"
              value={
                <Badge color="accent">
                  <span dir="ltr">+4</span>
                  <span>&nbsp;/ يوم</span>
                </Badge>
              }
            />
            <SummaryRow
              label="الكذب"
              value={
                <Badge color="accent">
                  <span dir="ltr">+5</span>
                  <span>&nbsp;/ يوم</span>
                </Badge>
              }
            />
          </div>
        </GlassCard>
        <div className="mt-2">
          <InfoCard
            className=""
            color="amber"
            icon={shieldIcon}
            title="التثبيت بعد 4 أيام متتالية"
            subtitle="نقاط كل عادة تتراكم يومياً طالما تجنبتها. أول 4 أيام متتالية تبقى مؤقتة، وبإتمام اليوم الرابع تُثبَّت نهائياً. أي انتكاسة قبل التثبيت تصفّر المؤقت، وبعده تُحذف نقاط الأيام غير المثبتة فقط."
          />
        </div>
      </div>

      <div>
        <SectionHeader title="المجموع الكلي" />
        <GlassCard>
          <div className="space-y-2">
            <SummaryRow
              label="مجموع الأيام المعروض"
              value={<Badge color="accent">نقاط الأيام</Badge>}
            />
            <SummaryRow
              label="نقاط الرياضة"
              value={<Badge color="success">تُضاف للمجموع</Badge>}
            />
            <SummaryRow
              label="تعديلات المشرف"
              value={<Badge color="info">زيادة أو نقصان</Badge>}
            />
          </div>
        </GlassCard>
        <div className="mt-2">
          <InfoCard
            className=""
            color="accent"
            icon={sumIcon}
            title="لا يوجد حد أقصى — رقم الـ100 هو أساس اليوم الواحد فقط."
          />
        </div>
      </div>
    </div>
  );
}

export function UsageGuide() {
  return (
    <div className="space-y-4">
      <GlassCard>
        <div className="space-y-2">
          <SummaryRow label="التسجيل اليومي" value="قبل ٣ فجراً" />
          <SummaryRow label="التمرين" value="يوم الجمعة فقط" />
          <SummaryRow label="النوم" value="غير مطلوب أول يوم" />
          <SummaryRow label="العادات السيئة" value="اخترها من صفحة العادات" />
          <SummaryRow label="الترتيب" value="مجموع نقاط الجولة" />
        </div>
      </GlassCard>
      <InfoCard
        className=""
        color="amber"
        icon={calendarIcon}
        title="اليوم الفائت يُحسب صفراً"
        subtitle="بعد الثالثة فجراً بتوقيت القاهرة يُغلق اليوم نهائياً ولا يمكن تعويضه — سجّل أولاً بأول."
      />
    </div>
  );
}
