export type ConfidenceInput = {
  historicalConfidence?: number | null;
  dnaConfidence?: number | null;
  forecastConfidence?: number | null;
  learningConfidence?: number | null;
};

export type ExecutiveConfidenceMatrix = {
  overallConfidence: number | null;
  level: "Very High" | "High" | "Medium" | "Low" | "Unavailable";
  explanation: string;
};

export function isConfidenceScore(
  value: unknown
): value is number {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100;
}

export function buildExecutiveConfidenceMatrix(
  input: ConfidenceInput
): ExecutiveConfidenceMatrix {
  const scores = [
    input.historicalConfidence,
    input.dnaConfidence,
    input.forecastConfidence,
    input.learningConfidence,
  ];

  if (!scores.every(isConfidenceScore)) {
    return {
      overallConfidence: null,
      level: "Unavailable",
      explanation:
        "Executive confidence requires valid historical, DNA, forecast and learning confidence measurements.",
    };
  }

  const overallConfidence = Math.round(
    scores.reduce((sum, score) => sum + score, 0) / 4
  );

  const level =
    overallConfidence >= 95
      ? "Very High"
      : overallConfidence >= 85
      ? "High"
      : overallConfidence >= 70
      ? "Medium"
      : "Low";

  return {
    overallConfidence,
    level,
    explanation:
      `Executive confidence is ${overallConfidence}% based on four confidence measurements.`,
  };
}
