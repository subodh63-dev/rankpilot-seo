
import { Queue, QueueEvents } from "bullmq";

export const connection = {
  host: process.env.REDIS_HOST || "127.0.0.1",
  port: Number(process.env.REDIS_PORT || 6379)
};

// Main ranking queue
export const rankQueue = new Queue("rank-checks", {
  connection
});

// Events for live ranking updates (SSE)
export const rankQueueEvents = new QueueEvents("rank-checks", {
  connection
});
