import { createAlertLists, type AlertLists, type PatientRecord } from "./risk.js";

export interface AssessmentApi {
  fetchPatients(): Promise<PatientRecord[]>;
  submitAssessment(alerts: AlertLists): Promise<unknown>;
}

export interface AssessmentResult {
  patientCount: number;
  alerts: AlertLists;
  submission: unknown;
}

export async function runAssessment(apiClient: AssessmentApi): Promise<AssessmentResult> {
  const patients = await apiClient.fetchPatients();
  if (patients.length === 0) {
    throw new Error("The patient API returned no patient records");
  }

  const alerts = createAlertLists(patients);
  const submission = await apiClient.submitAssessment(alerts);
  return { patientCount: patients.length, alerts, submission };
}
