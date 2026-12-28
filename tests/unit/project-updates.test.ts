import { describe, expect, it, vi } from "vitest";
import { publishProject, subscribeToProject } from "@/lib/project-updates";
import type { Project } from "@/types";

const project = (id: string) => ({ id }) as Project;

describe("project updates", () => {
  it("reaches every view of the changed project and no other", () => {
    const [questions, header, other] = [vi.fn(), vi.fn(), vi.fn()];
    const stops = [
      subscribeToProject("a", questions),
      subscribeToProject("a", header),
      subscribeToProject("b", other),
    ];
    publishProject(project("a"));
    expect(questions).toHaveBeenCalledTimes(1);
    expect(header).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    stops.forEach((stop) => stop());
    publishProject(project("a"));
    expect(questions).toHaveBeenCalledTimes(1);
  });
});
