# تغيير طريقة قياس قيام الليل — من ركعات إلى آيات

هذا المستند يشرح كل ملف يحتاج تعديل لو قررت تغيير وحدة قيام الليل من **عدد الركعات** إلى **عدد الآيات**.

---

## الوضع الحالي

| العنصر | القيمة الحالية |
|---|---|
| عمود قاعدة البيانات | `qiyam_rakat int` (0–20، زوجي فقط) |
| وحدة الحساب | كل 2 ركعة = `qiyam_per_2` نقاط (حالياً 5 نقاط) |
| الحد الأقصى | 20 ركعة → 50 نقطة |
| النوع في الـ UI | Stepper يختار 0، 2، 4، ... 20 |
| مفتاح الـ scoring_config | `qiyam_per_2` |

---

## المعادلة الحالية في engine (داخل `recalculate_scores`)

```sql
v_bq := (coalesce(v_dc.qiyam_rakat, 0) / 2) * c_qiyam2;
-- مثال: 10 ركعات / 2 = 5 × 5 نقطة = 25 نقطة
```

---

## لو غيرت إلى آيات — طريقة الحساب المقترحة

اقتراح: نقاط تتدرج بعدد الآيات:

```
0 آية         = 0 نقطة
1 – 10 آيات  = X نقاط
11 – 20 آية  = Y نقاط
21 – 50 آية  = Z نقاط
51+  آية      = W نقاط  (الحد الأقصى)
```

أو ببساطة: كل 10 آيات = `qiyam_per_10` نقاط (نفس منطق الركعات).

**القرار عليك** — تحديد الشرائح أو النسبة قبل البدء بالكود.

---

## الملفات التي تحتاج تغيير

### 1. قاعدة البيانات — Migration جديد (الأهم)

**ملف جديد:** `supabase/migrations/YYYYMMDDHHMMSS_qiyam_ayat.sql`

#### أ) تغيير عمود الجدول

```sql
-- إزالة الـ constraint القديم (زوجي 0-20)
alter table daily_checkins
  drop constraint daily_checkins_qiyam;

-- إعادة تسمية العمود (اختياري لكن أوضح)
alter table daily_checkins
  rename column qiyam_rakat to qiyam_ayat;

-- constraint جديد للآيات (مثال: 0 إلى 604 — عدد صفحات المصحف × متوسط آيات)
alter table daily_checkins
  add constraint daily_checkins_qiyam
    check (qiyam_ayat is null or qiyam_ayat between 0 and 300);
```

#### ب) تحديث مفتاح الـ scoring_config

```sql
-- تغيير المفتاح من qiyam_per_2 إلى qiyam_per_10 (مثلاً)
update scoring_config set activity_key = 'qiyam_per_10'
  where activity_key = 'qiyam_per_2';

-- أو حذفه وإعادة seed الجولة الحالية لو في جولة نشطة
```

#### ج) تحديث `recalculate_scores` (Engine)

السطر الحالي:
```sql
v_bq := (coalesce(v_dc.qiyam_rakat, 0) / 2) * c_qiyam2;
```

يتحول إلى (مثال: كل 10 آيات = نقطة):
```sql
v_bq := floor(coalesce(v_dc.qiyam_ayat, 0) / 10.0) * c_qiyam10;
```

أو نظام شرائح:
```sql
v_bq :=
  case
    when coalesce(v_dc.qiyam_ayat, 0) = 0  then 0
    when v_dc.qiyam_ayat <= 10             then c_qiyam_s1  -- شريحة 1
    when v_dc.qiyam_ayat <= 20             then c_qiyam_s2  -- شريحة 2
    when v_dc.qiyam_ayat <= 50             then c_qiyam_s3  -- شريحة 3
    else                                        c_qiyam_s4  -- 50+
  end;
```

> **مهم:** بعد تغيير الـ engine، شغّل `recalculate_round` على الجولة الحالية لإعادة حساب كل التواريخ السابقة من الخام.

---

### 2. Server Action (الكتابة) — `app/(app)/challenge/actions.ts`

**الموقع الحالي:**
```ts
// BonusInput interface
qiyamRakat: number | null;

// Validation
!validInt(input.bonus.qiyamRakat, 0, 20) ||
(input.bonus.qiyamRakat !== null && input.bonus.qiyamRakat % 2 !== 0) ||

// الكتابة للـ DB
qiyam_rakat: input.bonus.qiyamRakat,
```

**بعد التغيير:**
```ts
// BonusInput interface
qiyamAyat: number | null;  // غيّر الاسم

// Validation — لا قيد زوجي، والحد الأقصى يتغير
!validInt(input.bonus.qiyamAyat, 0, 300) ||  // 0-300 مثلاً، بدون شرط زوجي

// الكتابة للـ DB
qiyam_ayat: input.bonus.qiyamAyat,  // الاسم الجديد للعمود
```

---

### 3. Admin Action — `app/(app)/admin/checkins/actions.ts`

نفس التغييرات بالضبط:
```ts
// السطر 34
qiyamRakat: number | null;       → qiyamAyat: number | null;

// السطر 159-160
!validInt(b.qiyamRakat, 0, 20) || → !validInt(b.qiyamAyat, 0, 300) ||
(b.qiyamRakat !== null && b.qiyamRakat % 2 !== 0) ||  → حذف شرط الزوجي

// السطر 222
qiyam_rakat: input.bonus?.qiyamRakat  → qiyam_ayat: input.bonus?.qiyamAyat
```

---

### 4. UI Form — `app/(app)/challenge/checkin-form.tsx`

**الحالي:** Stepper يختار 0، 2، 4، ... 20 (ركعات زوجية)

