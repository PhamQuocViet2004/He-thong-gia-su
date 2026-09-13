import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import {
  channelsTable,
  channelParticipantsTable,
  messagesTable,
  usersTable,
  classesTable,
} from "@workspace/db";
import { eq, and, desc, gt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser, formatUser } from "./auth";
import { sendPushNotification } from "../lib/push";

const router: IRouter = Router();

async function formatChannel(channel: any, currentUserId: number) {
  const participantRows = await db.select()
    .from(channelParticipantsTable)
    .where(eq(channelParticipantsTable.channelId, channel.id));
  
  const participants = await Promise.all(
    participantRows.map(async (p) => {
      const [user] = await db.select().from(usersTable).where(eq(usersTable.id, p.userId)).limit(1);
      return user ? formatUser(user) : null;
    })
  );
  
  const [lastMsg] = await db.select()
    .from(messagesTable)
    .where(eq(messagesTable.channelId, channel.id))
    .orderBy(desc(messagesTable.createdAt))
    .limit(1);
  
  let lastMessage = null;
  if (lastMsg) {
    const [sender] = await db.select().from(usersTable).where(eq(usersTable.id, lastMsg.senderId)).limit(1);
    lastMessage = {
      id: lastMsg.id,
      channelId: lastMsg.channelId,
      senderId: lastMsg.senderId,
      sender: sender ? formatUser(sender) : null,
      content: lastMsg.content,
      type: lastMsg.type,
      fileUrl: lastMsg.fileUrl,
      fileName: lastMsg.fileName,
      createdAt: lastMsg.createdAt.getTime(),
    };
  }
  
  // Get channel name - for direct messages, use the other person's name
  let name = channel.name;
  if (channel.type === "direct" && !name) {
    const other = participants.filter(p => p && p.id !== currentUserId)[0];
    name = other?.fullName || "Direct Message";
  }

  // Calculate unread count for current user
  const myParticipant = participantRows.find(p => p.userId === currentUserId);
  const lastReadId = myParticipant?.lastReadMessageId || 0;

  let unreadCount = 0;
  if (lastMsg && lastMsg.id > lastReadId) {
    const unreadResult = await db.select({ count: sql<number>`count(*)` })
      .from(messagesTable)
      .where(and(
        eq(messagesTable.channelId, channel.id),
        gt(messagesTable.id, lastReadId),
        ne(messagesTable.senderId, currentUserId)
      ));
    unreadCount = Number(unreadResult[0]?.count || 0);
  }
  
  return {
    id: channel.id,
    name,
    type: channel.type,
    participants: participants.filter(Boolean),
    lastMessage,
    unreadCount,
    classId: channel.classId,
    createdAt: channel.createdAt.getTime(),
  };
}

router.get("/channels", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const participantRows = await db.select()
    .from(channelParticipantsTable)
    .where(eq(channelParticipantsTable.userId, user.id));
  
  const channels = await Promise.all(
    participantRows.map(async (p) => {
      const [channel] = await db.select().from(channelsTable).where(eq(channelsTable.id, p.channelId)).limit(1);
      return channel ? formatChannel(channel, user.id) : null;
    })
  );
  
  res.json(channels.filter(Boolean));
});

router.get("/channels/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const channelId = parseInt(req.params.id as string);
  const [channel] = await db.select().from(channelsTable).where(eq(channelsTable.id, channelId)).limit(1);
  if (!channel) { res.status(404).json({ error: "Channel not found" }); return; }
  
  res.json(await formatChannel(channel, user.id));
});

router.post("/channels", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const schema = z.object({
    name: z.string().optional(),
    type: z.enum(["direct", "group", "class"]),
    participantIds: z.array(z.number().int()),
    classId: z.number().int().optional(),
  });
  
  const body = schema.parse(req.body);
  
  // For direct channels, check if one already exists
  if (body.type === "direct" && body.participantIds.length === 1) {
    const otherId = body.participantIds[0];
    // Find existing direct channel
    const myChannels = await db.select()
      .from(channelParticipantsTable)
      .where(eq(channelParticipantsTable.userId, user.id));
    
    for (const mc of myChannels) {
      const [ch] = await db.select().from(channelsTable).where(and(eq(channelsTable.id, mc.channelId), eq(channelsTable.type, "direct"))).limit(1);
      if (ch) {
        const otherParticipant = await db.select()
          .from(channelParticipantsTable)
          .where(and(eq(channelParticipantsTable.channelId, ch.id), eq(channelParticipantsTable.userId, otherId)))
          .limit(1);
        if (otherParticipant.length) {
          res.json(await formatChannel(ch, user.id));
          return;
        }
      }
    }
  }
  
  const [{ insertId: channelId }] = await db.insert(channelsTable).values({
    name: body.name,
    type: body.type,
    classId: body.classId,
  });
  
  const [channel] = await db.select().from(channelsTable).where(eq(channelsTable.id, channelId)).limit(1);
  
  // Add current user + participants
  const allParticipantIds = [...new Set([user.id, ...body.participantIds])];
  for (const pid of allParticipantIds) {
    await db.insert(channelParticipantsTable).values({ channelId: channel.id, userId: pid });
  }
  
  res.status(201).json(await formatChannel(channel, user.id));
});

