import { upkeep } from "@/server/http";
import { clearOut } from "@/server/upkeep";

// Called once a day by the host's schedule (see vercel.json), which sends
// CRON_SECRET. Whoever runs the site can also call it by hand.
export const GET = upkeep(["CRON_SECRET", "ADMIN_SECRET"], ({ db }) => clearOut(db));
