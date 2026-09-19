// Shareable help content (server components, no data). ScoringGuide is the
// full points reference also shown on /help; UsageGuide is the short
// how-to shown in the settings sheet. All copy follows docs/03-scoring-rules.md
// (scoring v2) and docs/05-timezone-and-deadlines.md.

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
              value={<span dir="ltr">10</span>}
            />
            <SummaryRow label="النوم" value={<span dir="ltr">10</span>} />
            <SummaryRow
              label="القرآن (صفحات)"
              value={<span dir="ltr">10</span>}
            />
            <SummaryRow
              label="الدراسة / عمل مفيد (بالمدة)"
              value={<span dir="ltr">12</span>}
            />
            <SummaryRow
              label="تجنّب الريلز (بالدقائق)"
              value={<span dir="ltr">8</span>}
            />
          </div>
        </GlassCard>
      </div>

      <div>
        <SectionHeader title="نقاط كل صلاة" />
        <GlassCard>
          <div className="space-y-2">
            <SummaryRow
              label="الثلث الأول + جماعة"
              value={<span dir="ltr">8</span>}
              valueClass="text-banhafade-accent"
            />
            <SummaryRow
              label="الثلث الأول + في البيت عشان انا محجبة"
              value={<span dir="ltr">6</span>}
            />
            <SummaryRow
              label="الثلث الأوسط + جماعة"
              value={<span dir="ltr">7</span>}
            />
            <SummaryRow
              label="الثلث الأوسط + في البيت عشان انا محجبة"
              value={<span dir="ltr">5</span>}
            />
            <SummaryRow
              label="الثلث الأخير + جماعة"
              value={<span dir="ltr">6</span>}
            />
            <SummaryRow
              label="الثلث الأخير + في البيت عشان انا محجبة"
              value={<span dir="ltr">4</span>}
            />
            <SummaryRow
              label="بعد انتهاء الوقت + جماعة"
              value={<span dir="ltr">4</span>}
            />
            <SummaryRow
              label="بعد انتهاء الوقت + في البيت عشان انا محجبة"
              value={<span dir="ltr">2</span>}
            />
            <SummaryRow label="لم تُصلَّ" value={<span dir="ltr">0</span>} />
          </div>
        </GlassCard>
        <div className="mt-2">
          <InfoCard
            className=""
            color="accent"
            icon={calendarIcon}
            title="سجّل وقت الصلاة الفعلي"
            subtitle="تُحسب الأثلاث من بداية الوقت الرسمي ونهايته لذلك اليوم — الفجر ينتهي بالشروق، والعشاء تنتهي 12 منتصف الليل بتوقيت القاهرة."
          />
        </div>
      </div>

      <div>
        <SectionHeader title="صلاة الجمعة" />
        <GlassCard>
          <div className="space-y-2">
            <SummaryRow
              label="مسجد + حضرت الخطبة"
              value={<span dir="ltr">8</span>}
              valueClass="text-banhafade-accent"
            />
            <SummaryRow
              label="مسجد + صليت فقط"
              value={<span dir="ltr">6</span>}
            />
            <SummaryRow
              label="البيت (بالوقت: أول / أوسط / أخير)"
              value={<span dir="ltr">6 / 5 / 4</span>}
            />
          </div>
        </GlassCard>
      </div>

      <div>
        <SectionHeader title="القرآن والدراسة والريلز" />
        <GlassCard>
          <div className="space-y-2">
            <SummaryRow
              label="القرآن: صفحة–صفحتان"
              value={<span dir="ltr">4</span>}
            />
            <SummaryRow
              label="القرآن: 3–4 صفحات"
              value={<span dir="ltr">7</span>}
            />
            <SummaryRow
              label="القرآن: 5+ صفحات"
              value={
                <Badge color="accent">
                  <span dir="ltr">10</span>
                </Badge>
              }
            />
            <SummaryRow
              label="الدراسة: 1–14 دقيقة"
              value={<span dir="ltr">2</span>}
            />
            <SummaryRow
              label="الدراسة: 15–39 دقيقة"
              value={<span dir="ltr">5</span>}
            />
            <SummaryRow
              label="الدراسة: 40–89 دقيقة"
              value={<span dir="ltr">8</span>}
            />
            <SummaryRow
              label="الدراسة: 90+ دقيقة"
              value={
                <Badge color="accent">
                  <span dir="ltr">12</span>
                </Badge>
              }
            />
            <SummaryRow
              label="الريلز: بدون مشاهدة"
              value={
                <Badge color="accent">
                  <span dir="ltr">8</span>
                </Badge>
              }
            />
            <SummaryRow
              label="الريلز: 1–14 دقيقة"
              value={<span dir="ltr">6</span>}
            />
            <SummaryRow
              label="الريلز: 15–44 دقيقة"
              value={<span dir="ltr">3</span>}
            />
            <SummaryRow
              label="الريلز: 45+ دقيقة"
              value={<span dir="ltr">0</span>}
            />
          </div>
        </GlassCard>
        <div className="mt-2">
          <InfoCard
            className=""
            color="accent"
            icon={calendarIcon}
            title="الدراسة بخطوتين"
            subtitle="اختر «التزمت» أولاً ثم حدد المدة — «كسكست» تعني صفراً مباشرة."
          />
        </div>
      </div>

      <div>
        <SectionHeader title="النوافل (خارج الـ100، بدون سقف)" />
        <GlassCard>
          <div className="space-y-2">
            <SummaryRow
              label="قيام الليل (لكل ركعتين، حتى 20)"
              value={
                <Badge color="accent">
                  <span dir="ltr">+5</span>
                </Badge>
              }
            />
            <SummaryRow
              label="أذكار الصباح"
              value={
                <Badge color="accent">
                  <span dir="ltr">+4</span>
                </Badge>
              }
            />
            <SummaryRow
              label="أذكار المساء"
              value={
                <Badge color="accent">
                  <span dir="ltr">+4</span>
                </Badge>
              }
            />
            <SummaryRow
              label="كل ركعة سنّة راتبة (12)"
              value={
                <Badge color="accent">
                  <span dir="ltr">+2</span>
                </Badge>
              }
            />
            <SummaryRow
              label="صلاة الضحى"
              value={
                <Badge color="accent">
                  <span dir="ltr">+4</span>
                </Badge>
              }
            />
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
              label="التدخين أو الشيشة"
              value={
                <Badge color="accent">
                  <span dir="ltr">+5</span>
                  <span>&nbsp;/ يوم</span>
                </Badge>
              }
            />
            <SummaryRow
              label="الفيب"
              value={
                <Badge color="accent">
                  <span dir="ltr">+5</span>
                  <span>&nbsp;/ يوم</span>
                </Badge>
              }
            />
            <SummaryRow
              label="الإباحية / ضرب العشرة"
              value={
                <Badge color="accent">
                  <span dir="ltr">+5</span>
                  <span>&nbsp;/ يوم</span>
                </Badge>
              }
            />
            <SummaryRow
              label="غض البصر"
              value={
                <Badge color="accent">
                  <span dir="ltr">+5</span>
                  <span>&nbsp;/ يوم</span>
                </Badge>
              }
            />
            <SummaryRow
              label="الأغاني"
              value={
                <Badge color="accent">
                  <span dir="ltr">+4</span>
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
              label="الشتايم"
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
                  <span dir="ltr">+4</span>
                  <span>&nbsp;/ يوم</span>
                </Badge>
              }
            />
            <SummaryRow
              label="الأفلام أو المسلسلات"
              value={
                <Badge color="accent">
                  <span dir="ltr">+3</span>
                  <span>&nbsp;/ يوم</span>
                </Badge>
              }
            />
          </div>
        </GlassCard>
        <div className="mt-2 space-y-2">
          <InfoCard
            className=""
            color="accent"
            icon={shieldIcon}
            title="نصف النقاط للمخالفات الخفيفة"
            subtitle="إذا اخترت مخالفة «خفيفة» فقط (مثل الألفاظ الخفيفة): تمنحك نصف نقاط العادة اليومية مقربة للأعلى (5→3، 4→2، 3→2)، وتُحسب كاليوم المعتاد في تقدم سلسلة الـ4 أيام."
          />
          <InfoCard
            className=""
            color="amber"
            icon={shieldIcon}
            title="التثبيت بعد 4 أيام متتالية"
            subtitle="النقاط تبدأ مؤقتة وتُثبَّت نهائياً كل 4 أيام متتالية (سواء بالتجنب التام أو المخالفات الخفيفة). أما المخالفة التي «تكسكس» فتصفّر السلسلة المفتوحة غير المثبتة فقط. النقاط المثبتة سابقاً محمية تماماً، ولا توجد نقاط سالبة أبداً."
          />
        </div>
      </div>

      <div>
        <SectionHeader title="المجموع الكلي" />
        <GlassCard>
          <div className="space-y-2">
            <SummaryRow
              label="مجموع الأيام المعروض"
              value={<Badge color="accent">نقاط الأيام + النوافل</Badge>}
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
          <SummaryRow
            label="التسجيل اليومي"
            value="قبل منتصف الليل (12:00 ص)"
          />
          <SummaryRow label="الصلوات" value="سجّل وقت كل صلاة" />
          <SummaryRow label="التمرين" value="يوم الجمعة فقط" />
          <SummaryRow label="النوم" value="غير مطلوب أول يوم" />
          <SummaryRow
            label="العادات السيئة"
            value="نصف نقاط للخفيفة + تثبيت كل 4 أيام"
          />
          <SummaryRow label="النوافل" value="اختيارية خارج الـ100" />
          <SummaryRow label="الترتيب" value="مجموع نقاط الجولة" />
        </div>
      </GlassCard>
      <InfoCard
        className=""
        color="accent"
        icon={shieldIcon}
        title="العادات والمخالفات الخفيفة"
        subtitle="في صفحة العادات: الالتزام يعطيك النقاط كاملة، والمخالفة الخفيفة تمنحك نصف النقاط وتحافظ على تقدم السلسلة نحو تثبيت الـ4 أيام."
      />
      <InfoCard
        className=""
        color="amber"
        icon={calendarIcon}
        title="اليوم الفائت يُحسب صفراً"
        subtitle="بعد منتصف الليل بتوقيت القاهرة يُغلق اليوم نهائياً ولا يمكن تعويضه — سجّل أولاً بأول."
      />
    </div>
  );
}
