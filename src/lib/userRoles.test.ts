import { describe, it, expect } from "vitest";
import { resolveUserRole } from "./userRoles";

describe("resolveUserRole", () => {
  it("returns null for empty roles", () => {
    expect(resolveUserRole([])).toBeNull();
  });

  it("prefers owner over admin and other roles", () => {
    const roles = [{ role: "operativo" }, { role: "admin" }, { role: "owner" }];
    expect(resolveUserRole(roles)).toBe("owner");
  });

  it("prefers admin over operativo when no owner", () => {
    const roles = [{ role: "operativo" }, { role: "admin" }];
    expect(resolveUserRole(roles)).toBe("admin");
  });

  it("falls back to first role", () => {
    const roles = [{ role: "operativo" }, { role: "responsable" }];
    expect(resolveUserRole(roles)).toBe("operativo");
  });
});
