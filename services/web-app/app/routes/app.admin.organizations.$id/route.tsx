import { RETIRED_ASSIGNMENT_TYPE_WHERE } from '~/utils/assignment-type-access.server';
import {
  type ActionFunctionArgs,
  data as dataResponse,
  Link,
  type LoaderFunctionArgs,
  redirect,
} from 'react-router';
import { useLoaderData, useFetcher } from 'react-router';
import { GeneralErrorBoundary } from '~/components/error-boundary';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { prisma } from '~/utils/db.server';
import { requireMembership } from '~/utils/auth.server';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/components/ui/table';
import {
  ChevronLeft,
  Download,
  Settings,
  UserPlus,
  TrashIcon,
} from 'lucide-react';
import { ConfirmationDialog } from '~/components/confirmation-dialog';
import { Badge } from '~/components/ui/badge';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '~/components/ui/sheet';
import { Label } from '~/components/ui/label';
import { Input } from '~/components/ui/input';
import { Textarea } from '~/components/ui/textarea';
import React from 'react';
import { sendEmail } from '~/utils/email.server';
import * as E from '@react-email/components';
import { requireAdmin, requireSuperAdmin } from '~/utils/auth.server';
import { generateTOTP } from '~/utils/totp.server';
import { getDomainUrl } from '~/utils/misc';
import { Prisma } from '@app/prisma';
import { normalizeEmail } from '~/utils/normalize-email';
import { listAdminOwnerInvitations } from '~/domain/organizations/owner-invitations.server';
import {
  cancelOrganizationDeletion,
  deleteOrganizationData,
  scheduleOrganizationDeletion,
} from '~/domain/organizations/data-lifecycle.server';

export async function loader({ request, params }: LoaderFunctionArgs) {
  const currentUser = await requireAdmin(request);
  const profile = await requireMembership(request, currentUser.id);

  const [
    organization,
    invitations,
    totalOrganizations,
    assignmentTypes,
    viewer,
    deletionSchedule,
  ] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: params.id },
        include: {
          memberships: {
            where: { isOrgOwner: true },
            include: { user: { select: { name: true, email: true } } },
          },
          assignmentTypeAssignments: {
            include: {
              assignmentType: {
                select: { id: true, title: true, description: true },
              },
            },
            orderBy: { assignmentType: { position: 'asc' } },
          },
        },
      }),
      listAdminOwnerInvitations(prisma, params.id),
      prisma.organization.count(),
      prisma.assignmentType.findMany({
        where: { archivedAt: null, ...RETIRED_ASSIGNMENT_TYPE_WHERE },
        select: { id: true, title: true, description: true },
        orderBy: { position: 'asc' },
      }),
      prisma.user.findUnique({
        where: { id: currentUser.id },
        select: { isSuperAdmin: true },
      }),
      prisma.organizationDeletionSchedule.findUnique({
        where: { organizationId: params.id },
      }),
    ]);

  if (!organization) {
    throw new Response('Not Found', { status: 404 });
  }

  // Check if current user is assigned to this organization
  const isUserAssignedToOrg = profile?.organization?.id === params.id;
  // Check if this is the only organization
  const isOnlyOrganization = totalOrganizations <= 1;

  return dataResponse({
    organization,
    invitations,
    assignmentTypes,
    canDelete: !isUserAssignedToOrg && !isOnlyOrganization,
    isSuperAdmin: Boolean(viewer?.isSuperAdmin),
    deletionSchedule:
      deletionSchedule?.status === 'PENDING'
        ? {
            scheduledFor: deletionSchedule.scheduledFor.toISOString(),
            requestedByEmail: deletionSchedule.requestedByEmail,
          }
        : null,
  });
}

