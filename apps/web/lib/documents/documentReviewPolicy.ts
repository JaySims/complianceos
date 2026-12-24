export function canReviewOrganizationDocuments(
  role: unknown
): boolean {
  return (
    role === "OWNER" ||
    role === "ADMIN" ||
    role === "AUDITOR"
  );
}
