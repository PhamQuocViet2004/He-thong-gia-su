import { db, usersTable, notificationsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "./logger";

export interface PushPayload {
  userId: number;
  title: string;
  body: string;
  data?: Record<string, any>;
}

/**
 * Send an Expo Push Notification to a user if they have an expoPushToken set.
 */
export async function sendPushNotification({ userId, title, body, data }: PushPayload): Promise<boolean> {
  try {
    const [user] = await db
      .select({ token: usersTable.expoPushToken, name: usersTable.fullName })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    if (!user || !user.token) {
      logger.info(`[Push] User #${userId} has no Expo push token registered. Skipped.`);
      return false;
    }

    // Expo push notification endpoint
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        "Accept": "application/json",
        "Accept-encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: user.token,
        sound: "default",
        title,
        body,
        data: data || {},
      }),
    });

    const resData = await response.json();
    logger.info({ userId, status: response.status, resData }, "[Push] Sent push notification");
    return true;
  } catch (err) {
    logger.error(err, `[Push] Error sending notification to user #${userId}`);
    return false;
  }
}

export interface NotifyParams {
  io?: any;
  userId: number;
  type: string;
  title: string;
  message: string;
  refId?: number;
  refType?: string;
  pushTitle?: string;
  pushBody?: string;
}

/**
 * Persist notification in DB, emit real-time event via Socket.IO to user room, and send push notification.
 */
export async function createAndSendNotification({
  io,
  userId,
  type,
  title,
  message,
  refId,
  refType,
  pushTitle,
  pushBody,
}: NotifyParams) {
  try {
    const [{ insertId }] = await db.insert(notificationsTable).values({
      userId,
      type,
      title,
      message,
      refId: refId || null,
      refType: refType || null,
      isRead: false,
    } as any);

    const [notif] = await db.select().from(notificationsTable).where(eq(notificationsTable.id, insertId)).limit(1);

    if (io && notif) {
      io.to(`user_${userId}`).emit("new_notification", {
        ...notif,
        createdAt: notif.createdAt ? notif.createdAt.getTime() : Date.now(),
      });
      logger.info(`[Socket] Emitted new_notification to room user_${userId}`);
    }

    sendPushNotification({
      userId,
      title: pushTitle || title,
      body: pushBody || message,
      data: { refId, refType, notifId: insertId },
    }).catch(() => {});

    return notif;
  } catch (err) {
    logger.error(err, `[Notification] Error creating notification for user #${userId}`);
    return null;
  }
}

