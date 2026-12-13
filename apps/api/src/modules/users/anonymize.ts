// Deleting an account anonymises it in place (docs/DATABASE_DESIGN.md §9): the row stays for the history that points
// at it (reports, comments, tasks); what is personal or useful only to its owner goes. Used when a person deletes
// their account, and when an institution removes a worker whose made account was never used (ADR 030).
import type { DbClient } from "../../core/db/database.ts";
import type { Prisma } from "../../generated/prisma/client.ts";

/** The user row's new values; the password hash is a fresh hash of a random token, which nobody knows. */
export const anonymizedUser = (userId: string, now: Date, unusablePasswordHash: string) =>
  ({
    email: `deleted+${userId}@deleted.invalid`,
    displayName: "Bivši korisnik",
    passwordHash: unusablePasswordHash,
    avatarKey: null,
    primaryCityId: null,
    isProfilePublic: false,
    status: "DELETED",
    deletedAt: now,
  }) satisfies Prisma.UserUncheckedUpdateManyInput;

/** Sign-ins and links, notifications, and the owner's own lists. */
export async function deleteAccountData(tx: DbClient, userId: string): Promise<void> {
  await tx.userIdentity.deleteMany({ where: { userId } });
  await tx.session.deleteMany({ where: { userId } });
  await tx.authToken.deleteMany({ where: { userId } });
  await tx.notification.deleteMany({ where: { userId } });
  await tx.notificationPreference.deleteMany({ where: { userId } });
  await tx.pushSubscription.deleteMany({ where: { userId } });
  await tx.pushPreference.deleteMany({ where: { userId } });
  await tx.savedReport.deleteMany({ where: { userId } });
  await tx.reportFollower.deleteMany({ where: { userId } });
}
