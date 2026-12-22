import { once } from "node:events";
import { openDatabase } from "@attainment/infrastructure/sqlite";

// Signal after imports so both Node processes start opening the file together.
process.send!("ready");
await once(process, "message");
const db = await openDatabase(process.argv[2]);
db.close();
