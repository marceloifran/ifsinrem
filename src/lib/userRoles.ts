export function resolveUserRole<T extends { role: string }>(
  roles: readonly T[],
): T["role"] | null {
  return (
    roles.find(({ role }) => role === "owner")?.role ??
    roles.find(({ role }) => role === "admin")?.role ??
    roles[0]?.role ??
    null
  );
}
