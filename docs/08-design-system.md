# Fadebook UI — Component Catalog (UI-only, portable)
> Purpose: drop this file into ANY project (e.g. Next.js + Tailwind + React) and
> reproduce the Fadebook look without the Laravel backend. This is a **reference
> index, not a code dump**: each entry tells you *what it is, when to use it, and
> exactly which Fadebook file to copy from*.
>
> Convention in this file: `src →` = the Fadebook source file that owns the design.
> Port that file's **Tailwind classes + interaction behavior**; throw away the PHP/Livewire.
> Interactivity rule: **non-React targets** (plain HTML, Laravel Blade) → re-implement
> behavior in Alpine.js. **React/Next.js targets → re-implement the same behavior in
> React state (`useState`/context); do NOT install Alpine alongside React** (double DOM
> ownership causes hydration/state conflicts).

---

## 0. How to use this file (read first)

1. **You only need 3 runtime pieces:** Tailwind CSS v4 (CSS-first config), Tajawal font
   files, and **one** interactivity layer — Alpine.js for plain-HTML/Blade targets,
   **React state for React/Next.js targets (no Alpine there)**. No Laravel, no Livewire.
2. **Porting rule per component:** copy the *class strings* and re-implement the *behavior*
   described for the `src` file. Replace every `wire:model` / `@entangle` with local state
   (`Alpine.data` on non-React targets, `useState`/props on React), every `wire:click`
   with a callback prop, every `route()` / `__()` with your own router / i18n.
   Alpine `x-*` directives in a `src` file are a **behavior spec** — on React, implement
   the equivalent with state + conditional render + CSS transitions (mapping table in
   Section 9), don't ship the directives themselves.
3. **Ask the index first:** Section 1 maps tasks ("login with username + PIN") to
   components. Then jump to that component's section for its `src` path and port notes.
4. **Never invent new visuals:** radius, blur, motion and dark-mode values live in
   Section 2. If a value isn't there, copy it from the referenced `src` file.

---

## 1. Finder index — "I need X, where is it?"

