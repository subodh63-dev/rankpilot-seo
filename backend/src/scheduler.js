// Optional scheduler process. Run with `node src/scheduler.js` in production.
// Cron times use the server timezone; set TZ in the deployment environment.
import "dotenv/config";
import cron from "node-cron";
import { connectDB } from "./config/db.js";
import { Project, Keyword, Competitor, Schedule } from "./models.js";
import { rankQueue } from "./config/queue.js";
import { getDueOccurrence } from "./services/scheduleTiming.js";

await connectDB();

const invalidScheduleLogs = new Set();

async function enqueueSchedule(schedule, occurrence, queuedAt) {
  const project = await Project.findById(schedule.project);
  if (!project || !schedule.enabled) return;
  const [keywords, competitors] = await Promise.all([
    Keyword.find({ project: project._id, active: true }),
    Competitor.find({ project: project._id })
  ]);
  const competitorDomains = competitors.map(item => item.domain);
  const jobs = keywords.map(keyword => ({
    name: "scheduled-check",
    data: {
      projectId: String(project._id),
      keywordId: String(keyword._id),
      keyword: keyword.keyword,
      domain: project.domain,
      competitors: competitorDomains,
      location: schedule.location || keyword.location,
      device: schedule.device || keyword.device,
      depth: schedule.depth || 100
    },
    opts: {
      jobId: `schedule-${schedule._id}-${keyword._id}-${occurrence.getTime()}`
    }
  }));

  if (jobs.length) {
    await rankQueue.addBulk(jobs);
  }

  schedule.lastRunAt = queuedAt;
  await schedule.save();
}

async function runSchedulerTick() {
  const now = new Date();
  let schedules;

  try {
    schedules = await Schedule.find({ enabled: true });
  } catch (error) {
    console.error("Could not load enabled schedules:", error);
    return;
  }

  for (const schedule of schedules) {
    let occurrence;
    try {
      occurrence = getDueOccurrence(schedule, now);
    } catch (error) {
      const scheduleId = String(schedule._id);
      if (!invalidScheduleLogs.has(scheduleId)) {
        console.error(
          `Invalid cron schedule ${schedule.cron} for ${scheduleId}:`,
          error
        );
        invalidScheduleLogs.add(scheduleId);
      }
      continue;
    }
    invalidScheduleLogs.delete(String(schedule._id));

    if (!occurrence) continue;

    try {
      await enqueueSchedule(schedule, occurrence, now);
    } catch (error) {
      console.error(`Could not enqueue schedule ${schedule._id}:`, error);
    }
  }
}

cron.schedule("* * * * *", runSchedulerTick, { noOverlap: true });
console.log("RankPilot scheduler running");
