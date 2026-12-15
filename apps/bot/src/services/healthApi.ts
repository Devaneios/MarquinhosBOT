import { callContract } from '@marquinhos/api-client/bot';
import { health } from '@marquinhos/contracts/http/routes/health';
import { apiClient } from './marquinhosApiClient';

export async function healthCheck(): Promise<boolean> {
  try {
    await callContract(apiClient(), health, {});
    return true;
  } catch {
    return false;
  }
}