| You need… | Use… | Fadebook `src` |
|---|---|---|
| App page frame, centered mobile column, safe areas | App shell layout | `resources/views/layouts/app.blade.php` + `resources/css/app.css` |
| Theme tokens (colors, fonts, blur, radii, utilities) | CSS theme | `resources/css/app.css` (`@theme` + `@utility liquid-*`) |
| Dark mode + accent color bootstrap | Head scripts | `<script>` blocks in `resources/views/layouts/app.blade.php` |
| PWA manifest (icons, rtl, theme_color) | Manifest | `public/manifest.json` (+ offline page `resources/views/offline.blade.php`) |
| Bottom tab navigation, floating pills, swipe | Bottom nav | `resources/views/components/bottom-nav.blade.php` |
| Sticky page header w/ back + actions | Page header | `resources/views/components/page-header.blade.php` |
| Small section divider w/ accent label | Section header | `resources/views/components/section-header.blade.php` |
| Floating back button over banners | Sticky back button | `resources/views/components/sticky-back-button.blade.php` |
| **Login: username field** | iOS input | `resources/views/components/ios-input.blade.php` (usage: `resources/views/livewire/auth/login.blade.php`) |
| **Login: PIN / password field** | iOS input (`type=password`, `dir=ltr`) | same as above |
| **Login: OTP / numeric PIN boxes** | OTP digits input | `resources/views/components/otp-input.blade.php` |
| Form submit / CTA button + spinner | iOS button | `resources/views/components/ios-button.blade.php` |
| Grouped form rows in one glass panel | Input group | `resources/views/components/ios-input-group.blade.php` |
| Multiline text | iOS textarea | `resources/views/components/ios-textarea.blade.php` |
| Dropdown / single- or multi-select | iOS select | `resources/views/components/ios-select.blade.php` |
| On/off switch | iOS toggle | `resources/views/components/ios-toggle.blade.php` |
| Avatar photo upload w/ preview | Photo upload | `resources/views/components/photo-upload.blade.php` |
| Copy-to-clipboard (code, phone, link) | Copy button | `resources/views/components/copy-button.blade.php` |
| Theme color dots | Accent picker | `resources/views/components/accent-picker.blade.php` |
| Filter pills / category chips | Chip + chip group | `resources/views/components/chip.blade.php` + `chip-group.blade.php` |
| Horizontal snap carousel | Carousel | `resources/views/components/shop/carousel.blade.php` |
| Success / error popup | Toast | `resources/views/components/toast.blade.php` |
| Confirm dialog ("are you sure?") | iOS alert | `resources/views/components/ios-alert.blade.php` |
| Small status pill | Badge | `resources/views/components/badge.blade.php` |
| Booking-state pill (pending/confirmed/…) | Status badge | `resources/views/components/booking/status-badge.blade.php` |
| Empty list placeholder | Empty state | `resources/views/components/empty-state.blade.php` |
| Loading shimmer | Skeleton | `resources/views/components/skeleton.blade.php` |
| Bottom slide-up panel | Bottom sheet | `resources/views/components/bottom-sheet.blade.php` |
| Centered dialog | Modal | `resources/views/components/modal.blade.php` |
| Search overlay (input + results + skeletons) | Global search sheet | `resources/views/livewire/global-search.blade.php` (uses `bottom-sheet` + `empty-state`) |
| Generic frosted card | Glass card | `resources/views/components/glass-card.blade.php` |
| Avatar w/ initials fallback | Avatar | `resources/views/components/avatar.blade.php` |
| Static star rating | Star rating | `resources/views/components/star-rating.blade.php` |
| Info banner row (icon + title + arrow) | Info card | `resources/views/components/home/info-card.blade.php` |
| Tiny glass stat pill | Stat bubble | `resources/views/components/shop/stat-bubble.blade.php` |
| Service row (name + duration + price) | Service card | `resources/views/components/shop/service-card.blade.php` |
| Person card (photo + rating) | Barber card (shop) | `resources/views/components/shop/barber-card.blade.php` |
| Selectable person row w/ check | Barber card (booking) | `resources/views/components/booking/barber-card.blade.php` |
| Review card | Review card | `resources/views/components/shop/review-card.blade.php` |
| Reservation card w/ code + actions | Booking card | `resources/views/components/booking/booking-card.blade.php` |
| Date picker cell | Date card | `resources/views/components/booking/date-card.blade.php` |
| Time slot cell | Slot card | `resources/views/components/booking/slot-card.blade.php` |
| Label/value summary line | Summary row | `resources/views/components/booking/summary-row.blade.php` |
| Multi-step progress dots/line | Step indicator | `resources/views/components/booking/step-indicator.blade.php` |
| Top warning pill (e.g. verify phone) | Verification reminder | `resources/views/components/verification-reminder.blade.php` |
| Offline fallback screen | Offline page | `resources/views/offline.blade.php` |
| Real assembled login form | Login usage example | `resources/views/livewire/auth/login.blade.php` |
| Real feed composition | Home usage example | `resources/views/livewire/home.blade.php` |

> Worked example — "login with username + PIN": username field → `ios-input`
> (`src` above, `type=text`); PIN field → second `ios-input` with `type=password`
> `dir=ltr`; 6-digit code step → `otp-input` with `digits=6`; submit → `ios-button`
> with spinner; errors → `toast` (`type=error`); confirm logout → `ios-alert`.
> Assemble inside the App shell layout, no bottom nav on auth screens.

---

## 2. Foundation (copy once per project)

### 2.1 Theme CSS — `src: resources/css/app.css`
Owns: Tajawal `@font-face` (400/500/700/800/900), `@theme` (`--font-sans`,
`--color-banhafade-accent` default `#ff9f0a`, `--color-banhafade-dark #0f172a`,
`--radius-card 2rem`, `--radius-button 1rem`), `@custom-variant dark` (class-based),
`[x-cloak]` guard, utilities below. Port the whole file; in Next.js put it in your
global CSS (Tailwind v4 CSS-first — no `tailwind.config.js` needed).

Utilities and their meaning:
- `liquid-glass` — default surface (translucent white/40, blur-2xl, saturate-150,
  hairline border, soft shadow + inner top highlight). Nav pills, list cards, pickers.
- `liquid-panel` — heavier surface (white/70, blur-3xl). Modals, toasts, dropdowns.
- `liquid-button` — press physics (`active:scale-95`, 300ms spring). On everything tappable.
- `liquid-transition` — standard 300ms spring easing `cubic-bezier(0.2,0.8,0.2,1)`.
- `glass` — legacy lighter card. `no-scrollbar` — hide scrollbars on horizontal rails.
- `liquid-prose` — rich-text styling. `.bottom-nav` legacy class, `.ios-transition`,
  `.animate-slide-in-bottom`, `.animation-delay-2000/4000`.

