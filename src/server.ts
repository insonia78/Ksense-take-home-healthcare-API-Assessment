import "dotenv/config";

import { AssessmentApiClient } from "./api-client.js";
import { createApp } from "./app.js";

const port = Number(process.env.PORT || 3000);
const apiClient = new AssessmentApiClient({
  apiKey: process.env.API_KEY,
  baseUrl: process.env.ASSESSMENT_API_BASE_URL
});

createApp(apiClient).listen(port, "127.0.0.1", () => {
  console.log(`Patient risk assessment service listening on http://127.0.0.1:${port}`);
});
