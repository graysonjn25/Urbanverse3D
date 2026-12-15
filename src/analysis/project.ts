export interface UrbanverseProject { version: 1; savedAt: string; name: string; selection?: unknown; layers: Record<string, boolean>; annotations: unknown[]; zones: unknown[] }
const KEY="urbanverse.projects.v1";
export function saveProject(project: UrbanverseProject, storage: Storage = localStorage): void {
  const all = loadProjects(storage); all[project.name]=project; storage.setItem(KEY,JSON.stringify(all));
}
export function loadProjects(storage: Storage = localStorage): Record<string,UrbanverseProject> {
  try { return JSON.parse(storage.getItem(KEY) ?? "{}") as Record<string,UrbanverseProject>; } catch { return {}; }
}
export function parseProject(text: string): UrbanverseProject {
  const value=JSON.parse(text) as Partial<UrbanverseProject>;
  if(value.version!==1||!value.layers||!Array.isArray(value.annotations)||!Array.isArray(value.zones)) throw new Error("Unsupported or invalid Urbanverse project file");
  return value as UrbanverseProject;
}