### 2.2 App shell — `src: resources/views/layouts/app.blade.php`
Owns: `<html lang="ar" dir="rtl">`, `viewport-fit=cover`, dual `theme-color` metas,
manifest link, Vite/Livewire slots (replace with Next.js `<head>`), dark-mode + accent
`<script>` (copy logic, Section 6), `body` classes
(`bg-[#f2f2f7] dark:bg-[#000000] … selection:bg-banhafade-accent/30`), centered column
(`main: w-full max-w-md mx-auto min-h-screen pb-32 pt-6 px-4 shadow-2xl
bg-white/30 dark:bg-white/5`), bottom-nav hide-list for auth routes, global
`<toast>` + `<ios-alert>` mounts, `window.BanhaFade` state, `Alpine.store('nav')`,
request-error → toast mapping. In Next.js: replicate as root layout + providers.

### 2.3 Fonts, PWA, offline
- Fonts: `resources/fonts/tajawal/*.ttf` (self-hosted; weights above).
- Manifest: `src: public/manifest.json` — `display:standalone`, `dir:rtl`, `lang:ar`,
  192 + 512 icons, light `theme_color #f2f2f7`, black background.
- Offline: `src: resources/views/offline.blade.php` — centered `glass-card` (icon disc
  `w-20 h-20 rounded-full`, title `text-xl font-black`, retry `ios-button`).

---

## 3. Layout & navigation

### 3.1 Bottom nav — `src: resources/views/components/bottom-nav.blade.php`
Floating dual-pill nav: left pill = tabs w/ sliding active pill + swipe-to-switch;
right pill = notification bell + divider + search button; badges capped at `9+`.
Position: `fixed bottom-[calc(2rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2`,
outer `dir=ltr`, inner nav `dir=rtl`. Active tab = accent text + glow
(`drop-shadow-[0_0_8px…]`) + icon `scale-110`. Hide via `Alpine.store('nav').hidden`
(events `hide-bottom-nav` / `show-bottom-nav`, driven by sheets). Port: `navItems[]`
= `{label, href, iconPath, badge?}`; active matching per your router (source has a
route-map function to imitate); swipe handlers optional on desktop.

### 3.2 Page header — `src: resources/views/components/page-header.blade.php`
Sticky glass bar (`sticky top-0 z-40 -mx-4 px-5 py-3 bg-white/80 backdrop-blur-2xl
border-b`): optional back chevron (RTL-correct path), title `text-lg font-bold truncate`,
`actions` slot. Props: `title`, `backHref?`.

### 3.3 Section header — `src: resources/views/components/section-header.blade.php`
Tiny accent kicker (`text-[11px] font-black uppercase tracking-[0.2em]`) + hairline rule
in the same color at 10% opacity. Props: `title`, `color?`.

### 3.4 Sticky back button — `src: resources/views/components/sticky-back-button.blade.php`
Floating circle over banners (`sticky top-0 z-50 h-0`, button `w-11 h-11 rounded-full
liquid-glass !bg-black/20 !border-white/20 text-white`), padding tightens after 50px
scroll. Props: `href?` or `onClick`.

### 3.5 Verification reminder — `src: resources/views/components/verification-reminder.blade.php`
Fixed top pill under the safe area (`fixed z-[60] px-4`, `top: env(safe-area-inset-top)`,
inner `max-w-sm mx-auto`): `liquid-glass rounded-full p-2.5` row, icon disc
(`w-10 h-10 rounded-full accent/10`), two-line text, accent CTA (`rounded-[1rem]`).
Show conditionally; port as a generic "action required" banner.

### 3.6 Global search sheet — `src: resources/views/livewire/global-search.blade.php`
Reference composition built from `bottom-sheet` + search input (icon inset right,
`rounded-2xl py-4 pr-12`, 300ms debounce) + 3 states: spinner overlay
(`border-4 border-t-accent animate-spin`), suggestion rows
(`rounded-2xl bg-black/5`, icon tile `w-10 h-10 rounded-xl accent/10`), result rows
(avatar `w-12 h-12 rounded-full` + chevron `rtl:rotate-180`), `empty-state` for blank
and no-result. Opened by window event `open-global-search`.