export async function action({ request, params }: ActionFunctionArgs) {
  const currentAdmin = await requireAdmin(request);
  const userId = currentAdmin.id;
  const formData = await request.formData();
  const intent = formData.get('intent');
  const profile = await requireMembership(request, userId);
  const organizationId = params.id;
  if (!organizationId) {
    throw new Response('Not Found', { status: 404 });
  }

  if (
    intent === 'deleteOrganization' ||
    intent === 'confirmOrganizationDeletion'
  ) {
    const actor = await requireSuperAdmin(request);
    try {
      await deleteOrganizationData({
        organizationId,
        actor: { id: actor.id, email: actor.email },
        confirmation: formData.get('confirmation')?.toString() ?? '',
        actorMembershipOrganizationId: profile?.organization.id ?? null,
      });
    } catch (error) {
      if (error instanceof Error) {
        return dataResponse({ error: error.message }, { status: 400 });
      }
      throw error;
    }

    return redirect('/app/admin/organizations');
  }

  if (intent === 'scheduleOrganizationDeletion') {
    const actor = await requireSuperAdmin(request);
    const scheduledForValue = formData.get('scheduledFor')?.toString() ?? '';
    try {
      await scheduleOrganizationDeletion({
        organizationId,
        actor: { id: actor.id, email: actor.email },
        confirmation: formData.get('confirmation')?.toString() ?? '',
        scheduledFor: new Date(scheduledForValue),
        actorMembershipOrganizationId: profile?.organization.id ?? null,
      });
    } catch (error) {
      if (error instanceof Error) {
        return dataResponse({ error: error.message }, { status: 400 });
      }
      throw error;
    }
    return dataResponse({ status: 'success' });
  }

  if (intent === 'cancelOrganizationDeletion') {
    const actor = await requireSuperAdmin(request);
    try {
      await cancelOrganizationDeletion({
        organizationId,
        actor: { id: actor.id, email: actor.email },
      });
    } catch (error) {
      if (error instanceof Error) {
        return dataResponse({ error: error.message }, { status: 400 });
      }
      throw error;
    }
    return dataResponse({ status: 'success' });
  }

  if (intent === 'update') {
    const name = formData.get('name')?.toString();
    const numOfStudentSeats = parseInt(
      formData.get('numOfStudentSeats')?.toString() || '10'
    );
    const numOfTeacherSeats = parseInt(
      formData.get('numOfTeacherSeats')?.toString() || '10'
    );
    const accessExpiresAt = formData.get('accessExpiresAt')?.toString();
    const reporterEnabled = formData.get('reporterEnabled') === 'true';
    const classInsightsEnabled =
      formData.get('classInsightsEnabled') === 'true';
    const writingPracticeEnabled =
      formData.get('writingPracticeEnabled') === 'true';
    const submissionActivityEnabled =
      formData.get('submissionActivityEnabled') === 'true';
    const revisionFlowEnabled =
      formData.get('revisionFlowEnabled') === 'true';
    const assignmentTypeIds = Array.from(
      new Set(
        formData
          .getAll('assignmentTypeIds')
          .map((value) => value.toString())
          .filter(Boolean)
      )
    );
    if (!name) {
      throw new Response('Name is required', { status: 400 });
    }

    if (assignmentTypeIds.length > 0) {
      const validAssignmentTypes = await prisma.assignmentType.findMany({
        where: {
          id: { in: assignmentTypeIds },
          archivedAt: null,
          ...RETIRED_ASSIGNMENT_TYPE_WHERE,
        },
        select: { id: true },
      });
      if (validAssignmentTypes.length !== assignmentTypeIds.length) {
        throw new Response('Assignment type not found', { status: 404 });
      }
    }

    await prisma.$transaction([
      prisma.organization.update({
        where: { id: params.id },
        data: {
          name,
          numOfStudentSeats,
          numOfTeacherSeats,
          accessExpiresAt: accessExpiresAt ? new Date(accessExpiresAt) : null,
          reporterEnabled,
          classInsightsEnabled,
          writingPracticeEnabled,
          submissionActivityEnabled,
          revisionFlowEnabled,
        },
      }),
      prisma.organizationAssignmentType.deleteMany({
        where: { organizationId: params.id },
      }),
      ...(assignmentTypeIds.length > 0
        ? [
            prisma.organizationAssignmentType.createMany({
              data: assignmentTypeIds.map((assignmentTypeId) => ({
                organizationId: params.id!,
                assignmentTypeId,
              })),
              skipDuplicates: true,
            }),
          ]
        : []),
    ]);

    return dataResponse({ status: 'success' });
  }

  if (intent === 'invite-owners') {
    const emails = formData.get('emails')?.toString().trim();
    if (!emails) {
      return dataResponse({ error: 'Emails are required' }, { status: 400 });
    }

    const emailList = Array.from(
      new Set(
        emails
          .split(/[,\n]/)
          .map((email: string) => normalizeEmail(email))
          .filter((email: string) => email && email.includes('@'))
      )
    );

    if (emailList.length === 0) {
      return dataResponse(
        { error: 'No valid emails provided' },
        { status: 400 }
      );
    }

    const organization = await prisma.organization.findUnique({
      where: { id: params.id },
      select: { name: true },
    });

    let successCount = 0;
    for (const email of emailList) {
      try {
        // Check for existing verification and delete if found
        const existingInvitation = await prisma.invitation.findFirst({
          where: {
            target: { equals: email, mode: 'insensitive' },
            type: 'onboard-owner',
            metadata: JSON.stringify({ organizationId: params.id }),
          },
        });

        if (existingInvitation) {
          await prisma.invitation.delete({
            where: { id: existingInvitation.id },
          });
        }

        const { otp, ...verificationConfig } = await generateTOTP({
          algorithm: 'SHA-256',
          charSet: 'ABCDEFGHIJKLMNPQRSTUVWXYZ123456789', // Leaving off 0 and O on purpose to avoid confusing users.
          period: 3 * 24 * 60 * 60,
        });

        const type = 'onboard-owner';
        const target = email;
        const verifyUrl = new URL(`${getDomainUrl(request)}/auth/inv/verify`);
        verifyUrl.searchParams.set('type', type);
        verifyUrl.searchParams.set('target', target);
        verifyUrl.searchParams.set('code', otp);

        const verificationData: Prisma.InvitationCreateInput = {
          type,
          target,
          ...verificationConfig,
          expiresAt: new Date(Date.now() + verificationConfig.period * 1000),
          metadata: JSON.stringify({ organizationId: params.id }),
        };

        await prisma.invitation.create({ data: verificationData });

        await sendEmail({
          to: email,
          subject: "You're invited to join your organization on Yawp!",
          react: (
            <OrganizationInviteEmail
              verifyUrl={verifyUrl.toString()}
              organizationName={organization?.name ?? 'your organization'}
              userType="owner"
            />
          ),
        });

        successCount++;
      } catch (error) {
        console.error(`Failed to send invitation to ${email}:`, error);
      }
    }

    return dataResponse({
      success: true,
      message: `Invitations sent to ${successCount} owners`,
      invited: successCount,
    });
  }

  return dataResponse({ status: 'error' });
}

