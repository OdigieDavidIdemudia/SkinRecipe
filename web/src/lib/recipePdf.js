const BERRY = [111, 35, 70]
const ROSE = [192, 107, 134]
const INK = [61, 31, 42]
const MUTED = [120, 90, 100]

function naira(value) {
  const amount = Number(value) || 0
  return `NGN ${amount.toLocaleString('en-NG')}`
}

function loadDataUrl(url) {
  return fetch(url)
    .then((response) => response.blob())
    .then(
      (blob) =>
        new Promise((resolve) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result)
          reader.onerror = () => resolve(null)
          reader.readAsDataURL(blob)
        }),
    )
    .catch(() => null)
}

function imageFormat(dataUrl) {
  const match = /^data:image\/([a-zA-Z0-9+.-]+);/.exec(dataUrl || '')
  const format = (match?.[1] || 'jpeg').toUpperCase()
  return format === 'JPG' ? 'JPEG' : format
}

class Writer {
  constructor(doc, margin) {
    this.doc = doc
    this.margin = margin
    this.width = 210 - margin * 2
    this.pageHeight = 297
    this.y = 18
  }

  ensure(height = 8) {
    if (this.y + height > this.pageHeight - 14) {
      this.doc.addPage()
      this.y = 18
    }
  }

  heading(text, size = 14) {
    this.ensure(size * 0.6 + 8)
    this.doc.setFont('helvetica', 'bolditalic')
    this.doc.setFontSize(size)
    this.doc.setTextColor(...BERRY)
    this.doc.text(text, this.margin, this.y)
    this.y += size * 0.55 + 3
  }

  paragraph(text, options = {}) {
    if (!text) return
    const {
      size = 9.5,
      color = INK,
      style = 'normal',
      lineHeight = 4.9,
      indent = 0,
      after = 2,
    } = options
    this.doc.setFont('helvetica', style)
    this.doc.setFontSize(size)
    this.doc.setTextColor(...color)
    const lines = this.doc.splitTextToSize(text, this.width - indent)
    for (const line of lines) {
      this.ensure(lineHeight)
      this.doc.text(line, this.margin + indent, this.y)
      this.y += lineHeight
    }
    this.y += after
  }

  bullet(text) {
    this.doc.setFont('helvetica', 'normal')
    this.doc.setFontSize(9)
    this.doc.setTextColor(...INK)
    const lines = this.doc.splitTextToSize(text, this.width - 6)
    lines.forEach((line, index) => {
      this.ensure(4.8)
      if (index === 0) {
        this.doc.setTextColor(...ROSE)
        this.doc.text('•', this.margin, this.y)
        this.doc.setTextColor(...INK)
      }
      this.doc.text(line, this.margin + 5, this.y)
      this.y += 4.8
    })
    this.y += 1.2
  }

  gap(height = 4) {
    this.y += height
  }

  rule() {
    this.ensure(4)
    this.doc.setDrawColor(...ROSE)
    this.doc.setLineWidth(0.3)
    this.doc.line(this.margin, this.y, 210 - this.margin, this.y)
    this.y += 5
  }
}