---

## 4. Forms

### 4.1 iOS input — `src: resources/views/components/ios-input.blade.php`
Borderless filled field. Label `text-xs text-gray-600/60 mb-1.5`; field `w-full
rounded-2xl bg-black/5 dark:bg-white/10 border-0 text-sm px-4 py-3.5`, focus
`bg-white + ring-2 ring-accent/50`. Props: `label?`, `type?` (text/tel/password),
`dir?` (`ltr` for phone/password/PIN/code), `placeholder?`, `value/onChange`.
Autofill-safe in source — keep the autofill overrides when porting.

### 4.2 Input group — `src: resources/views/components/ios-input-group.blade.php`
Wraps 2+ inputs into one glass panel (`rounded-3xl`, shared border). No props.

### 4.3 iOS textarea — `src: resources/views/components/ios-textarea.blade.php`
Same skin as input + `resize-none`, muted placeholder. Props: `label?`, `rows?`.

### 4.4 iOS select — `src: resources/views/components/ios-select.blade.php`
Custom Alpine dropdown (not native `<select>`). Trigger mirrors the input skin;
panel is `liquid-panel rounded-3xl z-[100]`; rows `px-4 py-4 text-xs` with active row
in accent + check; multi mode adds count pill + checkbox squares; opens upward when
<300px of space below; single open instance at a time. Props: `options {value:label}`,
`value/onChange`, `placeholder?`, `label?`, `multiple?`, `disabled?`. Port the Alpine
open/up/multi logic; bind to your own state.

### 4.5 iOS toggle — `src: resources/views/components/ios-toggle.blade.php`
`w-11 h-6` switch, knob grows on press (`active:after:w-6`), RTL-aware slide,
`peer-checked:bg-accent`. With label: title `text-sm font-black` + description
`text-[10px] uppercase tracking-widest`. Props: `checked/onChange`, `label?`, `description?`.

### 4.6 OTP / PIN digits — `src: resources/views/components/otp-input.blade.php`
`N` boxes (`w-11 h-14 text-xl font-black rounded-2xl`, `dir=ltr` row): auto-advance,
backspace goes back, full-code paste splits across boxes, auto-submits when complete.
Props: `digits?` (6 default), `value/onChange`, `onComplete?`. This is the PIN-code answer.

### 4.7 Photo upload — `src: resources/views/components/photo-upload.blade.php`
Circular picker (`w-20 h-20 rounded-full` default): preview image, camera placeholder,
hover scrim, spinner state, hidden file input (`accept jpeg/png/webp`). Props:
`currentUrl?`, `file/onChange`, `uploading?`, `label?`, `sizeClass?`.

### 4.8 Copy button — `src: resources/views/components/copy-button.blade.php`
`w-8 h-8 rounded-lg` icon button: copy icon morphs to green check for 2s (clipboard API).
Props: `value` (text to copy). Used for codes, phones, invite links.

### 4.9 Accent picker — `src: resources/views/components/accent-picker.blade.php`
5 dots (`w-9 h-9 rounded-full`): classic `#ff2d55`, ocean `#007aff`, mint `#34c759`,
sunset `#ff9f0a` (default), lavender `#bf5af2`. Selected = outer ring + white check;
writes `--color-banhafade-accent` + `localStorage.banhafade_accent`. No props.

---

## 5. Actions

### 5.1 iOS button — `src: resources/views/components/ios-button.blade.php`
Full-width CTA (`w-full py-4 rounded-2xl font-bold text-sm liquid-button`).
Variants: `primary` (accent/white), `secondary` (black-5/white-10), `ghost` (accent
outline), `danger` (red-500). Loading: spinner replaces label while `loading=true`.
Props: `variant?`, `loading?`, `disabled?`, `onClick` / `href?`. Compact overrides in
source use `!py-2.5 !text-[11px] uppercase`.

### 5.2 Chip + chip group — `src: resources/views/components/chip.blade.php`, `chip-group.blade.php`
Filter pills: group is an edge-bleed horizontal rail (`-mx-4 px-4`, hidden scrollbar);
chip `px-3.5 py-1.5 rounded-xl text-xs font-black whitespace-nowrap`; active = accent
fill + `scale-105`, idle = glass. Props: `active`, `onClick`.

