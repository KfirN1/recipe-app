// Track B. One card in the Home grid.
import { memo } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORY_EMOJI, type Recipe } from '../../lib/types'
import { KASHRUT } from './categorize'
import FavoriteButton from './FavoriteButton'
import RecipeImage from './RecipeImage'
import SourceBadge from './SourceBadge'

function RecipeCard({
  recipe,
  image,
  onToggleFavorite,
}: {
  recipe: Recipe
  image: string | undefined
  onToggleFavorite: (r: Recipe) => void
}) {
  const minutes = (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0)
  // טבעוני says more than פרווה when both are there.
  const kashrut = ['טבעוני', ...KASHRUT].find((k) => recipe.categories.includes(k))
  return (
    <li className="relative [content-visibility:auto] [contain-intrinsic-size:auto_240px]">
      <Link
        to={`/recipe/${recipe.id}`}
        className="block overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200 active:scale-[0.98]"
      >
        <RecipeImage src={image} alt="" className="aspect-[4/3]" />
        <div className="p-3">
          <h2 className="line-clamp-2 min-h-10 text-[15px] leading-5 font-semibold">{recipe.title}</h2>
          <div className="mt-2 flex items-center gap-2 text-xs text-stone-500">
            <SourceBadge type={recipe.source_type} />
            {minutes > 0 && <span>{minutes} דק׳</span>}
            {kashrut && (
              <span className="rounded-full bg-brand-100 px-1.5 py-0.5 text-[11px] text-brand-900">
                <span aria-hidden>{CATEGORY_EMOJI[kashrut]}</span> {kashrut}
              </span>
            )}
          </div>
        </div>
      </Link>
      <FavoriteButton
        value={recipe.is_favorite}
        onToggle={() => onToggleFavorite(recipe)}
        className="absolute end-1 top-1 bg-white/85 shadow-sm backdrop-blur"
      />
    </li>
  )
}

export default memo(RecipeCard)
