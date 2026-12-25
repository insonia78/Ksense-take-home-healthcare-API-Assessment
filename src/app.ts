import express, { type ErrorRequestHandler } from "express";
import { runAssessment, type AssessmentApi } from "./assessment.js";

export function createApp(apiClient: AssessmentApi) {
  const app = express();
  app.use(express.json());

  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  app.post("/assessment/run", async (_request, response, next) => {
    try {
      response.json(await runAssessment(apiClient));
    } catch (error) {
      next(error);
    }
  });

  const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    response.status(502).json({ error: message });
  };
  app.use(errorHandler);

  return app;
}
