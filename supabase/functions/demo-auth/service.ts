export const DEFAULT_DEMO_USER_EMAIL = 'demo@everyshift.co.kr';
export const DEFAULT_DEMO_ORGANIZATION_ID = '00000000-0000-0000-0000-0000000000d0';
export const DEFAULT_DEMO_ORGANIZATION_NAME = '종합병원 · 내과계 병동 [MAIN]';
export const DEFAULT_DEMO_SCHEDULE_KEY = 'sch_de0020260501';

export type DemoAuthErrorCode =
  | 'METHOD_NOT_ALLOWED'
  | 'RATE_LIMITED'
  | 'DEMO_NOT_CONFIGURED'
  | 'SESSION_ISSUE_FAILED'
  | 'INTERNAL_ERROR';

export class DemoAuthServiceError extends Error {
  code: DemoAuthErrorCode;
  status: number;

  constructor(code: DemoAuthErrorCode, message: string, status: number) {
    super(message);
    this.name = 'DemoAuthServiceError';
    this.code = code;
    this.status = status;
  }
}

export interface DemoAuthUserRecord {
  id: string;
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
  user_metadata?: Record<string, unknown> | null;
}

export interface DemoAuthServiceClient {
  auth: {
    admin: {
      generateLink(params: {
        type: 'magiclink';
        email: string;
      }): Promise<{
        data: {
          properties: { hashed_token?: string | null } | null;
          user: DemoAuthUserRecord | null;
        } | null;
        error: { message: string } | null;
      }>;
      createUser(params: {
        email: string;
        email_confirm: boolean;
        app_metadata: Record<string, unknown>;
        user_metadata: Record<string, unknown>;
      }): Promise<{
        data: { user: DemoAuthUserRecord | null } | null;
        error: { message: string } | null;
      }>;
      updateUserById(
        uid: string,
        attributes: {
          app_metadata?: Record<string, unknown>;
          user_metadata?: Record<string, unknown>;
        }
      ): Promise<{
        data: { user: DemoAuthUserRecord | null } | null;
        error: { message: string } | null;
      }>;
    };
  };
  from(table: string): {
    upsert(
      values: Record<string, unknown>,
      options?: { onConflict?: string }
    ): Promise<{ error: { message: string } | null }>;
    select(columns: string): {
      eq(column: string, value: string): {
        eq(column: string, value: string): {
          limit(count: number): {
            maybeSingle(): Promise<{
              data: Record<string, unknown> | null;
              error: { message: string } | null;
            }>;
          };
        };
      };
    };
    insert(values: Record<string, unknown>): Promise<{ error: { message: string } | null }>;
    update(values: Record<string, unknown>): {
      eq(column: string, value: string): Promise<{ error: { message: string } | null }>;
    };
  };
}

export interface DemoAuthAnonClient {
  auth: {
    verifyOtp(params: {
      token_hash: string;
      type: 'magiclink';
    }): Promise<{
      data: {
        session: {
          access_token: string;
          refresh_token: string;
          expires_in?: number;
        } | null;
      } | null;
      error: { message: string } | null;
    }>;
  };
}

export interface DemoSessionConfig {
  demoEmail?: string;
  demoOrganizationId?: string;
  demoOrganizationName?: string;
  defaultScheduleKey?: string;
}

export interface DemoSessionPayload {
  accessToken: string;
  refreshToken: string;
  expiresIn: number | null;
  organizationId: string;
  organizationName?: string;
  defaultScheduleKey: string;
}

const provisionedDemoUserIds = new Set<string>();

export function resetProvisionedDemoCache(): void {
  provisionedDemoUserIds.clear();
}

