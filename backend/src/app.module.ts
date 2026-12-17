import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { DatabaseModule } from './database/database.module';
import { CatalogController } from './catalog/catalog.controller';
import { ReviewController } from './review/review.controller';
import { ProductAiService } from './analytics/product-ai.service';
import { ProductAiController } from './analytics/product-ai.controller';
import { CatalogToolsService } from './catalog/catalog-tools.service';
import { CatalogToolsController } from './catalog/catalog-tools.controller';
import { AuthService } from './auth/auth.service';
import { AuthGuard, AuthAttemptGuard } from './auth/auth.guard';
import { AuthController, SellerController } from './auth/auth.controller';
import { ChatSettingsController } from './chat/chat-settings.controller';
import { ChatController, ChatLimiter } from './chat/chat.controller';
import { PublicShopsController, SellerStorefrontController } from './catalog/storefront.controller';

@Controller()
class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}
  @Get('health')
  async health() {
    try {
      if (!this.connection.db) throw new Error('Disconnected');
      await this.connection.db.admin().ping();
      return { status: 'ok', database: 'mongodb' };
    } catch {
      throw new ServiceUnavailableException('MongoDB chưa sẵn sàng.');
    }
  }
}
@Module({ imports: [DatabaseModule], controllers: [HealthController, CatalogController, CatalogToolsController, PublicShopsController, SellerStorefrontController, ReviewController, ProductAiController, AuthController, SellerController, ChatSettingsController, ChatController], providers:[ProductAiService, CatalogToolsService, AuthService, AuthGuard, AuthAttemptGuard, ChatLimiter] })
export class AppModule {}