### 5.3 Carousel — `src: resources/views/components/shop/carousel.blade.php`
Generic snap rail (`flex overflow-x-auto snap-x -mx-4 px-4 scroll-px-4`, hidden
scrollbar). Props: `gap?`, `pb?`. Children are fixed-width snap cards (barber/review).

---

## 6. Feedback & overlays

### 6.1 Toast — `src: resources/views/components/toast.blade.php`
Top-center global popup (`fixed top-[calc(1rem+env(safe-area-inset-top))] z-[100]`,
`liquid-panel rounded-[1.8rem] px-5 py-3`): green check vs red X icon, 3s auto-dismiss
with conic progress ring, triggered by `window` event `{type: success|error, message}`.
Port as an event/store-driven toaster; keep position, shape, and ring.

### 6.2 iOS alert — `src: resources/views/components/ios-alert.blade.php`
Native-style confirm (`z-[110] bg-black/40 backdrop-blur-sm`, card `w-[270px]
rounded-[1.25rem]`, title 17px black / message 13px gray, split Back/Confirm buttons).
Opened by `open-ios-alert` event `{title, message, onConfirm}` — in source it calls back
into Livewire; in Next.js call your own callback. Always use for destructive actions
(source pairs it with booking-card owner buttons).

### 6.3 Badge — `src: resources/views/components/badge.blade.php`
`inline-flex px-2.5 py-1 rounded-xl text-xs font-semibold`, color = `bg-*/15` +
matching text: green (available/success), gray, yellow (pending), blue (info),
indigo (in-progress), red (danger), orange (no-show). Custom `bg-` class overrides fill.

### 6.4 Status badge — `src: resources/views/components/booking/status-badge.blade.php`
Bordered state pill (`px-2 py-1 rounded-lg text-[9px] font-black uppercase border`):
pending yellow / confirmed blue / in-progress purple / completed green /
cancelled red / no-show gray (each with dark variant). Props: `status`.

### 6.5 Empty state — `src: resources/views/components/empty-state.blade.php`
Centered placeholder (`py-16 px-6`): icon tile `w-16 h-16 rounded-3xl bg-black/5`,
title `text-base font-bold`, desc `text-sm text-gray-500`, optional action slot.

### 6.6 Skeleton — `src: resources/views/components/skeleton.blade.php`
Shimmer placeholders (`animate-pulse bg-gray-200/dark-white-10 rounded-full`):
line list, circle, or card (`rounded-[2rem] p-5`). Props: `lines?`, `circle?`, `card?`.

### 6.7 Bottom sheet — `src: resources/views/components/bottom-sheet.blade.php`
Slide-up panel (`z-[60] bg-black/40 backdrop-blur-md`, panel `bg-white/80 backdrop-blur-3xl
rounded-t-[2rem] max-w-md max-h-[85vh]`, drag handle `w-10 h-1.5`, body
`p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] no-scrollbar`): centered header with
optional icon tile (`w-16 h-16 rounded-2xl accent/10`) + `text-xl font-black uppercase`
title. Props: `open/onClose`, `title?`, `icon?`. Emits nav hide/show while open.

### 6.8 Modal — `src: resources/views/components/modal.blade.php`
Centered dialog (focus trap, ESC/backdrop close, body scroll-lock): card
`bg-white/70 backdrop-blur-3xl rounded-[2rem] max-w-md p-10`. Props: `open/onClose`,
`name?` (event targeting), `maxWidth?`. Prefer sheet on mobile, modal on desktop.

---

## 7. Data display

### 7.1 Glass card — `src: resources/views/components/glass-card.blade.php`
Default container (`relative overflow-hidden bg-white/70 backdrop-blur-2xl
rounded-[2rem] p-5 shadow-sm`). No props — compose freely.

### 7.2 Avatar — `src: resources/views/components/avatar.blade.php`
Circle (`rounded-full overflow-hidden`) in xs `w-8` → xl `w-20`; fallback = initials on
accent/10. Props: `src?`, `name?`, `size?`.

### 7.3 Star rating — `src: resources/views/components/star-rating.blade.php`
5 stars, filled `text-yellow-400` to `round(rating)`, optional `(count)`. Props:
`rating`, `count?`, `size?` (sm/lg).

