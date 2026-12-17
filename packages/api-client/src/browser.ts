import {
  contractUrl,
  type ContractRequest,
  type ContractRequestParts,
  type ContractResponse,
  type EndpointContract,
} from '@marquinhos/contracts/http/contract';
import { mergeHeaders } from './headers';

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, url: string) {
    super(`Request to ${url} failed with ${status}`);
    this.name = 'HttpError';
    this.status = status;
  }
}

/**
 * Send one browser request and parse its JSON response through the shared contract.
 * The base URL already includes the API prefix. Supply the route's Discord credential
 * in the request or headers as specified by the contract. No retry is attempted.
 *
 * @throws {@link HttpError} for a non-success HTTP status.
 * @throws If URL construction, transport, JSON decoding, or response validation fails.
 */
export function fetchContract<C extends EndpointContract>(
  apiBase: string,
  contract: C,
  request: ContractRequest<C>,
  init?: RequestInit,
): Promise<ContractResponse<C>>;
export async function fetchContract(
  apiBase: string,
  contract: EndpointContract,
  request: ContractRequestParts,
  init: RequestInit = {},
): Promise<unknown> {
  const path = contractUrl(contract, request.params, request.query);
  const url = `${apiBase}${path.replace(/^\/api/, '')}`;
  const hasBody = request.body !== undefined;
  const response = await fetch(url, {
    ...init,
    method: contract.method,
    headers: hasBody
      ? mergeHeaders({ 'Content-Type': 'application/json' }, init.headers)
      : init.headers,
    body: hasBody ? JSON.stringify(request.body) : undefined,
  });
  if (!response.ok) throw new HttpError(response.status, url);
  let raw: unknown;
  if (response.status !== 204) {
    try {
      raw = await response.json();
    } catch {
      throw new Error(`Invalid response from ${url}`);
    }
  }
  const parsed = contract.response.safeParse(raw);
  if (!parsed.success) throw new Error(`Invalid response from ${url}`);
  return parsed.data;
}
