/** The id of the built-in sample project, which lives under /demo. */
export const SAMPLE_PROJECT_ID = "demo";

/** Base address of a project's pages. The sample project has its own section. */
export function projectPath(projectId: string): string {
  return projectId === SAMPLE_PROJECT_ID ? "/demo" : `/projects/${projectId}`;
}