### 7.4 Info card — `src: resources/views/components/home/info-card.blade.php`
Banner row: `liquid-glass rounded-2xl p-3`, icon disc `w-8 h-8 rounded-full`, title
`text-sm font-black` + subtitle `text-[11px]`, chevron (or dismiss X). Colorways:
accent / amber / red. Props: `title`, `subtitle?`, `color?`, `href?` / `dismissible?`.

### 7.5 Stat bubble — `src: resources/views/components/shop/stat-bubble.blade.php`
Tiny glass stat (`liquid-glass px-3.5 py-2.5 rounded-xl`, snap-safe). No props.

### 7.6 Service card — `src: resources/views/components/shop/service-card.blade.php`
Selectable service row (`liquid-glass rounded-[1.5rem] p-5 border-2`): name
`text-sm font-black uppercase`, description clamp, duration pill (`text-[9px] bg-black/5
rounded-lg`), price `text-xl font-black text-accent`. States: `selected` (accent border),
unavailable (`opacity-50 grayscale`). Props: `selected?`, `unavailable?`, `showPrices?`.

### 7.7 Barber cards (2 variants)
- Shop display: `src: resources/views/components/shop/barber-card.blade.php` —
  `w-48 snap-start rounded-[2rem] p-6 text-center`, photo `w-24 h-24 rounded-full
  border-2 border-accent p-1`, floating rating/verified badge, specialty in accent caps.
- Booking select row: `src: resources/views/components/booking/barber-card.blade.php` —
  full-width `rounded-[1.5rem] p-4` row, avatar `w-14 h-14 rounded-full`, check bubble
  (`w-6 h-6 bg-accent` + glow) when `selected`.

### 7.8 Review card — `src: resources/views/components/shop/review-card.blade.php`
`w-80 liquid-glass rounded-[1.2rem] p-5`: avatar + name + relative date, rating pill
(`bg-yellow-400/10 border`), comment `text-sm font-bold`.

### 7.9 Booking card — `src: resources/views/components/booking/booking-card.blade.php`
Reservation row (`liquid-glass rounded-[1.5rem] p-4`): avatar `w-10 h-10 rounded-full` +
`text-sm font-black uppercase` title + `status-badge`; footer date + code
(`#CODE`, accent, `tracking-widest`, `dir=ltr`); owner variant adds payment box
(`accent/5 rounded-2xl`) + paired confirm/danger `ios-button`s gated by `ios-alert`.
Props: `type: user|owner`.

### 7.10 Date / slot pickers
- Date cell — `src: resources/views/components/booking/date-card.blade.php`:
  `min-w-[6.5rem] rounded-xl border snap-center`; active = accent fill + shadow, idle =
  glass; weekday `text-[8px]`, day `text-lg font-black`; today dot + pulse wash.
- Slot cell — `src: resources/views/components/booking/slot-card.blade.php`:
  `rounded-xl border text-xs font-black`; active = accent border + `accent/10` fill.
  Props for both: `active`, `onSelect`.

### 7.11 Summary row — `src: resources/views/components/booking/summary-row.blade.php`
Label/value line (label gray bold, value black, optional divider). Props: `label`,
`value`, `border?`.

### 7.12 Step indicator — `src: resources/views/components/booking/step-indicator.blade.php`
Progress rail + numbered circles (`w-8 h-8 rounded-full border-2`); done = accent + glow.
Props: `step`, `total`.

---

## 8. Behavior, motion, RTL, dark (port as rules, not files)

- **Motion:** everything `transition-all duration-300 cubic-bezier(0.2,0.8,0.2,1)`;
  press `active:scale-95` (cards `0.98–0.99`); step panels slide `opacity-0 translate-x-4`;
  sheets `translate-y-full→0` (400 out / 300 in); toast `opacity + -translate-y-4 + scale-95`.
  Non-React targets hide `x-show` roots with `x-cloak` / `display:none` until Alpine boots;
  on React use conditional render instead (no `x-cloak` needed).
- **Event bus (window CustomEvents in source):** `toast`, `open-ios-alert`, `open-global-search`,
  `hide-bottom-nav` / `show-bottom-nav`, modal open/close, single-open select. Non-React
  targets keep the same event names; on React replace with a small store/context
  (e.g. toaster context, dialog state, nav-visibility context) using the same names.
