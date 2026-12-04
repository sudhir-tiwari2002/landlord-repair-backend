import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import type { AuthLandlord } from '../auth/current-landlord.decorator';
import { CurrentLandlord } from '../auth/current-landlord.decorator';
import { ParseObjectIdPipe } from '../common/parse-object-id.pipe';
import { CreateReceiptDto, ListRentQueryDto } from './dto/rent.dto';
import { RentService } from './rent.service';

@Controller()
export class RentController {
  constructor(private readonly rent: RentService) {}

  @Get('rent')
  listMonth(
    @CurrentLandlord() landlord: AuthLandlord,
    @Query() query: ListRentQueryDto,
  ) {
    return this.rent.listMonth(
      landlord.id,
      query.year,
      query.month,
      query.unpaid === true,
    );
  }

  @Get('units/:unitId/rent-lines')
  listForUnit(
    @CurrentLandlord() landlord: AuthLandlord,
    @Param('unitId', ParseObjectIdPipe) unitId: string,
  ) {
    return this.rent.listForUnit(landlord.id, unitId);
  }

  @Post('units/:unitId/rent/:year/:month/receipts')
  addReceipt(
    @CurrentLandlord() landlord: AuthLandlord,
    @Param('unitId', ParseObjectIdPipe) unitId: string,
    @Param('year', ParseIntPipe) year: number,
    @Param('month', ParseIntPipe) month: number,
    @Body() dto: CreateReceiptDto,
  ) {
    return this.rent.addReceipt(landlord.id, unitId, year, month, dto);
  }
}
