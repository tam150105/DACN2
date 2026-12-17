import { Controller, Get, Header, Param, ParseIntPipe, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, Roles, RolesGuard } from '../auth/roles.guard';
import { AdminReviewEvidenceService } from './admin-review-evidence.service';

@Controller('api/v1/admin/review-evidence')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminReviewEvidenceController {
  constructor(private readonly evidence: AdminReviewEvidenceService) {}

  @Get(':reviewId')
  @Header('Cache-Control', 'no-store')
  get(
    @Param('reviewId') reviewId: string,
    @Query('revision', new ParseIntPipe({ optional: true })) revision?: number,
    @Query('expectedRevision', new ParseIntPipe({ optional: true })) expectedRevision?: number,
  ) {
    return this.evidence.getEvidence(reviewId, { revision, expectedRevision, manualInspection: true });
  }
}
