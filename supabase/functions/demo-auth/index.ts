import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  DEFAULT_DEMO_ORGANIZATION_ID,
  DEFAULT_DEMO_ORGANIZATION_NAME,
  DEFAULT_DEMO_SCHEDULE_KEY,
  DEFAULT_DEMO_USER_EMAIL,
  DemoAuthServiceError,
  issueDemoSession,
  type DemoAuthAnonClient,
  type DemoAuthServiceClient,
} from './service.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
};

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const requestLogByClient = new Map<string, number[]>();

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function getClientKey(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for')?.trim();
  if (forwardedFor) {
    return forwardedFor.split(',')[0]?.trim() || 'unknown';
  }

  return 'unknown';
}

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const existing = requestLogByClient.get(clientKey) ?? [];
  const activeWindow = existing.filter((timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS);

  if (activeWindow.length >= RATE_LIMIT_MAX_REQUESTS) {
    requestLogByClient.set(clientKey, activeWindow);
    return true;
  }

  activeWindow.push(now);
  requestLogByClient.set(clientKey, activeWindow);
  return false;
}

let cachedClients:
  | {
      cacheKey: string;
      serviceClient: DemoAuthServiceClient;
      anonClient: DemoAuthAnonClient;
    }
  | null = null;

function createClients(): {
  serviceClient: DemoAuthServiceClient;
  anonClient: DemoAuthAnonClient;
} {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim();
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  const anonKey = (
    Deno.env.get('SB_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY')
  )?.trim();

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    throw new DemoAuthServiceError(
      'INTERNAL_ERROR',
      'Missing Supabase runtime configuration for demo-auth',
      500
    );
  }

  const cacheKey = `${supabaseUrl}|${serviceRoleKey}|${anonKey}`;
  if (cachedClients && cachedClients.cacheKey === cacheKey) {
    return {
      serviceClient: cachedClients.serviceClient,
      anonClient: cachedClients.anonClient,
    };
  }

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }) as unknown as DemoAuthServiceClient;

  const anonClient = createClient(supabaseUrl, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }) as unknown as DemoAuthAnonClient;

  cachedClients = { cacheKey, serviceClient, anonClient };
  return { serviceClient, anonClient };
}

export async function handleDemoAuthRequest(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: CORS_HEADERS,
    });
  }

  if (request.method === 'HEAD') {
    return new Response(null, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'no-store',
      },
    });
  }

  if (request.method === 'GET') {
    return jsonResponse(200, {
      ok: true,
      warm: true,
    });
  }

  if (request.method !== 'POST') {
    return jsonResponse(405, {
      success: false,
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: 'Only POST is supported.',
      },
    });
  }

  const clientKey = getClientKey(request);
  if (isRateLimited(clientKey)) {
    return jsonResponse(429, {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: '데모 접속 요청이 일시적으로 많습니다. 잠시 후 다시 시도해주세요.',
      },
    });
  }

  try {
    const { serviceClient, anonClient } = createClients();
    const sessionPayload = await issueDemoSession(serviceClient, anonClient, {
      demoEmail: Deno.env.get('DEMO_USER_EMAIL') ?? DEFAULT_DEMO_USER_EMAIL,
      demoOrganizationId: Deno.env.get('DEMO_ORGANIZATION_ID') ?? DEFAULT_DEMO_ORGANIZATION_ID,
      demoOrganizationName:
        Deno.env.get('DEMO_ORGANIZATION_NAME') ?? DEFAULT_DEMO_ORGANIZATION_NAME,
      defaultScheduleKey: Deno.env.get('DEMO_DEFAULT_SCHEDULE_KEY') ?? DEFAULT_DEMO_SCHEDULE_KEY,
    });

    return jsonResponse(200, {
      success: true,
      data: sessionPayload,
    });
  } catch (error: unknown) {
    if (error instanceof DemoAuthServiceError) {
      return jsonResponse(error.status, {
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
    }

    return jsonResponse(500, {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: '데모 세션을 준비하지 못했습니다.',
      },
    });
  }
}

Deno.serve(handleDemoAuthRequest);
