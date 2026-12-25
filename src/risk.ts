export interface PatientRecord {
  [field: string]: unknown;
  patient_id?: unknown;
  age?: unknown;
  blood_pressure?: unknown;
  temperature?: unknown;
}

interface ScoreResult {
  score: number;
  valid: boolean;
}

export interface PatientAssessment {
  patientId: unknown;
  totalRisk: number;
  dataQualityIssue: boolean;
  hasFever: boolean;
  scores: {
    bloodPressure: number;
    temperature: number;
    age: number;
  };
}

export interface AlertLists {
  high_risk_patients: string[];
  fever_patients: string[];
  data_quality_issues: string[];
}

function parseNumeric(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") {
    return null;
  }

  if (typeof value === "string" && value.trim() === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function scoreBloodPressure(value: unknown): ScoreResult {
  if (typeof value !== "string") {
    return { score: 0, valid: false };
  }

  const readings = value.split("/");
  if (readings.length !== 2) {
    return { score: 0, valid: false };
  }

  const systolic = parseNumeric(readings[0]);
  const diastolic = parseNumeric(readings[1]);
  if (systolic === null || diastolic === null) {
    return { score: 0, valid: false };
  }

  if (systolic >= 140 || diastolic >= 90) {
    return { score: 3, valid: true };
  }
  if (systolic >= 130 || diastolic >= 80) {
    return { score: 2, valid: true };
  }
  if (systolic >= 120 && diastolic < 80) {
    return { score: 1, valid: true };
  }

  return { score: 0, valid: true };
}

export function scoreTemperature(value: unknown): ScoreResult {
  const temperature = parseNumeric(value);
  if (temperature === null) {
    return { score: 0, valid: false };
  }
  if (temperature >= 101) {
    return { score: 2, valid: true };
  }
  if (temperature >= 99.6) {
    return { score: 1, valid: true };
  }
  return { score: 0, valid: true };
}

export function scoreAge(value: unknown): ScoreResult {
  const age = parseNumeric(value);
  if (age === null || age < 0) {
    return { score: 0, valid: false };
  }
  if (age > 65) {
    return { score: 2, valid: true };
  }
  if (age >= 40) {
    return { score: 1, valid: true };
  }
  return { score: 0, valid: true };
}

export function assessPatient(patient: PatientRecord): PatientAssessment {
  const bloodPressure = scoreBloodPressure(patient.blood_pressure);
  const temperature = scoreTemperature(patient.temperature);
  const age = scoreAge(patient.age);

  return {
    patientId: patient.patient_id,
    totalRisk: bloodPressure.score + temperature.score + age.score,
    dataQualityIssue: !bloodPressure.valid || !temperature.valid || !age.valid,
    hasFever: temperature.valid && Number(patient.temperature) >= 99.6,
    scores: {
      bloodPressure: bloodPressure.score,
      temperature: temperature.score,
      age: age.score
    }
  };
}

export function createAlertLists(patients: PatientRecord[]): AlertLists {
  const assessments = patients.map((patient) => {
    const assessment = assessPatient(patient);
    const patientId = assessment.patientId;
    if (typeof patientId !== "string" || patientId.trim() === "") {
      throw new Error("A patient record is missing a valid patient_id");
    }
    return { ...assessment, patientId };
  });

  return {
    high_risk_patients: assessments
      .filter((patient) => patient.totalRisk >= 4)
      .map((patient) => patient.patientId),
    fever_patients: assessments
      .filter((patient) => patient.hasFever)
      .map((patient) => patient.patientId),
    data_quality_issues: assessments
      .filter((patient) => patient.dataQualityIssue)
      .map((patient) => patient.patientId)
  };
}
