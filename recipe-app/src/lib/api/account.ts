// Track B owns this file (new): account backup, JSON export/import and "delete everything".
import type { User } from '@supabase/supabase-js'
import { supabase, unwrap, IMAGE_BUCKET } from '../supabase'

import { listRecipes, createRecipes } from './recipes'
import { deleteSharing, listItems } from './shopping'
import { listFolders } from './folders'
import { parseBackup, type BackupFile } from '../../components/recipe/backup'

// ───────────── email backup (anonymous -> permanent user) ─────────────

export async function currentUser(): Promise<User | null> {
  const { data } = await supabase.auth.getUser()
  return data.user
}

/** Step 1 of backup: attach an email to the anonymous user. Supabase emails a code to it. */
export async function startEmailBackup(email: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ email })
  if (error) throw new Error(authErrorText(error.message))
}

/** Step 2 of backup: confirm the code from the email. */
export async function confirmEmailBackup(email: string, token: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email_change' })
  if (error) throw new Error(authErrorText(error.message))
}

/** Restore on a new device, step 1: send a code to an email that already backs up an account. */
export async function startRestore(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
  if (error) throw new Error(authErrorText(error.message))
}

/** Restore, step 2: sign in with the code. The device switches to the backed-up account. */
export async function confirmRestore(email: string, token: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
  if (error) throw new Error(authErrorText(error.message))
}

function authErrorText(msg: string): string {
  const m = msg.toLowerCase()
  if (m.includes('expired') || m.includes('invalid')) return 'הקוד שגוי או שפג תוקפו. בקש קוד חדש.'
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes'))
    return 'נשלחו יותר מדי בקשות. חכה דקה ונסה שוב.'
  if (m.includes('already') && (m.includes('registered') || m.includes('exists')))
    return 'כתובת המייל הזו כבר משמשת לגיבוי של חשבון אחר. כדי לעבור אליו השתמש ב"שחזור ממכשיר אחר".'
  if (m.includes('signups not allowed') || m.includes('user not found'))
    return 'לא מצאנו חשבון מגובה עם המייל הזה.'
  if (m.includes('email') && m.includes('invalid')) return 'כתובת המייל לא תקינה.'
  return `משהו השתבש: ${msg}`
}

// ───────────── JSON export / import ─────────────

export async function exportAll(): Promise<BackupFile> {
  const [recipes, shopping_items, folders] = await Promise.all([listRecipes(), listItems(), listFolders()])
  return { app: 'recipe-app', version: 1, exported_at: new Date().toISOString(), recipes, shopping_items, folders }
}

export interface ImportResult {
  recipes: number
  shoppingItems: number
  skipped: number
}

/**
 * Imports a backup file into the current account as new rows (never overwrites).
 * Images are only kept when they are in this user's own storage folder (same account; another
 * account's images are not readable here). Each kept image is copied to a new file, so deleting
 * the original recipe later can't break the imported copy's picture.
 */
export async function importAll(json: unknown, userId: string): Promise<ImportResult> {
  const parsed = parseBackup(json, userId)
  const idMap = new Map<string, string>()
  // Folders first, with new ids, so the recipes can point at them.
  const folderMap = new Map<string, string>()
  if (parsed.folders.length) {
    const rows = parsed.folders.map((f) => ({ id: crypto.randomUUID(), name: f.name, emoji: f.emoji }))
    unwrap(await supabase.from('recipe_folders').insert(rows))
    parsed.folders.forEach((f, i) => folderMap.set(f.oldId, rows[i].id))
  }
  const bucket = supabase.storage.from(IMAGE_BUCKET)
  const rows = await Promise.all(
    parsed.recipes.map(async ({ oldId, input, oldFolderIds }) => {
      const id = crypto.randomUUID()
      if (oldId) idMap.set(oldId, id)
      let image_path = input.image_path
      if (image_path) {
        // Keep the original's extension: imported pictures can be .png or .webp.
        const ext = image_path.match(/\.(jpe?g|png|webp)$/i)?.[1].toLowerCase() ?? 'jpg'
        const copy = `${userId}/${crypto.randomUUID()}.${ext}`
        const { error } = await bucket.copy(image_path, copy)
        image_path = error ? null : copy // a missing original just means no picture
      }
      const folder_ids = oldFolderIds.flatMap((f) => folderMap.get(f) ?? [])
      return { ...input, image_path, folder_ids, id }
    }),
  )
  // Chunks keep each request small. If one fails, drop the picture copies of the rows that
  // were not saved and say how far the import got, so a retry doesn't look like a clean start.
  let saved = 0
  try {
    for (; saved < rows.length; saved += 50) await createRecipes(rows.slice(saved, saved + 50))
  } catch {
    const orphans = rows.slice(saved).flatMap((r) => (r.image_path ? [r.image_path] : []))
    if (orphans.length) await bucket.remove(orphans).catch(() => {})
    throw new Error(
      saved > 0
        ? `הייבוא נעצר באמצע: ${saved} מתכונים נשמרו ו־${rows.length - saved} לא. ייבוא חוזר של אותו קובץ ישכפל את מה שכבר נשמר.`
        : 'הייבוא נכשל ולא נשמר דבר. בדוק את החיבור ונסה שוב.',
    )
  }

  const items = parsed.shoppingItems.map((it) => ({
    text: it.text,
    checked: it.checked,
    recipe_id: it.oldRecipeId ? (idMap.get(it.oldRecipeId) ?? null) : null,
  }))
  for (let i = 0; i < items.length; i += 200) {
    unwrap(await supabase.from('shopping_items').insert(items.slice(i, i + 200)))
  }
  return { recipes: rows.length, shoppingItems: items.length, skipped: parsed.skipped }
}

// ───────────── delete everything ─────────────

/**
 * Deletes this user's recipes, shopping list and images, then signs out.
 * The (anonymous) auth user itself stays: deleting it needs the service role.
 */
export async function deleteAllData(userId: string): Promise<void> {
  // Shopping sharing first, then my own shopping items (they reference recipes; RLS would also
  // let me delete a shared list I joined, so filter by user), then recipes (share links cascade).
  await deleteSharing()
  unwrap(await supabase.from('shopping_items').delete().eq('user_id', userId))
  unwrap(await supabase.from('profiles').delete().eq('user_id', userId))
  try {
    localStorage.removeItem('my-name')
    localStorage.removeItem('shopping-list')
  } catch {
    /* private mode */
  }
  unwrap(await supabase.from('recipes').delete().not('id', 'is', null))
  unwrap(await supabase.from('recipe_folders').delete().eq('owner_id', userId))

  const bucket = supabase.storage.from(IMAGE_BUCKET)
  for (let round = 0; round < 50; round++) {
    const { data, error } = await bucket.list(userId, { limit: 1000 })
    if (error) throw new Error(error.message)
    const paths = (data ?? []).filter((f) => f.id).map((f) => `${userId}/${f.name}`)
    if (paths.length === 0) break
    const res = await bucket.remove(paths)
    if (res.error) throw new Error(res.error.message)
  }
  await supabase.auth.signOut()
}