function OrganizationInviteEmail({
  verifyUrl,
  userType,
  organizationName,
}: {
  verifyUrl: string;
  userType: 'teacher' | 'student' | 'owner';
  organizationName: string;
}) {
  return (
    <E.Html lang="en" dir="ltr">
      <E.Container>
        <h1>
          <E.Text>Welcome to Yawp!</E.Text>
        </h1>
        <p>
          <E.Text>
            You've been invited to join {organizationName} as{' '}
            {userType === 'owner' ? 'an owner' : `a ${userType}`} on Yawp!
          </E.Text>
        </p>
        <p>
          <E.Text>Click the link to get started:</E.Text>
        </p>
        <E.Link href={verifyUrl}>{verifyUrl}</E.Link>
        <p>
          <E.Text>
            This invitation will expire in 3 days for security reasons.
          </E.Text>
        </p>
      </E.Container>
    </E.Html>
  );
}

export default function OrganizationRoute() {
  const {
    organization,
    invitations,
    assignmentTypes,
    canDelete,
    isSuperAdmin,
    deletionSchedule,
  } = useLoaderData<typeof loader>();
  const fetcher = useFetcher();
  const inviteFetcher = useFetcher();
  const privacyFetcher = useFetcher();
  const [isEditSheetOpen, setIsEditSheetOpen] = React.useState(false);
  const [isInviteSheetOpen, setIsInviteSheetOpen] = React.useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = React.useState('');
  const [scheduleConfirmation, setScheduleConfirmation] = React.useState('');
  const [scheduledFor, setScheduledFor] = React.useState('');

  const owners = organization.memberships.filter(
    (membership) => membership.isOrgOwner
  );
  const assignedAssignmentTypeIds = new Set(
    organization.assignmentTypeAssignments.map(
      (assignment) => assignment.assignmentType.id
    )
  );

  React.useEffect(() => {
    if (fetcher.data?.status === 'success') {
      setIsEditSheetOpen(false);
    }
  }, [fetcher.data]);

  React.useEffect(() => {
    if (inviteFetcher.data?.success) {
      setIsInviteSheetOpen(false);
    }
  }, [inviteFetcher.data]);

  React.useEffect(() => {
    if (privacyFetcher.data?.status === 'success' && !deletionSchedule) {
      setScheduledFor('');
      setScheduleConfirmation('');
    }
  }, [privacyFetcher.data, deletionSchedule]);

  return (
    <div className="grid gap-4 p-3 md:p-5">
      <div className="flex justify-between">
        <Button variant="ghost" asChild>
          <Link to="/app/admin/organizations">
            <ChevronLeft size={18} />
            All organizations
          </Link>
        </Button>
        <div className="flex gap-2">
          <Button onClick={() => setIsInviteSheetOpen(true)}>
            <UserPlus className="mr-2 h-4 w-4" />
            Invite Owner
          </Button>
          <Sheet open={isEditSheetOpen} onOpenChange={setIsEditSheetOpen}>
            <SheetTrigger asChild>
              <Button variant="outline">
                <Settings className="mr-2 h-4 w-4" />
                Edit Organization
              </Button>
            </SheetTrigger>
            <SheetContent className="w-full overflow-x-hidden sm:max-w-md">
              <SheetHeader>
                <SheetTitle>Edit Organization</SheetTitle>
              </SheetHeader>
              <fetcher.Form method="post" className="mt-4 space-y-5">
                <input type="hidden" name="intent" value="update" />
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Name</Label>
                    <Input
                      id="name"
                      name="name"
                      defaultValue={organization.name}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label htmlFor="numOfStudentSeats">Student Seats</Label>
                      <Input
                        id="numOfStudentSeats"
                        name="numOfStudentSeats"
                        type="number"
                        defaultValue={organization.numOfStudentSeats}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="numOfTeacherSeats">Teacher Seats</Label>
                      <Input
                        id="numOfTeacherSeats"
                        name="numOfTeacherSeats"
                        type="number"
                        defaultValue={organization.numOfTeacherSeats}
                        required
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="accessExpiresAt">Access Expires At</Label>
                    <Input
                      id="accessExpiresAt"
                      name="accessExpiresAt"
                      type="datetime-local"
                      defaultValue={organization.accessExpiresAt
                        ?.toISOString()
                        .slice(0, 16)}
                    />
                  </div>
                </div>

                <div
                  className="border-t pt-5"
                  data-testid="organization-ai-feature-manager"
                >
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold">
                      Production pilot features
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Roll out pilot features independently by organization.
                    </p>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <label className="flex min-h-12 items-start gap-3 rounded-md border bg-background px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        name="classInsightsEnabled"
                        value="true"
                        defaultChecked={organization.classInsightsEnabled}
                        className="mt-1 h-4 w-4"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium">Class Summary</span>
                        <span className="block text-xs text-muted-foreground">
                          Enables assignment-level AI class summaries.
                        </span>
                      </span>
                    </label>
                    <label className="flex min-h-12 items-start gap-3 rounded-md border bg-background px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        name="reporterEnabled"
                        value="true"
                        defaultChecked={organization.reporterEnabled}
                        className="mt-1 h-4 w-4"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium">Yawp Reporter</span>
                        <span className="block text-xs text-muted-foreground">
                          Retired: Reporter is always on for all organizations.
                          This toggle is kept for historical data only.
                        </span>
                      </span>
                    </label>
                    <label className="flex min-h-12 items-start gap-3 rounded-md border bg-background px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        name="writingPracticeEnabled"
                        value="true"
                        defaultChecked={organization.writingPracticeEnabled}
                        className="mt-1 h-4 w-4"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium">
                          Writing Practice
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          Retired: Writing Practice is always on for all organizations.
                          This toggle is kept for historical data only.
                        </span>
                      </span>
                    </label>
                    <label className="flex min-h-12 items-start gap-3 rounded-md border bg-background px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        name="submissionActivityEnabled"
                        value="true"
                        defaultChecked={organization.submissionActivityEnabled}
                        className="mt-1 h-4 w-4"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium">
                          Released grade activity
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          Enables released-grade editing and staff-only
                          submission activity history.
                        </span>
                      </span>
                    </label>
                    <label className="flex min-h-12 items-start gap-3 rounded-md border bg-background px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        name="revisionFlowEnabled"
                        value="true"
                        defaultChecked={organization.revisionFlowEnabled}
                        className="mt-1 h-4 w-4"
                      />
                      <span className="min-w-0">
                        <span className="block font-medium">
                          Student revision flow
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          Sends "Revise Essay" to the split-screen revision
                          page. Off keeps the current draft editor.
                        </span>
                      </span>
                    </label>
                  </div>
                </div>

                <div
                  className="min-w-0 border-t pt-5"
                  data-testid="organization-assignment-types-manager"
                >
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold">Assignment Types</h3>
                    <p className="text-sm text-muted-foreground">
                      Select the assignment types teachers in this organization
                      can see and use.
                    </p>
                  </div>
                  {assignmentTypes.length === 0 ? (
                    <div className="mt-3 rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                      No assignment types exist yet.
                    </div>
                  ) : (
                    <div className="mt-3 grid min-w-0 gap-2">
                      {assignmentTypes.map((assignmentType) => (
                        <label
                          key={assignmentType.id}
                          className="flex min-h-12 min-w-0 items-start gap-3 rounded-md border bg-background px-3 py-2 text-sm"
                        >
                          <input
                            type="checkbox"
                            name="assignmentTypeIds"
                            value={assignmentType.id}
                            defaultChecked={assignedAssignmentTypeIds.has(
                              assignmentType.id
                            )}
                            className="mt-1 h-4 w-4 shrink-0"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block break-words font-medium">
                              {assignmentType.title}
                            </span>
                            {assignmentType.description ? (
                              <span className="block break-words text-xs text-muted-foreground">
                                {assignmentType.description}
                              </span>
                            ) : null}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={fetcher.state !== 'idle'}
                >
                  {fetcher.state !== 'idle' ? 'Saving...' : 'Save Changes'}
                </Button>
              </fetcher.Form>
            </SheetContent>
          </Sheet>
          {isSuperAdmin ? (
            <ConfirmationDialog
              variant="destructive"
              title="Delete Organization"
              description={
                !canDelete
                  ? "This organization cannot be deleted because either you are assigned to it or it's the only organization in the system."
                  : `Type ${organization.name} to confirm. This permanently removes the organization and all its data.`
              }
              confirmText={canDelete ? 'Delete Organization' : 'Cannot Delete'}
              cancelText="Cancel"
              onConfirm={() => {
                if (canDelete && deleteConfirmation === organization.name) {
                  fetcher.submit(
                    {
                      intent: 'confirmOrganizationDeletion',
                      confirmation: deleteConfirmation,
                    },
                    { method: 'post' }
                  );
                }
              }}
              onCancel={() => {
                setDeleteConfirmation('');
              }}
            >
              <Button
                variant="destructive-outline"
                size="icon"
                disabled={!canDelete}
                title={
                  !canDelete
                    ? "Cannot delete: you are assigned to this organization or it's the only organization"
                    : 'Delete organization'
                }
              >
                <TrashIcon className="h-4 w-4" />
              </Button>
            </ConfirmationDialog>
          ) : null}
        </div>
      </div>

      {/* Invite Owner Sheet */}
      <Sheet open={isInviteSheetOpen} onOpenChange={setIsInviteSheetOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Invite Owners</SheetTitle>
          </SheetHeader>
          <inviteFetcher.Form method="post" className="mt-4 space-y-4">
            <input type="hidden" name="intent" value="invite-owners" />
            <div className="space-y-2">
              <Label htmlFor="emails">
                Email addresses (comma or line separated)
              </Label>
              <Textarea
                id="emails"
                name="emails"
                placeholder="owner1@example.com, owner2@example.com"
                rows={4}
                required
              />
            </div>
            {inviteFetcher.data?.error && (
              <div className="text-sm text-red-600">
                {inviteFetcher.data.error}
              </div>
            )}
            {inviteFetcher.data?.success && (
              <div className="text-sm text-green-600">
                {inviteFetcher.data.message}
              </div>
            )}
            <Button
              type="submit"
              className="w-full"
              disabled={inviteFetcher.state !== 'idle'}
            >
              {inviteFetcher.state !== 'idle'
                ? 'Sending...'
                : 'Send Invitations'}
            </Button>
          </inviteFetcher.Form>
        </SheetContent>
      </Sheet>

      {isSuperAdmin ? (
        <Card className="bg-muted" data-testid="organization-privacy-panel">
          <CardHeader>
            <CardTitle>Organization data export and deletion</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Super admins can export this organization&apos;s classroom records
              or delete them. Type the organization name to confirm deletion.
              Exports and deletions are written to the organization data audit
              log.
            </p>
            <Button variant="outline" asChild>
              <a href={`/app/admin/organizations/${organization.id}/export`}>
                <Download className="mr-2 h-4 w-4" />
                Export organization data
              </a>
            </Button>
            {deletionSchedule ? (
              <div className="rounded-md border bg-background p-3 text-sm">
                <p>
                  Deletion is scheduled for{' '}
                  {new Date(deletionSchedule.scheduledFor).toLocaleString()} by{' '}
                  {deletionSchedule.requestedByEmail}.
                </p>
                <Button
                  className="mt-3"
                  variant="outline"
                  onClick={() =>
                    privacyFetcher.submit(
                      { intent: 'cancelOrganizationDeletion' },
                      { method: 'post' }
                    )
                  }
                >
                  Cancel scheduled deletion
                </Button>
              </div>
            ) : (
              <privacyFetcher.Form method="post" className="space-y-3">
                <input
                  type="hidden"
                  name="intent"
                  value="scheduleOrganizationDeletion"
                />
                <div className="space-y-2">
                  <Label htmlFor="scheduledFor">Schedule deletion for</Label>
                  <Input
                    id="scheduledFor"
                    name="scheduledFor"
                    type="datetime-local"
                    value={scheduledFor}
                    onChange={(event) => setScheduledFor(event.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="scheduleConfirmation">
                    Type {organization.name} to confirm
                  </Label>
                  <Input
                    id="scheduleConfirmation"
                    name="confirmation"
                    value={scheduleConfirmation}
                    onChange={(event) =>
                      setScheduleConfirmation(event.target.value)
                    }
                    required
                  />
                </div>
                <Button
                  type="submit"
                  variant="destructive-outline"
                  disabled={
                    privacyFetcher.state !== 'idle' ||
                    scheduleConfirmation !== organization.name
                  }
                >
                  Schedule deletion
                </Button>
              </privacyFetcher.Form>
            )}
            <div className="space-y-2">
              <Label htmlFor="deleteConfirmation">
                Type {organization.name} to delete now
              </Label>
              <Input
                id="deleteConfirmation"
                value={deleteConfirmation}
                onChange={(event) => setDeleteConfirmation(event.target.value)}
              />
              <Button
                variant="destructive"
                disabled={
                  !canDelete || deleteConfirmation !== organization.name
                }
                onClick={() =>
                  fetcher.submit(
                    {
                      intent: 'confirmOrganizationDeletion',
                      confirmation: deleteConfirmation,
                    },
                    { method: 'post' }
                  )
                }
              >
                Delete organization data now
              </Button>
            </div>
            {privacyFetcher.data?.error ? (
              <p className="text-sm text-red-600">{privacyFetcher.data.error}</p>
            ) : null}
            {fetcher.data?.error ? (
              <p className="text-sm text-red-600">{fetcher.data.error}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="bg-muted">
          <CardHeader>
            <CardTitle>Organization Details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-sm font-medium text-muted-foreground">
                  Name
                </dt>
                <dd className="text-base font-medium">{organization.name}</dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-muted-foreground">
                  Created At
                </dt>
                <dd className="text-base">
                  {new Date(organization.createdAt).toLocaleDateString()}
                </dd>
              </div>
              {organization.accessExpiresAt && (
                <div>
                  <dt className="text-sm font-medium text-muted-foreground">
                    Access Expires
                  </dt>
                  <dd className="text-base">
                    {new Date(
                      organization.accessExpiresAt
                    ).toLocaleDateString()}
                  </dd>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>

        <Card className="bg-muted">
          <CardHeader>
            <CardTitle>Owners</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{owners.length}</div>
            <p className="text-sm text-muted-foreground">Owners enrolled</p>
          </CardContent>
        </Card>

        <Card className="bg-muted">
          <CardHeader>
            <CardTitle>Pending Invitations</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{invitations.length}</div>
            <p className="text-sm text-muted-foreground">Pending invitations</p>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-muted">
        <CardHeader>
          <CardTitle>Organization Owners</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Joined</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {owners.length > 0 ? (
                owners.map((profile) => (
                  <TableRow key={profile.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span>{profile.user.name}</span>
                        <Badge variant="secondary">Owner</Badge>
                      </div>
                    </TableCell>
                    <TableCell>{profile.user.email}</TableCell>
                    <TableCell>
                      {new Date(profile.createdAt).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={3}
                    className="text-center text-muted-foreground"
                  >
                    No owners found. Use the "Invite Owner" button to invite new
                    owners.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

export function ErrorBoundary() {
  return <GeneralErrorBoundary />;
}
