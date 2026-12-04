import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { AuthLandlord } from '../auth/current-landlord.decorator';
import { CurrentLandlord } from '../auth/current-landlord.decorator';
import { ParseObjectIdPipe } from '../common/parse-object-id.pipe';
import {
  CreateNoteDto,
  CreateRepairDto,
  ListRepairsQueryDto,
  UpdateStatusDto,
} from './dto/repair.dto';
import { RepairsService } from './repairs.service';

@Controller()
export class RepairsController {
  constructor(private readonly repairs: RepairsService) {}

  @Post('units/:unitId/repairs')
  create(
    @CurrentLandlord() landlord: AuthLandlord,
    @Param('unitId', ParseObjectIdPipe) unitId: string,
    @Body() dto: CreateRepairDto,
  ) {
    return this.repairs.createForLandlord(landlord.id, unitId, dto);
  }

  @Get('repairs')
  list(
    @CurrentLandlord() landlord: AuthLandlord,
    @Query() query: ListRepairsQueryDto,
  ) {
    return this.repairs.list(landlord.id, query);
  }

  @Get('repairs/:id')
  get(
    @CurrentLandlord() landlord: AuthLandlord,
    @Param('id', ParseObjectIdPipe) id: string,
  ) {
    return this.repairs.getForLandlord(landlord.id, id);
  }

  @Patch('repairs/:id/status')
  setStatus(
    @CurrentLandlord() landlord: AuthLandlord,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateStatusDto,
  ) {
    return this.repairs.setStatus(landlord.id, id, dto.status, dto.photo);
  }

  @Post('repairs/:id/notes')
  addNote(
    @CurrentLandlord() landlord: AuthLandlord,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CreateNoteDto,
  ) {
    return this.repairs.addNoteForLandlord(landlord.id, id, dto);
  }
}
