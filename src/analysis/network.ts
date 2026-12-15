export interface WalkEdge { to: string; metres: number }
/** Dijkstra travel times on a pedestrian graph; defaults to 4.8 km/h. */
export function walkingTimes(graph: Record<string, WalkEdge[]>, start: string, speedKmh = 4.8, maxSeconds = Infinity): Map<string, number> {
  const time = new Map<string, number>([[start, 0]]), pending = new Set([start]);
  const speed = speedKmh * 1000 / 3600;
  while (pending.size) {
    let u = "", best = Infinity;
    for (const id of pending) { const t = time.get(id)!; if (t < best) { u = id; best = t; } }
    pending.delete(u);
    for (const edge of graph[u] ?? []) {
      const next = best + edge.metres / speed;
      if (next <= maxSeconds && next < (time.get(edge.to) ?? Infinity)) { time.set(edge.to, next); pending.add(edge.to); }
    }
  }
  return time;
}
