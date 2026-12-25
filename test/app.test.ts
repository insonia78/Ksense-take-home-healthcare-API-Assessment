import { expect, test } from "vitest";
import { createApp } from "../src/app.js";

test("Express exposes health and runs one assessment submission", async () => {
  const calls: unknown[] = [];
  const app = createApp({
    fetchPatients: async () => [
      { patient_id: "P1", age: 70, blood_pressure: "140/90", temperature: 101 }
    ],
    submitAssessment: async (alerts) => {
      calls.push(alerts);
      return { success: true };
    }
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("The test server did not bind to a TCP port");
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const health = await fetch(`${baseUrl}/health`);
    expect(await health.json()).toEqual({ status: "ok" });

    const result = await fetch(`${baseUrl}/assessment/run`, { method: "POST" });
    expect(await result.json()).toEqual({
      patientCount: 1,
      alerts: {
        high_risk_patients: ["P1"],
        fever_patients: ["P1"],
        data_quality_issues: []
      },
      submission: { success: true }
    });
    expect(calls).toHaveLength(1);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});
