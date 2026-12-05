export function isWorkspaceAdminEmail(email: string | null | undefined): boolean {
  const owner = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const normalizedEmail = email?.trim().toLowerCase();
  if (!owner || !normalizedEmail) return false;

  const developer = process.env.CTFUNIL_DEV_EMAIL?.trim().toLowerCase();
  return normalizedEmail === owner || normalizedEmail === developer;
}
