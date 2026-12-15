// Track B owns this page. Serves /new (optionally with a draft from import or a share) and /recipe/:id/edit.
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { createRecipe, getRecipe, imageUrl, removeImages, updateRecipe } from '../lib/api/recipes'
import { uploadRecipeImage } from '../lib/image'
import { useUserId } from '../lib/auth'
import { CATEGORIES, type Ingredient, type NewRecipeRouteState, type RecipeDraft } from '../lib/types'
import { formFromRecipe, LIMITS, parseRecipeForm, type FormErrors, type RecipeForm } from '../components/recipe/validate'
import ImagePicker from '../components/recipe/ImagePicker'
import RowsEditor from '../components/recipe/RowsEditor'
import TagsInput from '../components/recipe/TagsInput'
import { btnPrimary, btnSecondary, card, input, label } from '../components/recipe/ui'

export default function RecipeEdit() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const userId = useUserId()
  const routeState = location.state as NewRecipeRouteState | null
  const draft = routeState?.draft
  const notice = routeState?.notice

  const [form, setForm] = useState<RecipeForm | null>(() => (id ? null : formFromRecipe(draft)))
  /** image_path stored on the row when the page opened (to clean up if replaced) */
  const [originalImage, setOriginalImage] = useState<string | null>(id ? null : (draft?.image_path ?? null))
  const [imageSrc, setImageSrc] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<FormErrors>({})
  const [loadError, setLoadError] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    getRecipe(id)
      .then((r) => {
        if (cancelled) return
        setForm(formFromRecipe(r))
        setOriginalImage(r.image_path)
      })
      .catch(() => !cancelled && setLoadError(true))
    return () => {
      cancelled = true
    }
  }, [id])

  useEffect(() => {
    let cancelled = false
    imageUrl(originalImage).then((u) => !cancelled && setImageSrc(u))
    return () => {
      cancelled = true
    }
  }, [originalImage])

  if (loadError)
    return <p className="py-12 text-center text-stone-600">לא הצלחנו לטעון את המתכון לעריכה. בדוק את החיבור ונסה שוב.</p>
  if (!form) return <p className="py-12 text-center text-stone-500">טוען…</p>

  const f = form
  const set = <K extends keyof RecipeForm>(key: K, value: RecipeForm[K]) => setForm({ ...f, [key]: value })

  async function save(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const { input: data, errors: errs } = parseRecipeForm(f)
    setErrors(errs)
    if (Object.keys(errs).length > 0) {
      // Scroll to the first field with an error.
      requestAnimationFrame(() => document.querySelector('[data-error="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
      return
    }
    if (!userId) {
      setErrors({ form: 'אין חיבור לחשבון. רענן את האפליקציה ונסה שוב.' })
      return
    }
    setSaving(true)
    let uploaded: string | null = null
    try {
      if (file) {
        uploaded = await uploadRecipeImage(file, userId)
        data.image_path = uploaded
      }
      const saved = id ? await updateRecipe(id, data) : await createRecipe(data)
      // The old picture is no longer used by this recipe.
      if (originalImage && originalImage !== saved.image_path) removeImages([originalImage]).catch(() => {})
      navigate(`/recipe/${saved.id}`, { replace: true })
    } catch (err) {
      if (uploaded) removeImages([uploaded]).catch(() => {})
      const msg = err instanceof Error ? err.message : ''
      setErrors({
        form: msg.startsWith('העלאת') || msg.startsWith('לא הצלחנו')
          ? msg
          : 'השמירה נכשלה. בדוק את החיבור לאינטרנט ונסה שוב.',
      })
      setSaving(false)
    }
  }

  /** An imported draft's picture was already uploaded; if the draft is dropped, nothing else uses it. */
  function cancel() {
    if (!id && draft?.image_path) removeImages([draft.image_path]).catch(() => {})
    if (history.length > 1) navigate(-1)
    else navigate('/')
  }

  const imageShown = file ? null : f.image_path ? imageSrc : null

  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{id ? 'עריכת מתכון' : draft ? 'בדיקת המתכון לפני שמירה' : 'מתכון חדש'}</h1>
        <button type="button" className={btnSecondary} onClick={cancel}>
          ביטול
        </button>
      </header>
      {draft && !id && <p className="rounded-xl bg-brand-100 p-3 text-sm text-brand-900">{notice ?? draftNotice(draft)}</p>}

      <section className={`${card} space-y-4`}>
        <Field label="שם המתכון *" error={errors.title}>
          {(fid) => (
            <input
              id={fid}
              value={f.title}
              onChange={(e) => set('title', e.target.value)}
              maxLength={LIMITS.title}
              required
              className={input}
              placeholder="למשל: שקשוקה של סבתא"
            />
          )}
        </Field>

        <Field label="תמונה">
          {() => (
            <ImagePicker
              currentUrl={imageShown}
              file={file}
              onPick={setFile}
              onRemove={() => {
                setFile(null)
                set('image_path', null)
              }}
            />
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="קטגוריה" error={errors.category}>
            {(fid) => (
              <select id={fid} value={f.category} onChange={(e) => set('category', e.target.value)} className={input}>
                <option value="">ללא</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                {f.category && !(CATEGORIES as readonly string[]).includes(f.category) && (
                  <option value={f.category}>{f.category}</option>
                )}
              </select>
            )}
          </Field>
          <Field label="מנות" error={errors.servings}>
            {(fid) => <NumberInput id={fid} value={f.servings} onChange={(v) => set('servings', v)} />}
          </Field>
          <Field label="זמן הכנה (דק׳)" error={errors.prep_minutes}>
            {(fid) => <NumberInput id={fid} value={f.prep_minutes} onChange={(v) => set('prep_minutes', v)} />}
          </Field>
          <Field label="זמן בישול (דק׳)" error={errors.cook_minutes}>
            {(fid) => <NumberInput id={fid} value={f.cook_minutes} onChange={(v) => set('cook_minutes', v)} />}
          </Field>
        </div>

        <Field label="תגיות" error={errors.tags}>
          {(fid) => <TagsInput id={fid} value={f.tags} onChange={(t) => set('tags', t)} />}
        </Field>

        <Field label="תיאור" error={errors.description}>
          {(fid) => (
            <textarea
              id={fid}
              value={f.description}
              onChange={(e) => set('description', e.target.value)}
              maxLength={LIMITS.description}
              rows={3}
              className={input}
            />
          )}
        </Field>
      </section>

      <section className={card}>
        <h2 className="mb-2 text-lg font-semibold">מרכיבים</h2>
        <ErrorText error={errors.ingredients} />
        <RowsEditor<Ingredient>
          rows={f.ingredients}
          onChange={(rows) => set('ingredients', rows)}
          makeEmpty={() => ({ name: '', amount: '' })}
          addLabel="מרכיב"
          renderRow={(row, update, i) => (
            <div className="flex gap-2">
              <input
                aria-label={`מרכיב ${i + 1}`}
                value={row.name}
                onChange={(e) => update({ ...row, name: e.target.value })}
                maxLength={LIMITS.ingredientName}
                placeholder="מרכיב"
                className={`${input} min-w-0 flex-[3]`}
              />
              <input
                aria-label={`כמות למרכיב ${i + 1}`}
                value={row.amount ?? ''}
                onChange={(e) => update({ ...row, amount: e.target.value })}
                maxLength={LIMITS.ingredientAmount}
                placeholder="כמות"
                className={`${input} min-w-0 flex-[2]`}
              />
            </div>
          )}
        />
      </section>

      <section className={card}>
        <h2 className="mb-2 text-lg font-semibold">אופן ההכנה</h2>
        <ErrorText error={errors.steps} />
        <RowsEditor<string>
          rows={f.steps}
          onChange={(rows) => set('steps', rows)}
          makeEmpty={() => ''}
          addLabel="שלב"
          numbered
          renderRow={(row, update, i) => (
            <textarea
              aria-label={`שלב ${i + 1}`}
              value={row}
              onChange={(e) => update(e.target.value)}
              maxLength={LIMITS.step}
              rows={2}
              className={input}
            />
          )}
        />
      </section>

      <section className={`${card} space-y-4`}>
        <Field label="הערות" error={errors.notes}>
          {(fid) => (
            <textarea
              id={fid}
              value={f.notes}
              onChange={(e) => set('notes', e.target.value)}
              maxLength={LIMITS.notes}
              rows={3}
              className={input}
            />
          )}
        </Field>
        <Field label="קישור למקור" error={errors.source_url}>
          {(fid) => (
            <input
              id={fid}
              type="url"
              inputMode="url"
              dir="ltr"
              value={f.source_url}
              onChange={(e) => set('source_url', e.target.value)}
              maxLength={LIMITS.sourceUrl}
              placeholder="https://"
              className={`${input} text-start`}
            />
          )}
        </Field>
      </section>

      {errors.form && (
        <p role="alert" data-error="true" className="rounded-xl bg-red-50 p-3 text-red-800">
          {errors.form}
        </p>
      )}

      <div className="sticky -mx-4 bg-brand-50/95 px-4 py-3 backdrop-blur" style={{ bottom: 'calc(4rem + env(safe-area-inset-bottom))' }}>
        <button type="submit" disabled={saving} className={`${btnPrimary} min-h-12 w-full text-lg`}>
          {saving ? 'שומר…' : 'שמירה'}
        </button>
      </div>
    </form>
  )
}

function Field({ label: text, error, children }: { label: string; error?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div data-error={error ? 'true' : undefined}>
      <label htmlFor={id} className={label}>
        {text}
      </label>
      {children(id)}
      <ErrorText error={error} />
    </div>
  )
}

function ErrorText({ error }: { error?: string }) {
  if (!error) return null
  return (
    <p className="mt-1 text-sm text-red-700" data-error="true" role="alert">
      {error}
    </p>
  )
}

function NumberInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ''))}
      maxLength={5}
      className={input}
    />
  )
}

/** The hint above an imported draft: how it was filled in. */
function draftNotice(draft: RecipeDraft): string {
  if (draft.parsed_by === 'rules') return 'סידרנו את המצרכים והשלבים מתוך הטקסט. כדאי לעבור עליהם, לתקן אם צריך וללחוץ "שמירה".'
  if (draft.parsed_by === 'none') return 'לא מצאנו מצרכים ושלבים, אז שמרנו את הקישור. אפשר להשלים כאן או לשמור כמו שזה.'
  return 'בדוק שהכל נכון, תקן אם צריך ולחץ "שמירה".'
}
