import type { AlertLists, PatientRecord } from "./risk.js";

const DEFAULT_PAGE_SIZE = 20;
const MAX_ATTEMPTS = 4;

type Sleep = (milliseconds: number) => Promise<void>;

interface AssessmentApiClientOptions {
  apiKey: string | undefined;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  sleep?: Sleep;
  pageSize?: number;
}

interface PaginationMetadata {
  totalPages?: unknown;
  hasNext?: unknown;
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getRetryDelay(response: Response | null, attempt: number): number {
  const retryAfter = response?.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) {
      return Math.max(0, seconds * 1000);
    }
    const retryAt = Date.parse(retryAfter);
    if (Number.isFinite(retryAt)) {
      return Math.max(0, retryAt - Date.now());
    }
  }
  return Math.min(500 * (2 ** attempt), 8000);
}

function readPatientArray(value: unknown): PatientRecord[] {
  if (!Array.isArray(value)) {
    throw new Error("The patient API response did not contain a patient array");
  }

  const patients: PatientRecord[] = [];
  for (const patient of value) {
    if (!isRecord(patient)) {
      throw new Error("The patient API response contained a non-object patient record");
    }
    patients.push(patient);
  }
  return patients;
}

export function extractPatients(payload: unknown): PatientRecord[] {
  if (Array.isArray(payload)) {
    return readPatientArray(payload);
  }
  if (isRecord(payload) && Array.isArray(payload.data)) {
    return readPatientArray(payload.data);
  }
  if (isRecord(payload) && Array.isArray(payload.patients)) {
    return readPatientArray(payload.patients);
  }
  throw new Error("The patient API response did not contain a patient array");
}

export class AssessmentApiClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: Sleep;
  private readonly pageSize: number;

  constructor({
    apiKey,
    baseUrl = "https://assessment.ksensetech.com/api",
    fetchImpl = globalThis.fetch,
    sleep = wait,
    pageSize = DEFAULT_PAGE_SIZE
  }: AssessmentApiClientOptions) {
    if (!apiKey) {
      throw new Error("API_KEY is required");
    }
    if (typeof fetchImpl !== "function") {
      throw new Error("A fetch implementation is required");
    }
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.fetchImpl = fetchImpl;
    this.sleep = sleep;
    this.pageSize = pageSize;
  }

  private async request(path: string, options: RequestInit = {}): Promise<Response> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      let response: Response;
      try {
        const headers = new Headers(options.headers);
        headers.set("x-api-key", this.apiKey);
        response = await this.fetchImpl(`${this.baseUrl}${path}`, {
          ...options,
          headers,
          signal: AbortSignal.timeout(15000)
        });
      } catch (error) {
        if (attempt === MAX_ATTEMPTS - 1) {
          const message = error instanceof Error ? error.message : String(error);
          throw new Error(`Assessment API request failed: ${message}`, { cause: error });
        }
        await this.sleep(getRetryDelay(null, attempt));
        continue;
      }

      if (response.ok) {
        return response;
      }

      if (response.status !== 429 && response.status < 500) {
        const detail = await response.text();
        throw new Error(`Assessment API returned ${response.status}: ${detail}`);
      }
      if (response.status >= 500 || response.status === 429) {
        if (attempt === MAX_ATTEMPTS - 1) {
          const detail = await response.text();
          throw new Error(
            `Assessment API request failed after ${MAX_ATTEMPTS} attempts (${response.status}): ${detail}`
          );
        }
        await this.sleep(getRetryDelay(response, attempt));
      }
    }
    throw new Error("Assessment API request failed without a response");
  }

  async fetchPatients(): Promise<PatientRecord[]> {
    const patients: PatientRecord[] = [];
    let page = 1;
    while (true) {
      const response = await this.request(`/patients?page=${page}&limit=${this.pageSize}`);
      const payload: unknown = await response.json();
      const pagePatients = extractPatients(payload);
      patients.push(...pagePatients);

      const pagination: PaginationMetadata | null =
        isRecord(payload) && isRecord(payload.pagination) ? payload.pagination : null;
      if (pagination && Number.isFinite(Number(pagination.totalPages))) {
        if (page >= Number(pagination.totalPages)) {
          break;
        }
      } else if (pagination && typeof pagination.hasNext === "boolean") {
        if (!pagination.hasNext) {
          break;
        }
      } else if (pagePatients.length < this.pageSize) {
        break;
      }
      page += 1;
    }
    return patients;
  }

  async submitAssessment(alertLists: AlertLists): Promise<unknown> {
    const response = await this.request("/submit-assessment", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(alertLists)
    });
    return response.json();
  }
}