- **Dark mode:** class strategy; OS default, `localStorage.darkMode` override; bootstrap
  script must run before paint and re-run on route change (see layout `src`).
- **Accent:** single CSS var `--color-banhafade-accent` + `localStorage.banhafade_accent`
  (see accent-picker `src`); all accent usages are `bg-/text-/border-/ring-accent`.
- **RTL:** `dir=rtl`; logical utilities only (`ms/me/ps/pe`, `start/end`); edge-bleed
  rails `-mx-4 px-4`; arrows/chevrons `rtl:rotate-180`; toggle knob
  `rtl:peer-checked:after:-translate-x-full`; codes/phones/OTP stay `dir=ltr`.
- **Type:** Tajawal everywhere; headings `font-black tracking-tighter`; section kickers
  `text-[11px] uppercase tracking-[0.2em]`; meta `text-[10px] uppercase tracking-widest`.

### 4.10 Prayer time input (scoring v2)
Native time input (`type=time`, `dir=ltr`) inside the input skin (Section 4.1);
Friday Jumuah branch swaps it for the khutbah toggle when location = mosque.

### 4.11 Sunnah grid (scoring v2)
Selectable unit grid (5 natural groups, weighted ×[2,4,2,2,2] rakats):
same selected/unavailable states as Service card (Section 7.6), compact density.

---

## 9. React / Next.js port notes (what to change, what to drop)

- **Keep:** `app.css` theme + utilities, fonts, all class strings, the *behavior* behind
  each Alpine `x-data` block, safe-area math, z-indexes (nav 50, sheet 60, toast 100,
  alert 110).
- **Do NOT install Alpine alongside React.** Re-implement each `x-*` behavior in React:

  | Fadebook (Alpine) | React equivalent |
  |---|---|
  | `x-data` / `@entangle` / `wire:model` | `useState` / props |
  | `x-show` + `x-transition` | conditional render + CSS transition (or headlessui / radix / framer-motion) |
  | `@click.away` | `useOnClickOutside` hook |
  | `Alpine.store('nav')` | context / zustand store |
  | `$dispatch('toast' / 'open-ios-alert' / …)` | toaster/dialog/nav contexts (same names) |
  | `x-cloak` | not needed (conditional render covers it) |
  | `wire:click/submit` | handlers / `onSubmit` |
  | `wire:loading` | `loading` prop |
  | `wire:navigate` | Next `<Link>` |
  | `wire:intersect` | IntersectionObserver |
  | `route()` / `__()` / `Storage::url()` | your router / i18n / image URLs |

- **Drop:** Livewire, Fortify, Filament, Eloquent, WhatsApp/booking services, PHP enums.
  Nothing in Sections 3–7 needs them.
- **Exception:** only use Alpine (instead of React) on a fully non-React page, e.g. a
  plain-HTML landing page with no React root. Never mix both on the same tree.
- **Backend skills (`.agents/skills/`) are out of scope** for UI ports; if you want the
  agent rules too, copy `.agents/skills/tailwindcss-development/SKILL.md` only.

---

## 10. Master file map (every `src`, one place)

