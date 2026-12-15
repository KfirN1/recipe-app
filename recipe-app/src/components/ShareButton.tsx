// Track A owns this file. Track B places <ShareButton recipeId=... /> in RecipeView.

export default function ShareButton({ recipeId: _recipeId }: { recipeId: string }) {
  return (
    <button type="button" disabled className="rounded-full border border-stone-300 px-4 py-2 text-sm text-stone-400">
      שתף
    </button>
  )
}
