import {app} from "./app.ts";

const PORT = Number(process.env.PORT) || 3001;

app.listen(PORT, "localhost", (error) => {
  if (error) throw error;
  console.log(`API listening on http://localhost:${PORT}`);
});
