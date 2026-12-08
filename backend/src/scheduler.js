// Optional scheduler process. Run with `node src/scheduler.js` in production.
// Cron times use the server timezone; set TZ in the deployment environment.
import "dotenv/config";
import cron from "node-cron";
import { connectDB } from "./config/db.js";
import { Project, Keyword, Competitor, Schedule } from "./models.js";
import { rankQueue } from "./config/queue.js";

await connectDB();

async function enqueueSchedule(schedule) {
  const project = await Project.findById(schedule.project);
  if (!project || !schedule.enabled) return;
  const keywords = await Keyword.find({ project: project._id, active: true });
  const competitors = await Competitor.find({ project: project._id });
  await rankQueue.addBulk(keywords.map(k => ({
    name: "scheduled-check",
    data: { projectId: String(project._id), keywordId: String(k._id), keyword: k.keyword,
      domain: project.domain, competitors: competitors.map(c => c.domain),
      location: schedule.location || k.location, device: schedule.device || k.device,
      depth: schedule.depth || 100 }
  })));
  schedule.lastRunAt = new Date();
  await schedule.save();
}

cron.schedule("* * * * *", async () => {
  const schedules = await Schedule.find({ enabled: true });
  for (const schedule of schedules) {
    if (cron.validate(schedule.cron)) {
      const [minute, hour] = schedule.cron.split(" ");
      const now = new Date();
      if ((minute === "*" || Number(minute) === now.getMinutes()) &&
          (hour === "*" || Number(hour) === now.getHours()) &&
          (!schedule.lastRunAt || schedule.lastRunAt < new Date(now.getTime() - 55 * 60000))) {
        try { await enqueueSchedule(schedule); } catch (e) { console.error(e); }
      }
    }
  }
});
console.log("RankPilot scheduler running");
