import { Request } from 'express';
import { getCoachChatReply, GeminiRequestError } from '../services/coachChatService';
import logger from '../utils/logger';
import { CoachChatInput } from '../services/coachChatService';
import { ApiResponse, AuthenticatedRequest } from '../types/api';
import { coachChatValidation, validateInput } from '../utils/validation';
import { getAuthenticatedUserId } from '../middleware/auth';

export const aiHandlers = {
  coachChat: async (_c: unknown, req: Request, res: ApiResponse) => {
    try {
      const authenticatedRequest = req as AuthenticatedRequest;
      const input = validateInput<CoachChatInput>(coachChatValidation, req.body);
      const reply = await getCoachChatReply({
        ...input,
        userId: getAuthenticatedUserId(authenticatedRequest),
      });

      return res.status(200).json({
        reply,
        model: process.env['GEMINI_MODEL'] || 'gemini-2.5-flash',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate coach response';
      const upstreamStatus = error instanceof GeminiRequestError ? error.status : undefined;

      let statusCode = 500;
      let details = message;
      if (message.includes('GEMINI_API_KEY is not configured')) {
        statusCode = 503;
      } else if (upstreamStatus === 429) {
        statusCode = 429;
        details =
          'The coach is handling too many requests right now. Please wait a moment and try again.';
      } else if (upstreamStatus !== undefined && upstreamStatus >= 500) {
        statusCode = 503;
        details = 'The coach service is temporarily overloaded. Please try again in a few seconds.';
      }

      logger.warn('Coach chat failed', {
        statusCode,
        upstreamStatus,
        message,
      });

      return res.status(statusCode).json({
        error: 'Coach chat failed',
        details,
      });
    }
  },
};
