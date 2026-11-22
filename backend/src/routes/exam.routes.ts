import { Router, type NextFunction, type Response } from "express";
import { ExamController } from "../controllers/exam.controller";
import { ExamAmendmentController } from "../controllers/exam-amendment.controller";
import {
  authenticateJWT,
  requireRole,
  requireEssayEvaluationAccess,
  type AuthenticatedRequest,
} from "../middlewares/auth.middleware";

const router = Router();
const examController = new ExamController();
const amendments = new ExamAmendmentController();

const ESSAY_GRAMMAR_RATE_WINDOW_MS = 60_000;
const ESSAY_GRAMMAR_RATE_MAX = 20;
const essayGrammarHits = new Map<string, number[]>();

function essayGrammarRateLimiter(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const key = req.user?.userId || req.ip || "anonymous";
  const now = Date.now();
  const windowStart = now - ESSAY_GRAMMAR_RATE_WINDOW_MS;
  const recent = (essayGrammarHits.get(key) ?? []).filter(
    (ts) => ts > windowStart,
  );
  if (recent.length >= ESSAY_GRAMMAR_RATE_MAX) {
    res.status(429).json({
      error:
        "Too many essay grammar analysis requests. Please wait a moment and try again.",
    });
    return;
  }
  recent.push(now);
  essayGrammarHits.set(key, recent);
  next();
}
router.post('/applications/:id/missed-appeal', authenticateJWT, requireRole(['APPLICANT']), amendments.action('MISSED_APPEAL'));
router.post('/applications/:id/missed-appeal/approve', authenticateJWT, requireRole(['ADMIN']), amendments.action('APPROVE_APPEAL'));
router.post('/applications/:id/missed-appeal/reject', authenticateJWT, requireRole(['ADMIN']), amendments.action('REJECT_APPEAL'));
router.post('/applications/:id/reschedule', authenticateJWT, requireRole(['ADMIN']), amendments.action('ADMIN_RESCHEDULE'));
router.post('/applications/:id/cancel-appointment', authenticateJWT, requireRole(['ADMIN']), amendments.action('ADMIN_CANCELLATION'));
router.get('/applications/:id/amendment-options', authenticateJWT, requireRole(['ADMIN']), amendments.options);
router.post('/applications/:id/reconsider-result', authenticateJWT, requireRole(['ADMIN']), amendments.reconsider);

// ADMIN ONLY: Create slots
router.post('/slots', authenticateJWT, requireRole(['ADMIN']), examController.createSlot);

// APPLICANT ONLY: View available slots and schedule
router.get('/slots/available', authenticateJWT, requireRole(['APPLICANT']), examController.getAvailableSlots);
router.post('/schedule', authenticateJWT, requireRole(['APPLICANT']), examController.scheduleExam);

// ADMIN ONLY: View all slots
router.get('/slots', authenticateJWT, requireRole(['ADMIN']), examController.getAllSlots);
router.get('/slots/:id/bookings', authenticateJWT, requireRole(['ADMIN']), examController.getSlotBookings);

// Routes for Admin Exam Applications & Faculty Essay Evaluations
router.get('/assignment-options/:studentId', authenticateJWT, requireRole(['ADMIN']), examController.getAssignmentOptions);
router.post('/assignments', authenticateJWT, requireRole(['ADMIN']), examController.assignApplicant);
router.get('/applications', authenticateJWT, requireEssayEvaluationAccess, examController.getAllApplications);
router.get('/applications/:id', authenticateJWT, requireEssayEvaluationAccess, examController.getApplicationDetail);
router.post('/applications/:id/essay-grammar-analysis', authenticateJWT, requireEssayEvaluationAccess, essayGrammarRateLimiter, examController.analyzeEssayGrammar);
router.get('/essay-evaluations', authenticateJWT, requireEssayEvaluationAccess, examController.getAllApplications);
router.get('/essay-evaluations/:id', authenticateJWT, requireEssayEvaluationAccess, examController.getApplicationDetail);
router.post('/essay-evaluations/:id/grammar-analysis', authenticateJWT, requireEssayEvaluationAccess, essayGrammarRateLimiter, examController.analyzeEssayGrammar);

// APPLICANT ONLY: Get applicant status
router.get('/status', authenticateJWT, requireRole(['APPLICANT']), examController.getApplicantStatus);

// ADMIN ONLY: Update a slot
router.put('/slots/:id', authenticateJWT, requireRole(['ADMIN']), examController.updateSlot);

// ADMIN ONLY: Toggle slot active status
router.patch('/slots/:id/status', authenticateJWT, requireRole(['ADMIN']), examController.toggleSlotStatus);

// APPLICANT ONLY: Entrance Exam Reschedule Appeal
router.post('/appeal', authenticateJWT, requireRole(['APPLICANT']), examController.appealMissedExam);

// ADMIN ONLY: Appeal Management
router.get('/appeals', authenticateJWT, requireRole(['ADMIN']), examController.getAppeals);
router.patch('/appeals/:id/approve', authenticateJWT, requireRole(['ADMIN']), examController.approveAppeal);
router.patch('/appeals/:id/reject', authenticateJWT, requireRole(['ADMIN']), examController.rejectAppeal);

// APPLICANT ONLY: Exam Result
router.get('/result', authenticateJWT, requireRole(['APPLICANT']), examController.getExamResult);

// ADMIN ONLY: Exam Scores Management
// UIUX-2E: the legacy grading-queue and score-review READ routes were retired
// together with the Score Management workspace. The mutations below are
// intentionally retained (and keep the /exam/scores namespace).
router.post('/scores/:id/grade', authenticateJWT, requireEssayEvaluationAccess, examController.gradeEssay);
router.post('/scores/:id/finalize', authenticateJWT, requireRole(['ADMIN']), examController.finalizeResult);
router.post('/scores/:id/send-email', authenticateJWT, requireRole(['ADMIN']), examController.confirmResultAndEmail);

export default router;