```
resources/css/app.css                                   theme + liquid-* utilities
resources/views/layouts/app.blade.php                   shell, scripts, stores
public/manifest.json                                    PWA
resources/fonts/tajawal/*.ttf                           fonts
resources/views/offline.blade.php                       offline screen
resources/views/components/bottom-nav.blade.php         bottom nav
resources/views/components/page-header.blade.php        page header
resources/views/components/section-header.blade.php     section header
resources/views/components/sticky-back-button.blade.php back button
resources/views/components/verification-reminder.blade.php top banner
resources/views/livewire/global-search.blade.php        search sheet pattern
resources/views/components/ios-input.blade.php          text/phone/PIN field
resources/views/components/ios-input-group.blade.php    grouped fields
resources/views/components/ios-textarea.blade.php       textarea
resources/views/components/ios-select.blade.php         dropdown/multi
resources/views/components/ios-toggle.blade.php         switch
resources/views/components/otp-input.blade.php          OTP/PIN boxes
resources/views/components/photo-upload.blade.php       avatar upload
resources/views/components/copy-button.blade.php        copy
resources/views/components/accent-picker.blade.php      theme dots
resources/views/components/ios-button.blade.php         buttons
resources/views/components/chip.blade.php               chip
resources/views/components/chip-group.blade.php         chip rail
resources/views/components/shop/carousel.blade.php      snap rail
resources/views/components/toast.blade.php              toast
resources/views/components/ios-alert.blade.php          confirm dialog
resources/views/components/badge.blade.php              badge
resources/views/components/booking/status-badge.blade.php state pill
resources/views/components/empty-state.blade.php        empty
resources/views/components/skeleton.blade.php           loading
resources/views/components/bottom-sheet.blade.php       sheet
resources/views/components/modal.blade.php              modal
resources/views/components/glass-card.blade.php         card
resources/views/components/avatar.blade.php             avatar
resources/views/components/star-rating.blade.php        stars
resources/views/components/home/info-card.blade.php     info banner
resources/views/components/shop/stat-bubble.blade.php   stat pill
resources/views/components/shop/service-card.blade.php  service row
resources/views/components/shop/barber-card.blade.php   person card
resources/views/components/booking/barber-card.blade.php selectable row
resources/views/components/shop/review-card.blade.php   review
resources/views/components/booking/booking-card.blade.php reservation
resources/views/components/booking/date-card.blade.php  date cell
resources/views/components/booking/slot-card.blade.php  slot cell
resources/views/components/booking/summary-row.blade.php label/value
resources/views/components/booking/step-indicator.blade.php steps
resources/views/livewire/auth/login.blade.php           login assembly ref
resources/views/livewire/home.blade.php                 feed assembly ref
```

---

## 11. Agent workflow — build any page from Fadebook

> Copy this file into the new project's root (next to `package.json`) and keep the
> Fadebook repo reachable (sibling folder or clone). The agent needs **both**: this
> index + read access to the Fadebook `src` files. Per-page flow below.

### One-time setup (per new project, in order)

1. Port foundation (Section 2): Tailwind v4 global CSS (`resources/css/app.css`),
   Tajawal fonts, root layout from `resources/views/layouts/app.blade.php`
   (React: translate stores/events per Section 9), `public/manifest.json`.
2. Port global feedback once: `toast` + `ios-alert` (+ `bottom-nav` if the app has tabs).

### Per page (repeat for every screen)

1. **Declare the page's needs** as a component list, using the Finder index
   (Section 1). Example — login: app shell (no nav) + `ios-input` ×2 + `ios-button` +
   `toast`.
2. **Agent reads the `src` files** for exactly those components (paths from Section 1
   / 10) in the Fadebook repo — classes + behavior, never the PHP logic.
3. **Agent ports each to the target stack** (Section 9 mapping on React; Alpine on
   non-React), wiring the page's own state/router/i18n.
4. **Verify against Section 8**: radii/blur/motion, `ms/me/ps/pe` only, `dir=ltr` on
   codes/phones, dark-mode classes, safe-area padding, z-index order.

### Prompt template (paste into your coding agent, fill the brackets)

```text
Build the [PAGE NAME] page in this project using Fadebook UI.

1. Read DESIGN-SYSTEM.md Section 1 and resolve these needs to components:
   [e.g. username field, PIN field, submit button, error popup]
2. For each resolved component, read its `src` file in the Fadebook repo at:
   [FADEBOOK REPO PATH, e.g. C:\laragon\www\fadebook]
   and port ONLY the Tailwind classes + interaction behavior.
3. Target stack: [React/Next.js4337f05e-eb55-436e-884e-890602d91293 translate Alpine/Livewire to React per
   Section 9. Do NOT add Alpine.] Compose the page and verify with Section 8.
```

Worked example prompt:

```text
Build the Login page in this project using Fadebook UI.

1. Read DESIGN-SYSTEM.md Section 1: username field -> ios-input
   (resources/views/components/ios-input.blade.php), PIN field -> second
   ios-input with type=password dir=ltr, submit -> ios-button
   (resources/views/components/ios-button.blade.php), errors -> toast
   (resources/views/components/toast.blade.php). Reference assembly:
   resources/views/livewire/auth/login.blade.php.
2. Fadebook repo is at: C:\laragon\www\fadebook — read those src files and port
   only classes + behavior.
3. Target stack: React/Next.js — translate to React state per Section 9, no Alpine.
   Verify with Section 8.
```

