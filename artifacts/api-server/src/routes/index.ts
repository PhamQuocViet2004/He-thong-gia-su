import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import usersRouter from "./users";
import subjectsRouter from "./subjects";
import postsRouter from "./posts";
import matchesRouter from "./matches";
import channelsRouter from "./channels";
import classesRouter from "./classes";
import documentsRouter from "./documents";
import scheduleRouter from "./schedule";
import notificationsRouter from "./notifications";
import dashboardRouter from "./dashboard";
import reviewsRouter from "./reviews";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(usersRouter);
router.use(subjectsRouter);
router.use(postsRouter);
router.use(matchesRouter);
router.use(channelsRouter);
router.use(classesRouter);
router.use(documentsRouter);
router.use(scheduleRouter);
router.use(notificationsRouter);
router.use(dashboardRouter);
router.use(reviewsRouter);

export default router;
