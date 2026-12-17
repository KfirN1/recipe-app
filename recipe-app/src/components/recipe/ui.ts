// Track B. Shared Tailwind class strings so pages look the same. Tap targets are at least 44px (min-h-11).
export const btnPrimary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-brand-700 px-5 font-semibold text-white shadow-sm active:bg-brand-900 disabled:opacity-50'
export const btnSecondary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-stone-300 bg-white px-4 text-stone-800 active:bg-stone-100 disabled:opacity-50'
export const btnDanger =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-red-300 bg-white px-4 text-red-700 active:bg-red-50 disabled:opacity-50'
export const btnIcon =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-full text-lg active:bg-stone-200 disabled:opacity-30'
export const input =
  'block min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100'
export const label = 'mb-1 block text-sm font-medium text-stone-700'
export const card = 'rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200'
export const chip = (active: boolean) =>
  `inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm whitespace-nowrap ${
    active ? 'border-brand-700 bg-brand-700 text-white' : 'border-stone-300 bg-white text-stone-700'
  }`
/** A chip for one of my folders (orange, so folders stand apart from categories). */
export const folderChip = (active: boolean) =>
  `inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border px-4 text-sm whitespace-nowrap ${
    active ? 'border-orange-600 bg-orange-600 text-white' : 'border-orange-300 bg-orange-50 text-orange-800'
  }`
export const addChip =
  'inline-flex min-h-11 shrink-0 items-center rounded-full border border-dashed border-brand-500 bg-white px-4 text-sm whitespace-nowrap text-brand-700'
