import { closeDatabase, pool } from "./client.js";
import {
  addSampleReports,
  assertDevelopmentDatabase,
} from "./sampleReports.js";

async function seed() {
  assertDevelopmentDatabase(process.env);
  await addSampleReports(pool);
  console.log("Added the sample reports");
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(closeDatabase);
