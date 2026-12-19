import type {CommandType} from './devices';

export type LocalApiSession = {
  baseUrl: string;
  accessToken: string;
  deviceId: string;
};

const timeout = (ms: number) => new Promise<never>((_, reject) => setTimeout(() => reject(new Error('LOCAL_API_TIMEOUT')), ms));

/**
 * Local control is opt-in: a session can only be created by the authenticated
 * BLE/SoftAP provisioning flow. The app never guesses a local endpoint/token.
 */
export async function sendLocalCommand(
  session: LocalApiSession,
  commandId: string,
  type: CommandType,
  value: boolean | number,
  expiresAt: number,
  signal?: AbortSignal,
) {
  if (session.deviceId === '') throw new Error('LOCAL_API_DEVICE_REQUIRED');
  if (Date.now() >= expiresAt) throw new Error('COMMAND_EXPIRED');
  const request = fetch(`${session.baseUrl.replace(/\/$/, '')}/v1/devices/${encodeURIComponent(session.deviceId)}/commands`, {
    method: 'POST',
    signal,
    headers: {'content-type': 'application/json', authorization: `Bearer ${session.accessToken}`},
    body: JSON.stringify({commandId, type, value, expiresAt}),
  });
  const response = await Promise.race([request, timeout(8000)]);
  if (!response.ok) throw new Error(`LOCAL_API_${response.status}`);
  return response.json() as Promise<{status: string; commandId: string}>;
}

export function canUseLocalApi(session: LocalApiSession | undefined, deviceId: string) {
  return Boolean(session && session.deviceId === deviceId && session.baseUrl && session.accessToken);
}
