import { Controller, Get, Param, Query } from '@nestjs/common';
import { CatalogToolsService } from './catalog-tools.service';

// Read-only public DTOs, shared later with OpenAI function handlers.
@Controller('catalog')
export class CatalogToolsController {
  constructor(private readonly tools: CatalogToolsService) {}

  @Get('search')
  search(@Query() query: Record<string, unknown>) { return this.tools.search(query); }

  @Get('products/:id/knowledge')
  details(@Param('id') id: string) { return this.tools.details(id); }

  @Get('products/:id/availability')
  availability(@Param('id') id: string, @Query('variantId') variantId?: string) {
    return this.tools.availability(id, variantId);
  }
}
