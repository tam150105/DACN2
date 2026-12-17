import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import {
  ShippingQuoteRequestDto,
  ShippingService,
} from './shipping.service';

@Controller(['api/v1/shipping', 'shipping'])
export class ShippingController {
  constructor(private readonly shippingService: ShippingService) {}

  @Get('places/autocomplete')
  async autocomplete(@Query('q') q = '') {
    return this.shippingService.autocompletePlaces(q);
  }

  @Get('places/geocode')
  async geocode(
    @Query('placeId') placeId?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
  ) {
    const parsedLat = lat !== undefined && lat !== '' ? Number(lat) : undefined;
    const parsedLng = lng !== undefined && lng !== '' ? Number(lng) : undefined;
    return this.shippingService.geocodePlace({
      placeId,
      lat: parsedLat,
      lng: parsedLng,
    });
  }

  @Post('quote')
  @HttpCode(HttpStatus.OK)
  async quote(@Body() body: ShippingQuoteRequestDto) {
    return this.shippingService.quoteShipping(body);
  }
}
