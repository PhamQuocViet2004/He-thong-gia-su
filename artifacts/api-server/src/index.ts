process.env.TZ = "Asia/Ho_Chi_Minh";
import app from "./app";
import { logger } from "./lib/logger";
import { createServer } from "http";
import postsRouter from "./routes/posts";
import classesRouter from "./routes/classes";
import notificationsRouter from "./routes/notifications";
import reviewsRouter from "./routes/reviews";
import { Server } from "socket.io";
import { db, usersTable, channelParticipantsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
    credentials: true,
  }
});

app.use("/api", classesRouter);
app.use("/api", notificationsRouter);
app.use("/api", reviewsRouter);
app.set("io", io);

io.on("connection", (socket) => {
  logger.info(`User connected via WebSocket: ${socket.id}`);
  
  // Basic rooms for user-specific events
  socket.on("join", async (userId) => {
    socket.data.userId = userId;
    socket.join(`user_${userId}`);
    logger.info(`Socket ${socket.id} joined room user_${userId}`);
    
    // Auto join all channels the user is part of
    try {
      const participantRows = await db.select()
        .from(channelParticipantsTable)
        .where(eq(channelParticipantsTable.userId, userId));
      
      participantRows.forEach(p => {
        socket.join(`channel_${p.channelId}`);
      });
      logger.info(`Socket ${socket.id} joined ${participantRows.length} channels`);
    } catch(e) {
      logger.error(e, "Error auto-joining channels");
    }
    
    try {
      await db.update(usersTable).set({ isOnline: true }).where(eq(usersTable.id, userId));
      io.emit("user_status_change", { userId, isOnline: true });
    } catch (e) {
      logger.error(e, "Error updating user online status");
    }
  });

  // Channel rooms
  socket.on("joinChannel", (channelId) => {
    socket.join(`channel_${channelId}`);
    logger.info(`Socket ${socket.id} joined room channel_${channelId}`);
  });

  socket.on("disconnect", async () => {
    logger.info(`User disconnected: ${socket.id}`);
    const userId = socket.data.userId;
    if (userId) {
      try {
        await db.update(usersTable).set({ isOnline: false }).where(eq(usersTable.id, userId));
        io.emit("user_status_change", { userId, isOnline: false });
      } catch (e) {
        logger.error(e, "Error updating user online status");
      }
    }
  });
});

server.listen(port, () => {
  logger.info({ port }, "Server listening");
});
