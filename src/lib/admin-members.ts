import { schools, users } from '../db/schema.ts';
import { normalizeEmail } from '../../lib/ridemate-rules.ts';
import type {
  AccountApprovalStatus,
  AdminMemberItem,
  DriverApprovalStatus,
} from '../../components/types';

export function serializeAdminMemberRow(
  userRow: typeof users.$inferSelect,
  schoolRow: typeof schools.$inferSelect | null | undefined,
  adminEmails: string[]
): AdminMemberItem {
  const isAdmin =
    userRow.role === 'admin' ||
    adminEmails.includes(normalizeEmail(userRow.schoolEmail));
  return {
    id: userRow.id,
    firstName: userRow.firstName,
    lastName: userRow.lastName || '',
    schoolEmail: userRow.schoolEmail,
    schoolId: userRow.schoolId,
    schoolName: schoolRow?.name ?? null,
    role: isAdmin ? 'admin' : 'student',
    commuteRole:
      (userRow.commuteRole as AdminMemberItem['commuteRole']) || 'both',
    emailVerified: userRow.emailVerified,
    accountApprovalStatus: isAdmin
      ? 'approved'
      : ((userRow.accountApprovalStatus as AccountApprovalStatus) || 'approved'),
    driverApprovalStatus: isAdmin
      ? 'approved'
      : ((userRow.driverApprovalStatus as DriverApprovalStatus) || 'approved'),
    approvalReviewedAt: userRow.approvalReviewedAt
      ? userRow.approvalReviewedAt.toISOString()
      : null,
    approvalNote: userRow.approvalNote || '',
    vehicleModel: userRow.vehicleModel || '',
    vehicleColor: userRow.vehicleColor || '',
    createdAt: userRow.createdAt.toISOString(),
  };
}
