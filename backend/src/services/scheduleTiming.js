import cronParser from "cron-parser";

export function getDueOccurrence(schedule, now = new Date()) {
  const reference = schedule.lastRunAt || schedule.createdAt;
  if (!reference) return null;

  const referenceDate = new Date(reference);
  if (Number.isNaN(referenceDate.getTime())) {
    throw new Error(`Invalid schedule reference date: ${reference}`);
  }

  const nextOccurrence = cronParser
    .parseExpression(schedule.cron, { currentDate: referenceDate })
    .next()
    .toDate();

  return nextOccurrence <= now ? nextOccurrence : null;
}
