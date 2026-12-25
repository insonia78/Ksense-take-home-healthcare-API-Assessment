import { expect, test } from "vitest";
import { AssessmentApiClient } from "../src/api-client.js";

function response(
  body: unknown,
  { status = 200, headers = {} }: { status?: number; headers?: HeadersInit } = {}
): Response {
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  return new Response(payload, { status, headers });
}

test("fetches all pages, accepts alternate array shapes, and sends the API key", async () => {
  const calls: Array<{ url: string; options: RequestInit }> = [];
  const client = new AssessmentApiClient({
    apiKey: "test-key",
    pageSize: 2,
    sleep: async () => {},
    fetchImpl: async (url, options) => {
      calls.push({ url: String(url), options: options ?? {} });
      if (String(url).endsWith("page=1&limit=2")) {
        return response({ data: [{ patient_id: "A" }, { patient_id: "B" }], pagination: { hasNext: true } });
      }
      return response([{ patient_id: "C" }]);
    }
  });

  const patients = await client.fetchPatients();
  expect(patients.map((patient) => patient.patient_id)).toEqual(["A", "B", "C"]);
  expect(calls).toHaveLength(2);
  expect(new Headers(calls[0].options.headers).get("x-api-key")).toBe("test-key");
});

test("retries rate limits and server errors before succeeding", async () => {
  let requests = 0;
  const delays: number[] = [];
  const client = new AssessmentApiClient({
    apiKey: "test-key",
    sleep: async (delay) => { delays.push(delay); },
    fetchImpl: async () => {
      requests += 1;
      if (requests === 1) {
        return response("slow down", { status: 429, headers: { "retry-after": "0" } });
      }
      if (requests === 2) {
        return response("temporarily unavailable", { status: 503 });
      }
      return response([{ patient_id: "A" }]);
    }
  });

  expect(await client.fetchPatients()).toEqual([{ patient_id: "A" }]);
  expect(requests).toBe(3);
  expect(delays).toEqual([0, 1000]);
});

test("does not retry non-transient client errors", async () => {
  let requests = 0;
  const client = new AssessmentApiClient({
    apiKey: "test-key",
    sleep: async () => {},
    fetchImpl: async () => {
      requests += 1;
      return response("unauthorized", { status: 401 });
    }
  });
  await expect(client.fetchPatients()).rejects.toThrow(/401/);
  expect(requests).toBe(1);
});

test("submits all alert arrays with the assessment API key", async () => {
  let request: { url: string; options: RequestInit } | undefined;
  const client = new AssessmentApiClient({
    apiKey: "test-key",
    fetchImpl: async (url, options) => {
      request = { url: String(url), options: options ?? {} };
      return response({ success: true });
    }
  });
  const alerts = {
    high_risk_patients: ["A"],
    fever_patients: [],
    data_quality_issues: ["B"]
  };

  expect(await client.submitAssessment(alerts)).toEqual({ success: true });
  if (!request) {
    throw new Error("The assessment request was not sent");
  }
  expect(request.options.method).toBe("POST");
  expect(new Headers(request.options.headers).get("x-api-key")).toBe("test-key");
  expect(JSON.parse(String(request.options.body))).toEqual(alerts);
});