```tsx
// السطر 260
qiyamRakat: null,   → qiyamAyat: null,

// السطر 269
const [qiyam, setQiyam] = useState<number | null>(bonus0.qiyamRakat);
                         → useState<number | null>(bonus0.qiyamAyat);

// السطر 316
qiyamRakat: qiyam,  → qiyamAyat: qiyam,

// السطر 668-676: الـ UI نفسه
```

**بدل الـ Stepper بأرقام زوجية** (0، 2، 4، ...، 20)، ستحتاج إما:
- Input رقمي حر (المستخدم يكتب عدد الآيات)
- أو Stepper بخطوة 1 أو 5

---

### 5. Admin Editor — `app/(app)/admin/checkins/editor.tsx`

```tsx
// السطر 103-104: قراءة القيمة
record.bonus.qiyamRakat  → record.bonus.qiyamAyat

// السطر 153: validation
qy > 20 || qy % 2 !== 0  → qy > 300  (بدون شرط زوجي)

// السطر 184: الإرسال
qiyamRakat: qy  → qiyamAyat: qy
```

---

### 6. Type definitions — `lib/checkin.ts`

```ts
// السطر 25 في CheckinBonus
qiyamRakat: number | null;  → qiyamAyat: number | null;

// السطر 121 في CheckinRow (raw DB row type)
qiyam_rakat: number | string | null;  → qiyam_ayat: number | string | null;

// السطر 139: الـ select query
"qiyam_rakat, ..."  → "qiyam_ayat, ..."

// السطر 143: mapping
qiyamRakat: row.qiyam_rakat  → qiyamAyat: row.qiyam_ayat
```

---

### 7. Admin lib — `lib/admin.ts`

```ts
// السطر 196
qiyamRakat: number | null;  → qiyamAyat: number | null;

// السطر 226: select query string
"qiyam_rakat, ..."  → "qiyam_ayat, ..."

// السطر 246: raw type
qiyam_rakat: number | string | null;  → qiyam_ayat: number | string | null;

// السطر 338: mapping
qiyamRakat: ... qiyam_rakat  → qiyamAyat: ... qiyam_ayat
```

---

### 8. Scoring config — `lib/scoring-config.ts`

```ts
// السطر 29: قائمة المفاتيح
"qiyam_per_2",  → "qiyam_per_10",  // أو اسم المفتاح الجديد

// السطر 64: label في الـ admin UI
{ key: "qiyam_per_2", label: "قيام (لكل ركعتين)", group: "bonus" }
→ { key: "qiyam_per_10", label: "قيام (لكل 10 آيات)", group: "bonus" }
```

---

### 9. Stats badge — `supabase/migrations/` (migration جديد)

في دالة `get_round_stats`، مقياس badge قائم الليل:

```sql
-- الحالي
coalesce(sum(dc.qiyam_rakat), 0)::numeric

-- بعد التغيير
coalesce(sum(dc.qiyam_ayat), 0)::numeric
```

وغيّر الـ unit من `'ركعة قيام'` إلى `'آية قيام'`.

---

### 10. Challenge page (عرض) — `app/(app)/challenge/page.tsx`

```tsx
// السطر 213-216: عرض القيمة في بطاقة الملخص
{b.qiyamRakat === null ? "—" : <span dir="ltr">{b.qiyamRakat} ركعات</span>}
→
{b.qiyamAyat === null ? "—" : <span dir="ltr">{b.qiyamAyat} آية</span>}
```

---

### 11. الوثائق

| الملف | ما يحتاج تحديث |
|---|---|
| `docs/00-overview.md` | السطر 18 — وصف البونص |
| `docs/02-database-schema.md` | السطر 45 — تعريف عمود qiyam |
| `docs/03-scoring-rules.md` | السطر 50 — جدول الحساب |
| `docs/06-open-decisions.md` | السطر 33 — قرار الـ qiyam |

---

## الترتيب الصحيح للتنفيذ

```
1. حدّد معادلة النقاط وحدودها (أرقام فعلية)
2. Migration: غيّر العمود + scoring_config + recalculate_scores
3. npx supabase db push
4. غيّر lib/checkin.ts (types + mapping)
5. غيّر lib/admin.ts (types + mapping)
6. غيّر lib/scoring-config.ts (key name + label)
7. غيّر app/(app)/challenge/actions.ts (validation + write)
8. غيّر app/(app)/admin/checkins/actions.ts (validation + write)
9. غيّر app/(app)/challenge/checkin-form.tsx (UI widget)
10. غيّر app/(app)/admin/checkins/editor.tsx (admin UI)
11. غيّر app/(app)/challenge/page.tsx (display)
12. Migration جديد لـ get_round_stats (stats badge unit)
13. حدّث الوثائق (docs/)
14. شغّل recalculate_round على الجولة الحالية
15. git commit + push
```

---

## ملاحظات مهمة

- **لا تغيّر ملفات migrations القديمة** — فقط اكتب migration جديد بـ `create or replace`.
- **شغّل `recalculate_round` بعد التغيير** لإعادة حساب النقاط التاريخية من البيانات الخام.
- **اسم العمود في DB يمكن إبقاؤه `qiyam_rakat`** لو أردت تجنب rename migration — فقط غيّر الـ validation والـ labels، لكن هذا مربك للقارئ المستقبلي.
- **البيانات الحالية (`qiyam_rakat`) ستصبح غير ذات معنى** بعد التحويل — يُنصح بعمل `update daily_checkins set qiyam_rakat = null` على الجولة الحالية قبل البدء، أو حسب ما يتفق عليه المشرف.
