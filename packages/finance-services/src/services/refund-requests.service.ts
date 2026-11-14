/**
 * Refund requests (FIN-7.4–7.6): a refund asked for by one finance user and
 * approved by another. `POST /finance/schools/:schoolId/refunds` and its
 * sub-routes. The refund itself is made on the payment
 * (`createRefund` with `refundRequestId`).
 */

import { apiPost } from '@edforge/api-client'
import type { CreateRefundRequestDto, RefundRequest } from '@edforge/types'

export async function createRefundRequest(
  schoolId: string,
  data: CreateRefundRequestDto,
): Promise<RefundRequest> {
  return apiPost<RefundRequest, CreateRefundRequestDto>(`/finance/schools/${schoolId}/refunds`, data)
}

export const refundRequestsService = {
  createRefundRequest,
}
