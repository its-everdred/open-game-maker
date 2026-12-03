// Legacy rows have neither approval nor reporter type. They are not proof that
// the reporter was an editor, so require explicit approval for those rows.
export function maySendReportToConversation(
  report: { approval: string | null; reporterType: string | null; reporterId: string },
  creatorId: string,
): boolean {
  return (
    report.approval === 'approved' ||
    (report.approval === null && report.reporterType === 'creator' && report.reporterId === creatorId)
  );
}
