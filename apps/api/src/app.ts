import express, {type ErrorRequestHandler} from "express";
import incidentsRouter from "./modules/incidents/router.ts";

export const app = express();
// Configure Express to parse JSON requests with a limit of 16kb and strict content type checking
// This middleware will only parse requests with Content-Type "application/json" and will reject others.
app.use(express.json({limit: "16kb", type: "application/json", strict: true}));

app.get("/api/health", (req, res) => {
  res.status(200).json({status: "ok"});
});

app.use("/api/incidents", incidentsRouter);

app.use((req, res) => {
  res.status(404).json({error: "Not Found"});
});

// Keeps stack traces out of responses, e.g. for malformed JSON
const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  const status = error.status ?? 500;
  res.status(status).json({error: status < 500 ? "Invalid request" : "Something went wrong"});
};
app.use(handleError);
