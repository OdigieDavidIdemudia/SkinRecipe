const KEY = 'skinrecipe-recipe'

export function saveRecipe({ recipeId, recipe, status, uid }) {
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({ recipeId, recipe, status, uid, savedAt: Date.now() }),
    )
  } catch {
    // The page still renders from in-memory state.
  }
}

export function readRecipe() {
  try {
    const raw = sessionStorage.getItem(KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function clearRecipe() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
