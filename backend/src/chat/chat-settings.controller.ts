import { Body, Controller, Get, NotFoundException, Post, Req, Res, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InferSchemaType, Model } from 'mongoose';
import { AuthService } from '../auth/auth.service';
import { AuthGuard, AuthRequest } from '../auth/auth.guard';
import { ShopSchema } from '../user/user.schema';

import { chatSettingsResult, parseChatSelection } from './chat-providers';
type ResponseHeaders = { setHeader(name: string, value: string): void };
@Controller('seller/chatbot-settings') @UseGuards(AuthGuard)
export class ChatSettingsController {
  constructor(private readonly auth: AuthService, @InjectModel('Shop') private readonly shops: Model<InferSchemaType<typeof ShopSchema>>) {}
  @Get()
  async read(@Req() request: AuthRequest, @Res({ passthrough: true }) response: ResponseHeaders) {
    response.setHeader('Cache-Control', 'no-store');
    const owned = await this.auth.ownedShop(request.user);
    const shop = await this.shops.findOne({ _id: owned._id, ownerId: request.user.id, status: 'active' }).select('chatbotModel chatbotProvider').lean();
    if (!shop) throw new NotFoundException('Không tìm thấy shop.');
    return { ...chatSettingsResult(shop.chatbotProvider, shop.chatbotModel), shopId: String(shop._id) };
  }
  @Post()
  async save(@Req() request: AuthRequest, @Body() body: unknown, @Res({ passthrough: true }) response: ResponseHeaders) {
    response.setHeader('Cache-Control', 'no-store');
    const selection = parseChatSelection(body), owned = await this.auth.ownedShop(request.user);
    const shop = await this.shops.findOneAndUpdate({ _id: owned._id, ownerId: request.user.id, status: 'active' },
      { $set: { chatbotModel: selection.model, chatbotProvider: selection.provider }, $inc: { __v: 1 } }, { new: true, runValidators: true }).select('chatbotModel chatbotProvider').lean();
    if (!shop) throw new NotFoundException('Không tìm thấy shop.');
    return { ...chatSettingsResult(shop.chatbotProvider, shop.chatbotModel), shopId: String(shop._id) };
  }
}
