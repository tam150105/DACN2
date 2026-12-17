// Counts are model predictions, not ground-truth labels or confidence estimates.
export function takeaways(aspects = []) {
  return {
    praised: aspects.filter(a => a.positive > a.negative && a.positive > a.neutral),
    concerns: aspects.filter(a => a.negative > 0)
      .sort((a, b) => b.negative - a.negative || b.mentioned - a.mentioned),
  };
}
