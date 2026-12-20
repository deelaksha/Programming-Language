// Tidy tree layout in grid units: leaves get consecutive columns in DFS order, a parent sits midway over its
// children, y is the depth. Children keep their creation order (ids increase).
export function treeLayout(nodes: { id: number; parent: number | null }[]): { x: number; y: number }[] {
  const kids = new Map<number, number[]>();
  for (const n of nodes) if (n.parent !== null) (kids.get(n.parent) ?? kids.set(n.parent, []).get(n.parent)!).push(n.id);
  const pos: { x: number; y: number }[] = [];
  let next = 0;
  const place = (id: number, depth: number): number => {
    const ch = kids.get(id) ?? [];
    const x = ch.length ? ch.map(c => place(c, depth + 1)).reduce((a, b, _, arr) => a + b / arr.length, 0) : next++;
    pos[id] = { x, y: depth };
    return x;
  };
  for (const n of nodes) if (n.parent === null) place(n.id, 0);
  return pos;
}
