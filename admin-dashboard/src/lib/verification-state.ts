/**
 * Is this restaurant / rider waiting on an admin to review their documents?
 *
 * The partner apps set `verificationStatus` as they go
 * (vendorapp DocumentUploadScreen, deliveryapp DeliveryDocumentUploadScreen):
 *
 *   documents_pending  still uploading            → waiting on the partner
 *   pending            submitted / re-submitted   → waiting on an admin  ✔
 *   needs_revision     admin sent a document back → waiting on the partner
 *   rejected           admin rejected them        → waiting on the partner
 *   approved           done
 *
 * `isVerified === false` alone also matches everyone still uploading and
 * everyone who was sent back, which is why the bell and the dashboard used to
 * say "awaiting verification" for partners nobody needed to look at.
 * Older records with no status at all are treated as waiting.
 */
export function isAwaitingReview(doc: Record<string, unknown>): boolean {
    if (doc.isVerified === true) return false;
    const status = String(doc.verificationStatus ?? '').trim().toLowerCase();
    return status === '' || status === 'pending';
}
