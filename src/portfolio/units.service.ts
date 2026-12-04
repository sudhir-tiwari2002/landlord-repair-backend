import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomBytes } from 'crypto';
import { Model, Types } from 'mongoose';
import { parseIsoDate } from '../common/dates';
import { Clock } from '../clock/clock.service';
import type { TenancyFieldsDto } from './dto/unit.dto';
import { presentUnit } from './presenters';
import {
  Tenancy,
  Unit,
  type TenancyDocument,
  type UnitDocument,
} from './schemas';

@Injectable()
export class UnitsService {
  constructor(
    @InjectModel(Unit.name) private readonly units: Model<Unit>,
    @InjectModel(Tenancy.name) private readonly tenancies: Model<Tenancy>,
    private readonly clock: Clock,
  ) {}

  async create(
    landlordId: string,
    input: {
      label: string;
      occupancy: 'occupied' | 'vacant';
      tenancy?: TenancyFieldsDto;
    },
  ) {
    if (input.occupancy === 'vacant' && input.tenancy) {
      throw new BadRequestException('A vacant unit has no tenancy');
    }
    if (input.occupancy === 'occupied' && !input.tenancy) {
      throw new BadRequestException('An occupied unit needs a tenancy');
    }
    const unit = await this.units.create({
      landlordId,
      label: input.label,
      occupancy: input.occupancy,
    });
    const tenancy = input.tenancy
      ? await this.insertTenancy(unit, input.tenancy)
      : null;
    return presentUnit(unit, tenancy);
  }

  async list(landlordId: string) {
    const units = await this.units.find({ landlordId }).sort({ label: 1 });
    const tenancies = await this.tenancies.find({
      landlordId,
      endedAt: null,
    });
    const byUnit = new Map(
      tenancies.map((tenancy) => [tenancy.unitId.toString(), tenancy]),
    );
    return {
      units: units.map((unit) =>
        presentUnit(unit, byUnit.get(unit._id.toString()) ?? null),
      ),
    };
  }

  async get(landlordId: string, unitId: string) {
    const unit = await this.requireUnit(landlordId, unitId);
    const tenancy = await this.findActiveTenancy(unit._id);
    return presentUnit(unit, tenancy);
  }

  async update(
    landlordId: string,
    unitId: string,
    input: { label?: string; occupancy?: 'occupied' | 'vacant' },
  ) {
    const unit = await this.requireUnit(landlordId, unitId);
    if (input.label !== undefined) {
      unit.label = input.label;
    }
    if (input.occupancy === 'vacant') {
      await this.endActiveTenancy(unit._id);
      unit.occupancy = 'vacant';
    } else if (input.occupancy === 'occupied') {
      const active = await this.findActiveTenancy(unit._id);
      if (!active) {
        throw new BadRequestException('An occupied unit needs a tenancy');
      }
      unit.occupancy = 'occupied';
    }
    await unit.save();
    const tenancy = await this.findActiveTenancy(unit._id);
    return presentUnit(unit, tenancy);
  }

  async upsertTenancy(
    landlordId: string,
    unitId: string,
    input: TenancyFieldsDto,
  ) {
    this.assertLeaseEndDate(input.leaseEndDate);
    const unit = await this.requireUnit(landlordId, unitId);
    const active = await this.findActiveTenancy(unit._id);
    const dueDay = input.dueDay ?? 1;
    const leaseEndDate = input.leaseEndDate ?? null;
    let tenancy: TenancyDocument;
    if (active) {
      active.tenantName = input.tenantName;
      active.tenantPhone = input.tenantPhone;
      active.monthlyRentRupees = input.monthlyRentRupees;
      active.dueDay = dueDay;
      active.leaseEndDate = leaseEndDate;
      tenancy = await active.save();
    } else {
      tenancy = await this.insertTenancy(unit, input);
    }
    unit.occupancy = 'occupied';
    await unit.save();
    return presentUnit(unit, tenancy);
  }

  async tenantLink(landlordId: string, unitId: string) {
    const unit = await this.requireUnit(landlordId, unitId);
    const tenancy = await this.findActiveTenancy(unit._id);
    if (!tenancy || unit.occupancy !== 'occupied') {
      throw new NotFoundException('This unit has no tenant link');
    }
    return {
      token: tenancy.linkToken,
      path: `/tenant/${tenancy.linkToken}`,
    };
  }

  async requireUnit(landlordId: string, unitId: string): Promise<UnitDocument> {
    const unit = await this.units.findOne({ _id: unitId, landlordId });
    if (!unit) {
      throw new NotFoundException('Unit not found');
    }
    return unit;
  }

  async requireActiveByToken(token: string): Promise<{
    unit: UnitDocument;
    tenancy: TenancyDocument;
  }> {
    const tenancy = await this.tenancies.findOne({
      linkToken: token,
      endedAt: null,
    });
    if (!tenancy) {
      throw new NotFoundException('Tenant link not found');
    }
    const unit = await this.units.findOne({
      _id: tenancy.unitId,
      occupancy: 'occupied',
    });
    if (!unit) {
      throw new NotFoundException('Tenant link not found');
    }
    return { unit, tenancy };
  }

  async requireActiveTenancy(unitId: Types.ObjectId): Promise<TenancyDocument> {
    const tenancy = await this.findActiveTenancy(unitId);
    if (!tenancy) {
      throw new BadRequestException('A vacant unit has no rent line');
    }
    return tenancy;
  }

  async listOccupied(landlordId: string): Promise<
    Array<{ unit: UnitDocument; tenancy: TenancyDocument }>
  > {
    const tenancies = await this.tenancies.find({ landlordId, endedAt: null });
    const units = await this.units.find({
      landlordId,
      occupancy: 'occupied',
      _id: { $in: tenancies.map((tenancy) => tenancy.unitId) },
    });
    const byId = new Map(units.map((unit) => [unit._id.toString(), unit]));
    return tenancies.flatMap((tenancy) => {
      const unit = byId.get(tenancy.unitId.toString());
      return unit ? [{ unit, tenancy }] : [];
    });
  }

  async labelOf(unitId: Types.ObjectId | string): Promise<string> {
    const unit = await this.units.findById(unitId);
    return unit?.label ?? '';
  }

  private async findActiveTenancy(
    unitId: Types.ObjectId,
  ): Promise<TenancyDocument | null> {
    return this.tenancies.findOne({ unitId, endedAt: null });
  }

  private async endActiveTenancy(unitId: Types.ObjectId): Promise<void> {
    await this.tenancies.updateMany(
      { unitId, endedAt: null },
      { $set: { endedAt: this.clock.now() } },
    );
  }

  private async insertTenancy(
    unit: UnitDocument,
    input: TenancyFieldsDto,
  ): Promise<TenancyDocument> {
    this.assertLeaseEndDate(input.leaseEndDate);
    return this.tenancies.create({
      unitId: unit._id,
      landlordId: unit.landlordId,
      tenantName: input.tenantName,
      tenantPhone: input.tenantPhone,
      monthlyRentRupees: input.monthlyRentRupees,
      dueDay: input.dueDay ?? 1,
      leaseEndDate: input.leaseEndDate ?? null,
      linkToken: randomBytes(32).toString('base64url'),
      endedAt: null,
    });
  }

  private assertLeaseEndDate(value: string | null | undefined): void {
    if (value === undefined || value === null) {
      return;
    }
    if (!parseIsoDate(value)) {
      throw new BadRequestException('leaseEndDate must be a real calendar date');
    }
  }
}
