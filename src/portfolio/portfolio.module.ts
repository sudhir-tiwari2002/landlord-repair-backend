import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Landlord, LandlordSchema } from '../landlords/landlord.schema';
import { RentController } from './rent.controller';
import { RentService } from './rent.service';
import { RepairsController } from './repairs.controller';
import { RepairsService } from './repairs.service';
import {
  RentLine,
  RentLineSchema,
  Repair,
  RepairSchema,
  Tenancy,
  TenancySchema,
  Unit,
  UnitSchema,
} from './schemas';
import { TenantController } from './tenant.controller';
import { UnitsController } from './units.controller';
import { UnitsService } from './units.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Landlord.name, schema: LandlordSchema },
      { name: Unit.name, schema: UnitSchema },
      { name: Tenancy.name, schema: TenancySchema },
      { name: Repair.name, schema: RepairSchema },
      { name: RentLine.name, schema: RentLineSchema },
    ]),
  ],
  controllers: [
    UnitsController,
    RepairsController,
    RentController,
    TenantController,
  ],
  providers: [UnitsService, RepairsService, RentService],
})
export class PortfolioModule {}
