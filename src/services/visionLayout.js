export function arrangeAreas(areas, count, layout = {}, weightOf = () => 1) {
  const n = Math.max(1, Math.min(count, areas.length || 1));
  const cols = Array.from({ length: n }, () => ({ weight: 0, items: [] }));
  const placed = new Set();
  const useLayout = count >= 3 && layout && typeof layout === 'object';
  if (useLayout) {
    for (const a of areas) {
      const c = layout[a.key];
      if (Number.isInteger(c) && c >= 0 && c < n) {
        cols[c].items.push(a);
        cols[c].weight += weightOf(a);
        placed.add(a.key);
      }
    }
  }
  for (const a of areas) {
    if (placed.has(a.key)) continue;
    const target = cols.reduce((min, col) => (col.weight < min.weight ? col : min), cols[0]);
    target.items.push(a);
    target.weight += weightOf(a);
  }
  return cols.map((c) => c.items);
}

export function moveArea(board, columns, key, toCol, beforeKey = null) {
  const cols = columns.map((c) => c.filter((k) => k !== key));
  while (cols.length <= toCol) cols.push([]);
  const target = cols[toCol];
  const idx = beforeKey ? target.indexOf(beforeKey) : -1;
  if (idx >= 0) target.splice(idx, 0, key);
  else target.push(key);
  const order = cols.flat();
  const byKey = new Map((board.areas || []).map((a) => [a.key, a]));
  const shown = new Set(order);
  const rest = (board.areas || []).filter((a) => !shown.has(a.key));
  const areaLayout =
    cols.length >= 3 ? Object.fromEntries(cols.flatMap((c, i) => c.map((k) => [k, i]))) : { ...(board.areaLayout || {}) };
  return {
    ...board,
    areas: [...order.map((k) => byKey.get(k)).filter(Boolean), ...rest],
    areaLayout,
    updatedAt: new Date().toISOString()
  };
}

export function neighborMove(columns, key, direction) {
  const col = columns.findIndex((c) => c.includes(key));
  if (col < 0) return null;
  const idx = columns[col].indexOf(key);
  if (direction === 'up') {
    if (idx === 0) return null;
    return { toCol: col, beforeKey: columns[col][idx - 1] };
  }
  if (direction === 'down') {
    if (idx === columns[col].length - 1) return null;
    return { toCol: col, beforeKey: columns[col][idx + 2] ?? null };
  }
  const toCol = direction === 'left' ? col - 1 : col + 1;
  if (toCol < 0 || toCol >= columns.length) return null;
  return { toCol, beforeKey: columns[toCol][idx] ?? null };
}
