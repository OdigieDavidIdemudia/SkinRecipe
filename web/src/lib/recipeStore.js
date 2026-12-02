const KEY = 'skinrecipe-recipe'

export function saveRecipe({ recipeId, recipe, status, uid, humanLine }) {
  try {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        recipeId,
        recipe,
        status,
        uid,
        humanLine,
        savedAt: Date.now(),
      }),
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
