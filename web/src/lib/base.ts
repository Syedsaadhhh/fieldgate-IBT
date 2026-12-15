/** GitHub Pages serves the console under a subpath; every in-app URL goes through here. */
export const BASE = import.meta.env.BASE_URL.replace(/\/+$/, "");

export function withBase(path: string): string {
  if (!BASE) return path;
  return `${BASE}${path === "/" ? "/" : path}`;
}