export async function downloadRecipePdf({
  recipe,
  humanLine,
  name,
  tailoredTo = [],
  free = false,
  badge = null,
}) {
  if (!recipe) return
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const writer = new Writer(doc, 16)

  const logo = await loadDataUrl('/brand-mark-pdf.png')
  if (logo) {
    doc.addImage(logo, 'PNG', 16, writer.y - 4, 13, 13)
  }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.setTextColor(...BERRY)
  doc.text('SkinRecipe', 33, writer.y + 4)
  writer.y += 17

  doc.setFont('helvetica', 'bolditalic')
  doc.setFontSize(24)
  doc.setTextColor(...BERRY)
  doc.text('Your SkinRecipe', writer.margin, writer.y)
  writer.y += 10

  writer.paragraph(
    `Hey ${name || 'there'}, we read your skin, and honestly, it’s lovely. Here’s how we’d care for it.`,
    { size: 11, color: BERRY, style: 'italic', after: 3 },
  )
  if (recipe.starter) {
    const full = recipe.full_minimum_ngn
    writer.paragraph(
      full
        ? `Budget starter routine: your budget covers the first steps. Sunscreen is missing. The full routine with SPF starts at ${naira(full)}.`
        : 'Budget starter routine: your budget covers the first steps. Sunscreen is missing, so add SPF 30+ as soon as you can.',
      { size: 9, color: BERRY, style: 'bold', after: 2 },
    )
  }
  if (humanLine) {
    writer.paragraph(humanLine, { size: 9.5, color: MUTED, style: 'italic' })
  }
  if (tailoredTo.length) {
    writer.paragraph(`Tailored to you: ${tailoredTo.join(' · ')}`, {
      size: 8.5,
      color: ROSE,
    })
  }
  if (badge?.title) {
    writer.paragraph(`SkinRecipe badge: ${badge.title}`, {
      size: 8.5,
      color: BERRY,
      style: 'bold',
    })
  }
  writer.rule()

  const plan = recipe.plan || { am: [], pm: [] }
  const totals = recipe.totals || {}
  const timeline = recipe.timeline
  const products = recipe.products || []
  const notes = [
    ...(recipe.safety_notes || []),
    ...(recipe.notes || []),
  ].filter((note, index, list) => list.indexOf(note) === index)

  function writePlan(title, steps) {
    if (!steps?.length) return
    writer.heading(title)
    steps.forEach((step) => {
      writer.paragraph(
        `${step.step}. ${step.label}: ${step.product}`,
        { size: 10, style: 'bold', color: INK, after: 0.5 },
      )
      writer.paragraph(step.instruction, {
        size: 8.8,
        color: MUTED,
        after: 0.5,
      })
      writer.paragraph(step.frequency, {
        size: 8,
        color: ROSE,
        after: 2.2,
      })
    })
  }

  writePlan('Morning', plan.am)
  writePlan('Night', plan.pm)

  if (plan.active_nights?.length) {
    writer.paragraph(
      `Use the targeted step on ${plan.active_nights.join(', ')}. Keep the other nights simple.`,
      { size: 8.8, color: MUTED },
    )
  }
  if (plan.beginner_note) {
    writer.paragraph(plan.beginner_note, { size: 8.8, color: MUTED })
  }

  if (timeline) {
    writer.heading('What to expect')
    writer.paragraph(timeline.note, { size: 8.8, color: MUTED })
    writer.paragraph(
      `First change: ${timeline.earliest_days}–${timeline.typical_days} days · Full cycle: about ${timeline.full_days} days`,
      { size: 8.5, color: ROSE },
    )
    for (const milestone of timeline.milestones || []) {
      writer.bullet(`Day ${milestone.day}: ${milestone.label}`)
    }
  }

  if (recipe.season === 'harmattan' && recipe.season_notes?.length) {
    writer.heading('Harmattan tweak')
    for (const note of recipe.season_notes) writer.bullet(note)
  }

  if (products.length) {
    doc.addPage()
    writer.y = 18
    writer.heading('What is in the routine')

    const productImages = new Map()
    await Promise.all(
      products.map(async (product) => {
        if (!product.image_url) return
        const data = await loadDataUrl(product.image_url)
        if (data) productImages.set(product.id || product.name, data)
      }),
    )

    products.forEach((product) => {
      const owned = product.price_source?.startsWith('user_owned')
      const image = productImages.get(product.id || product.name)
      writer.ensure(17)
      const top = writer.y - 3.4

      if (image) {
        doc.addImage(
          image,
          imageFormat(image),
          16,
          top,
          13,
          13,
        )
      } else {
        doc.setFillColor(247, 224, 230)
        doc.roundedRect(16, top, 13, 13, 2, 2, 'F')
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(8)
        doc.setTextColor(...BERRY)
        doc.text(
          (product.brand || product.slot || 'S').slice(0, 1).toUpperCase(),
          22.5,
          top + 8,
          { align: 'center' },
        )
      }

      writer.paragraph(`${product.slot}: ${product.name}`, {
        size: 9.5,
        style: 'bold',
        after: 0,
        indent: 17,
      })
      writer.paragraph(
        `${product.brand || ''}${product.brand && product.vendor ? ' · ' : ''}${product.vendor || ''}${
          owned ? ' · Using your own' : ` · ${naira(product.payable_price_ngn)}`
        }`,
        { size: 8.2, color: MUTED, after: 1.6, indent: 17 },
      )
      writer.gap(2)
    })

    writer.rule()
    writer.paragraph(`Products: ${naira(totals.discounted_ngn)}`, {
      size: 9,
      style: 'bold',
      after: 0.8,
    })
    writer.paragraph(
      `Recipe fee: ${free ? 'Free' : naira(totals.recipe_fee_ngn)}`,
      { size: 9, style: 'bold', after: 0.8 },
    )
    writer.paragraph(
      `Total to start: ${naira(
        free ? totals.discounted_ngn : totals.due_today_ngn,
      )}`,
      { size: 11, style: 'bold', color: BERRY, after: 3 },
    )
  }

  if (notes.length) {
    writer.heading('Good to know')
    notes.forEach((note) => writer.bullet(note))
  }

  writer.gap(2)
  writer.paragraph(
    'Cosmetic guidance, not a diagnosis. Patch-test new products. If something is painful or persistent, see a qualified professional.',
    { size: 7.5, color: MUTED, style: 'italic' },
  )

  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.text(`SkinRecipe · ${page} of ${pages}`, 16, 287)
  }

  doc.save('skin-recipe.pdf')
}
