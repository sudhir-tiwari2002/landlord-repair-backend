import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { ParseObjectIdPipe } from '../common/parse-object-id.pipe';
import { Public } from '../auth/public.decorator';
import { CreateNoteDto, CreateRepairDto } from './dto/repair.dto';
import { RepairsService } from './repairs.service';
import { UnitsService } from './units.service';

@Public()
@Controller('tenant')
export class TenantController {
  constructor(
    private readonly units: UnitsService,
    private readonly repairs: RepairsService,
  ) {}

  @Get(':token')
  async inbox(@Param('token') token: string) {
    const { unit } = await this.requireLink(token);
    const repairs = await this.repairs.listForUnit(unit._id);
    return {
      unit: { id: unit._id.toString(), label: unit.label },
      repairs,
    };
  }

  @Post(':token/repairs')
  async createRepair(
    @Param('token') token: string,
    @Body() dto: CreateRepairDto,
  ) {
    const { unit, tenancy } = await this.requireLink(token);
    return this.repairs.createForTenant(
      unit._id,
      unit.landlordId,
      unit.label,
      tenancy.tenantName,
      dto,
    );
  }

  @Get(':token/repairs/:repairId')
  async getRepair(
    @Param('token') token: string,
    @Param('repairId', ParseObjectIdPipe) repairId: string,
  ) {
    const { unit } = await this.requireLink(token);
    return this.repairs.getForUnit(unit._id, repairId);
  }

  @Post(':token/repairs/:repairId/notes')
  async addNote(
    @Param('token') token: string,
    @Param('repairId', ParseObjectIdPipe) repairId: string,
    @Body() dto: CreateNoteDto,
  ) {
    const { unit, tenancy } = await this.requireLink(token);
    return this.repairs.addNoteForTenant(unit._id, repairId, {
      text: dto.text,
      photo: dto.photo,
      authorName: tenancy.tenantName,
    });
  }

  private async requireLink(token: string) {
    if (!/^[A-Za-z0-9_-]{20,}$/.test(token)) {
      throw new NotFoundException('Tenant link not found');
    }
    return this.units.requireActiveByToken(token);
  }
}
