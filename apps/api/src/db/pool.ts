import {Pool} from "pg";

export const dbPool = new Pool({
  host: "127.0.0.1",
  port: 5433,
  database: "incident_assistant",
  user: "incident_app",
  password: process.env.POSTGRES_PASSWORD,
  max: 10, // maximum number of clients in the pool
  connectionTimeoutMillis: 5000, // wait 5 seconds for a connection
});