router.get("/channels/:id/messages", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const channelId = parseInt(req.params.id as string);
  
  const messages = await db.select()
    .from(messagesTable)
    .where(eq(messagesTable.channelId, channelId))
    .orderBy(messagesTable.createdAt);
  
  // Mark messages in this channel as read for current user
  if (messages.length > 0) {
    const lastMsgId = messages[messages.length - 1].id;
    await db.update(channelParticipantsTable)
      .set({ lastReadMessageId: lastMsgId })
      .where(and(
        eq(channelParticipantsTable.channelId, channelId),
        eq(channelParticipantsTable.userId, user.id)
      ));
  }

  const result = await Promise.all(messages.map(async (msg) => {
    const [sender] = await db.select().from(usersTable).where(eq(usersTable.id, msg.senderId)).limit(1);
    return {
      id: msg.id,
      channelId: msg.channelId,
      senderId: msg.senderId,
      sender: sender ? formatUser(sender) : null,
      content: msg.content,
      type: msg.type,
      fileUrl: msg.fileUrl,
      fileName: msg.fileName,
      createdAt: msg.createdAt.getTime(),
    };
  }));
  
  res.json(result);
});

router.post("/channels/:id/read", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const channelId = parseInt(req.params.id as string);
  const [maxMsg] = await db.select({ maxId: sql<number>`max(${messagesTable.id})` })
    .from(messagesTable)
    .where(eq(messagesTable.channelId, channelId));
  
  if (maxMsg && maxMsg.maxId) {
    await db.update(channelParticipantsTable)
      .set({ lastReadMessageId: maxMsg.maxId })
      .where(and(
        eq(channelParticipantsTable.channelId, channelId),
        eq(channelParticipantsTable.userId, user.id)
      ));
  }
  res.json({ ok: true });
});

router.post("/channels/:id/messages", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const channelId = parseInt(req.params.id as string);
  const schema = z.object({
    content: z.string(),
    type: z.enum(["text", "file", "image"]).default("text"),
    fileUrl: z.string().optional(),
    fileName: z.string().optional(),
  });
  
  const body = schema.parse(req.body);
  
  const [{ insertId: messageId }] = await db.insert(messagesTable).values({
    channelId,
    senderId: user.id,
    content: body.content,
    type: body.type,
    fileUrl: body.fileUrl,
    fileName: body.fileName,
  });

  // Update sender's lastReadMessageId to their new message
  await db.update(channelParticipantsTable)
    .set({ lastReadMessageId: messageId })
    .where(and(
      eq(channelParticipantsTable.channelId, channelId),
      eq(channelParticipantsTable.userId, user.id)
    ));

  const [message] = await db.select().from(messagesTable).where(eq(messagesTable.id, messageId)).limit(1);
  
  const responseMsg = {
    id: message.id,
    channelId: message.channelId,
    senderId: message.senderId,
    sender: formatUser(user),
    content: message.content,
    type: message.type,
    fileUrl: message.fileUrl,
    fileName: message.fileName,
    createdAt: message.createdAt.getTime(),
  };

  // Emit socket event
  const io = req.app.get("io");
  if (io) {
    io.to(`channel_${channelId}`).emit("new_message", responseMsg);
  }

  // Push notification and user-room socket event to participants (except sender)
  db.select()
    .from(channelParticipantsTable)
    .where(eq(channelParticipantsTable.channelId, channelId))
    .then(participants => {
      participants.forEach(p => {
        if (p.userId !== user.id) {
          if (io) {
            io.to(`user_${p.userId}`).emit("new_message", responseMsg);
          }
          sendPushNotification({
            userId: p.userId,
            title: `Tin nhắn từ ${user.fullName}`,
            body: body.type === "image" ? "📷 [Hình ảnh]" : body.type === "file" ? `📎 ${body.fileName || "Tệp"}` : body.content,
            data: { channelId, refType: "chat" }
          }).catch(() => {});
        }
      });
    }).catch(() => {});

  res.status(201).json(responseMsg);
});

router.delete("/messages/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id as string);
  const [message] = await db.select().from(messagesTable).where(eq(messagesTable.id, id)).limit(1);
  if (!message) { res.status(404).json({ error: "Message not found" }); return; }
  
  if (message.senderId !== user.id && user.role !== "admin") {
    res.status(403).json({ error: "Bạn không có quyền xóa tin nhắn này" });
    return;
  }
  
  await db.delete(messagesTable).where(eq(messagesTable.id, id));
  
  const io = req.app.get("io");
  if (io) {
    io.to(`channel_${message.channelId}`).emit("message_deleted", { id, channelId: message.channelId });
  }
  
  res.json({ ok: true });
});

router.delete("/channels/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const channelId = parseInt(req.params.id as string);
  
  const [participant] = await db.select()
    .from(channelParticipantsTable)
    .where(and(
      eq(channelParticipantsTable.channelId, channelId),
      eq(channelParticipantsTable.userId, user.id)
    ))
    .limit(1);
    
  if (!participant && user.role !== "admin") {
    res.status(403).json({ error: "Bạn không có quyền xóa cuộc hội thoại này" });
    return;
  }
  
  // Clean up channel table data
  await db.update(classesTable).set({ channelId: null }).where(eq(classesTable.channelId, channelId));
  await db.delete(channelParticipantsTable).where(eq(channelParticipantsTable.channelId, channelId));
  await db.delete(messagesTable).where(eq(messagesTable.channelId, channelId));
  await db.delete(channelsTable).where(eq(channelsTable.id, channelId));
  
  res.json({ ok: true });
});

export default router;
