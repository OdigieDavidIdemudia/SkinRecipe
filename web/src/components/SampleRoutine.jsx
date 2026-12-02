import { formatNaira } from '../lib/format.js'

export default function SampleRoutine({ data }) {
  if (!data?.products || !data?.totals) return null

  return (
    <section className="sample-routine" aria-labelledby="sample-routine-title">
      <div className="sample-routine-head">
        <div>
          <p className="sample-routine-kicker">Recipe preview</p>
          <h2 id="sample-routine-title">What fits your budget</h2>
        </div>
        <span className="status status--sample">Preview catalog</span>
      </div>

      <p className="sample-routine-note">
        Preview catalog. Final products are confirmed before checkout.
      </p>

      <ul className="routine-list">
        {data.products.map((product) => (
          <li key={`${product.slot}-${product.name}`}>
            <div>
              <span className="routine-slot">{product.slot}</span>
              <strong>{product.name}</strong>
              <span className="routine-brand">
                {product.brand} · {product.vendor}
              </span>
            </div>
            <div className="routine-price">
              <span>Retail {formatNaira(product.retail_price_ngn)}</span>
              <strong>
                Partner {formatNaira(product.discounted_price_ngn)}
              </strong>
            </div>
            <p className="routine-usage">{product.usage}</p>
          </li>
        ))}
      </ul>

      <dl className="routine-totals">
        <div>
          <dt>Retail</dt>
          <dd>{formatNaira(data.totals.retail_ngn)}</dd>
        </div>
        <div>
          <dt>Partner price</dt>
          <dd>{formatNaira(data.totals.discounted_ngn)}</dd>
        </div>
        <div>
          <dt>Recipe fee</dt>
          <dd>{formatNaira(data.totals.recipe_fee_ngn) || 'Free / separate'}</dd>
        </div>
        <div className="routine-total">
          <dt>Products subtotal</dt>
          <dd>{formatNaira(data.totals.discounted_ngn)}</dd>
        </div>
      </dl>

      <p className="sample-routine-note">
        The recipe fee is separate from the products. Delivery is shown before
        checkout.
      </p>
    </section>
  )
}
