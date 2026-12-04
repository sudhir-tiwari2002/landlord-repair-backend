import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import type { AuthLandlord } from '../auth/current-landlord.decorator';
import { CurrentLandlord } from '../auth/current-landlord.decorator';
import { ParseObjectIdPipe } from '../common/parse-object-id.pipe';
import { CreateUnitDto, TenancyFieldsDto, UpdateUnitDto } from './dto/unit.dto';
import { RepairsService } from './repairs.service';
import { RentService } from './rent.service';
import { UnitsService } from './units.service';

@Controller('units')
export class UnitsController {
  constructor(
    private readonly units: UnitsService,
    private readonly repairs: RepairsService,
    private readonly rent: RentService,
  ) {}

  @Post()
  create(@CurrentLandlord() landlord: AuthLandlord, @Body() dto: CreateUnitDto) {
    return this.units.create(landlord.id, dto);
  }

  @Get()
  list(@CurrentLandlord() landlord: AuthLandlord) {
    return this.units.list(landlord.id);
  }

  @Get(':id')
  async get(
    @CurrentLandlord() landlord: AuthLandlord,
    @Param('id', ParseObjectIdPipe) id: string,
  ) {
    const unit = await this.units.get(landlord.id, id);
    const [repairs, rentLines] = await Promise.all([
      this.repairs.list(landlord.id, { unitId: id }),
      this.rent.listForUnit(landlord.id, id),
    ]);
    return {
      ...unit,
      repairs: repairs.repairs,
      rentLines: rentLines.lines,
    };
  }

  @Patch(':id')
  update(
    @CurrentLandlord() landlord: AuthLandlord,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateUnitDto,
  ) {
    return this.units.update(landlord.id, id, dto);
  }

  @Put(':id/tenancy')
  upsertTenancy(
    @CurrentLandlord() landlord: AuthLandlord,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: TenancyFieldsDto,
  ) {
    return this.units.upsertTenancy(landlord.id, id, dto);
  }

  @Get(':id/tenant-link')
  tenantLink(
    @CurrentLandlord() landlord: AuthLandlord,
    @Param('id', ParseObjectIdPipe) id: string,
  ) {
    return this.units.tenantLink(landlord.id, id);
  }
}
