import { expect, test } from "vitest";
import {
  assessPatient,
  createAlertLists,
  scoreAge,
  scoreBloodPressure,
  scoreTemperature
} from "../src/risk.js";

test("scores blood pressure at all category boundaries", () => {
  const cases: Array<[string, number]> = [
    ["119/79", 0],
    ["120/79", 1],
    ["129/79", 1],
    ["130/79", 2],
    ["119/80", 2],
    ["139/89", 2],
    ["140/80", 3],
    ["120/90", 3]
  ];
  for (const [reading, expected] of cases) {
    expect(scoreBloodPressure(reading).score, reading).toBe(expected);
    expect(scoreBloodPressure(reading).valid, reading).toBe(true);
  }
});

test("uses the higher stage when systolic and diastolic categories differ", () => {
  expect(scoreBloodPressure("150/70").score).toBe(3);
  expect(scoreBloodPressure("110/85").score).toBe(2);
});

test("invalid or missing blood pressure readings score zero and are invalid", () => {
  for (const value of ["150/", "/90", "INVALID", "N/A", null, undefined, ""]) {
    expect(scoreBloodPressure(value)).toEqual({ score: 0, valid: false });
  }
});

test("scores temperatures at all category boundaries", () => {
  const cases: Array<[number | string, number]> = [
    [99.5, 0],
    [99.6, 1],
    [100.9, 1],
    [101, 2],
    ["102.4", 2]
  ];
  for (const [value, expected] of cases) {
    expect(scoreTemperature(value).score).toBe(expected);
    expect(scoreTemperature(value).valid).toBe(true);
  }
});

test("invalid or missing temperatures score zero and are invalid", () => {
  for (const value of ["TEMP_ERROR", "invalid", null, undefined, ""]) {
    expect(scoreTemperature(value)).toEqual({ score: 0, valid: false });
  }
});

test("scores age at all category boundaries", () => {
  const cases: Array<[number | string, number]> = [
    [39, 0],
    [40, 1],
    [65, 1],
    [66, 2],
    ["53", 1]
  ];
  for (const [value, expected] of cases) {
    expect(scoreAge(value).score).toBe(expected);
    expect(scoreAge(value).valid).toBe(true);
  }
});

test("invalid or missing ages score zero and are invalid", () => {
  for (const value of ["fifty-three", "unknown", null, undefined, ""]) {
    expect(scoreAge(value)).toEqual({ score: 0, valid: false });
  }
});

test("creates exact alert lists and flags invalid data", () => {
  const alerts = createAlertLists([
    { patient_id: "HIGH", age: 66, blood_pressure: "140/90", temperature: 101 },
    { patient_id: "FEVER", age: 20, blood_pressure: "110/70", temperature: 99.6 },
    { patient_id: "INVALID", age: "unknown", blood_pressure: "150/", temperature: "TEMP_ERROR" }
  ]);
  expect(alerts).toEqual({
    high_risk_patients: ["HIGH"],
    fever_patients: ["HIGH", "FEVER"],
    data_quality_issues: ["INVALID"]
  });
});

test("assessment flags invalid fields even when their risk score is zero", () => {
  const result = assessPatient({
    patient_id: "BAD",
    age: "unknown",
    blood_pressure: "N/A",
    temperature: null
  });
  expect(result.totalRisk).toBe(0);
  expect(result.dataQualityIssue).toBe(true);
  expect(result.hasFever).toBe(false);
});

test("rejects records without patient IDs rather than omitting alerts silently", () => {
  expect(() => createAlertLists([
    { age: 25, blood_pressure: "110/70", temperature: 98 }
  ])).toThrow(/patient_id/);
});