async function ensureDemoMembershipAndProfile(
  serviceClient: DemoAuthServiceClient,
  userId: string,
  organizationId: string
): Promise<void> {
  if (provisionedDemoUserIds.has(`${userId}:${organizationId}`)) {
    return;
  }

  const nowIso = new Date().toISOString();

  const [{ error: profileError }, { data: existingMembership, error: selectError }] =
    await Promise.all([
      serviceClient.from('profiles').upsert(
        {
          id: userId,
          global_role: 'user',
          account_status: 'active',
          organization_id: organizationId,
          role: null,
          status: 'active',
          display_name: '샘플 병동 체험',
          updated_at: nowIso,
        },
        { onConflict: 'id' }
      ),
      serviceClient
        .from('organization_memberships')
        .select('id, role, status')
        .eq('user_id', userId)
        .eq('organization_id', organizationId)
        .limit(1)
        .maybeSingle(),
    ]);

  if (profileError) {
    throw new DemoAuthServiceError(
      'INTERNAL_ERROR',
      `Failed to provision demo profile: ${profileError.message}`,
      500
    );
  }

  if (selectError) {
    throw new DemoAuthServiceError(
      'INTERNAL_ERROR',
      `Failed to verify demo membership: ${selectError.message}`,
      500
    );
  }

  if (!existingMembership) {
    const { error: insertError } = await serviceClient.from('organization_memberships').insert({
      user_id: userId,
      organization_id: organizationId,
      role: 'user',
      status: 'approved',
      approved_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    });

    if (insertError) {
      throw new DemoAuthServiceError(
        'INTERNAL_ERROR',
        `Failed to create demo membership: ${insertError.message}`,
        500
      );
    }
  } else if (existingMembership.role !== 'user' || existingMembership.status !== 'approved') {
    const membershipId = String(existingMembership.id ?? '');
    if (membershipId) {
      const { error: updateError } = await serviceClient
        .from('organization_memberships')
        .update({
          role: 'user',
          status: 'approved',
          approved_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', membershipId);

      if (updateError) {
        throw new DemoAuthServiceError(
          'INTERNAL_ERROR',
          `Failed to lock demo membership to read-only user role: ${updateError.message}`,
          500
        );
      }
    }
  }

  provisionedDemoUserIds.add(`${userId}:${organizationId}`);
}

export async function issueDemoSession(
  serviceClient: DemoAuthServiceClient,
  anonClient: DemoAuthAnonClient,
  config: DemoSessionConfig = {}
): Promise<DemoSessionPayload> {
  const demoEmail = (config.demoEmail ?? DEFAULT_DEMO_USER_EMAIL).trim().toLowerCase();
  const organizationId = (config.demoOrganizationId ?? DEFAULT_DEMO_ORGANIZATION_ID).trim();
  const organizationName =
    (config.demoOrganizationName ?? DEFAULT_DEMO_ORGANIZATION_NAME).trim() ||
    DEFAULT_DEMO_ORGANIZATION_NAME;
  const defaultScheduleKey = (config.defaultScheduleKey ?? DEFAULT_DEMO_SCHEDULE_KEY).trim();

  const desiredAppMetadata = {
    is_demo: true,
    demo_organization_id: organizationId,
  };

  let linkResult = await serviceClient.auth.admin.generateLink({
    type: 'magiclink',
    email: demoEmail,
  });

  if (linkResult.error || !linkResult.data?.user) {
    const createResult = await serviceClient.auth.admin.createUser({
      email: demoEmail,
      email_confirm: true,
      app_metadata: desiredAppMetadata,
      user_metadata: {
        display_name: '샘플 병동 체험',
      },
    });

    if (createResult.error || !createResult.data?.user) {
      throw new DemoAuthServiceError(
        'DEMO_NOT_CONFIGURED',
        createResult.error?.message ?? 'Unable to initialize demo account',
        500
      );
    }

    linkResult = await serviceClient.auth.admin.generateLink({
      type: 'magiclink',
      email: demoEmail,
    });
  }

  const demoUser = linkResult.data?.user ?? null;
  let hashedToken = linkResult.data?.properties?.hashed_token ?? null;

  if (linkResult.error || !demoUser || !hashedToken) {
    throw new DemoAuthServiceError(
      'SESSION_ISSUE_FAILED',
      linkResult.error?.message ?? 'Failed to generate demo login token',
      500
    );
  }

  const currentAppMeta = demoUser.app_metadata ?? {};
  if (
    currentAppMeta.is_demo !== true ||
    currentAppMeta.demo_organization_id !== organizationId
  ) {
    const updateResult = await serviceClient.auth.admin.updateUserById(demoUser.id, {
      app_metadata: {
        ...currentAppMeta,
        ...desiredAppMetadata,
      },
    });

    if (updateResult.error) {
      throw new DemoAuthServiceError(
        'INTERNAL_ERROR',
        `Failed to sync demo claims: ${updateResult.error.message}`,
        500
      );
    }

    const refreshedLink = await serviceClient.auth.admin.generateLink({
      type: 'magiclink',
      email: demoEmail,
    });
    hashedToken = refreshedLink.data?.properties?.hashed_token ?? hashedToken;
  }

  const [, verifyResult] = await Promise.all([
    ensureDemoMembershipAndProfile(serviceClient, demoUser.id, organizationId),
    anonClient.auth.verifyOtp({
      token_hash: hashedToken,
      type: 'magiclink',
    }),
  ]);

  const session = verifyResult.data?.session ?? null;
  if (verifyResult.error || !session?.access_token || !session?.refresh_token) {
    throw new DemoAuthServiceError(
      'SESSION_ISSUE_FAILED',
      verifyResult.error?.message ?? 'Failed to exchange demo session token',
      500
    );
  }

  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresIn: typeof session.expires_in === 'number' ? session.expires_in : null,
    organizationId,
    organizationName,
    defaultScheduleKey,
  };
}
