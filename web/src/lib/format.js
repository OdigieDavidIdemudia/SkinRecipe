export function formatNaira(value) {
  const amount = Number(value)
  if (!Number.isFinite(amount) || amount <= 0) return null
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(amount)
}
