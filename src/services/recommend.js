// Prices are stored in USD. Use only concrete, available catalog options.
export function recommend(catalog, messages) {
  const text = messages
    .filter((m) => m.role === 'user')
    .slice(-5)
    .map((m) => m.content.toLowerCase())
    .join(' ')
    .replaceAll(',', '');
  if (
    !text ||
    !/(gown|dress|recommend|style|budget|under|show me|lace|silk|beach|mermaid|boho|ballgown)/.test(text)
  )
    return [];
  const max = Number(
    [...text.matchAll(/(?:under|below|budget(?: of| is)?|up to|max|\$)\s*\$?(\d+(?:\.\d+)?)/g)].at(-1)?.[1] ??
      Infinity,
  );
  const terms = [...new Set(text.match(/[a-z]{3,}/g) || [])];
  const choices = new Map();
  for (const product of catalog) {
    if (
      choices.has(product.id) ||
      /accessor|belt|sash|veil/i.test(product.category) ||
      product.id.startsWith('acc-')
    )
      continue;
    const variant = product.variants
      ?.filter((v) => v.stock > 0 && v.price <= max)
      .sort((a, b) => a.price - b.price)[0];
    if (!variant) continue;
    const description = [
      product.name,
      product.fabric,
      product.neckline,
      product.silhouette,
      product.shape,
      product.description,
      product.tags,
      variant.name,
    ]
      .join(' ')
      .toLowerCase();
    const score = terms.filter((t) => description.includes(t)).length;
    choices.set(product.id, { product, variant, score });
  }
  return [...choices.values()]
    .sort((a, b) => b.score - a.score || a.variant.price - b.variant.price)
    .slice(0, 3);
}
