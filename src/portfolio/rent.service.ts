import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { parseIsoDate } from '../common/dates';
import { Clock } from '../clock/clock.service';
import type { CreateReceiptDto } from './dto/rent.dto';
import { presentRentLine } from './presenters';
import {
  RentLine,
  type RentLineDocument,
  type TenancyDocument,
} from './schemas';
import { UnitsService } from './units.service';

@Injectable()
export class RentService {
  constructor(
    @InjectModel(RentLine.name) private readonly rentLines: Model<RentLine>,
    private readonly units: UnitsService,
    private readonly clock: Clock,
  ) {}

  async listMonth(
    landlordId: string,
    year: number | undefined,
    month: number | undefined,
    unpaidOnly: boolean,
  ) {
    const today = this.clock.todayInIndia();
    const resolvedYear = year ?? today.year;
    const resolvedMonth = month ?? today.month;
    assertYearMonth(resolvedYear, resolvedMonth);
    const occupied = await this.units.listOccupied(landlordId);
    const lines = [];
    for (const { unit, tenancy } of occupied) {
      const line = await this.ensureLine(tenancy, resolvedYear, resolvedMonth);
      const presented = presentRentLine(line, unit.label);
      if (unpaidOnly && !presented.unpaid) {
        continue;
      }
      lines.push(presented);
    }
    lines.sort((left, right) => left.unitLabel.localeCompare(right.unitLabel));
    return { year: resolvedYear, month: resolvedMonth, lines };
  }

  async listForUnit(landlordId: string, unitId: string) {
    const unit = await this.units.requireUnit(landlordId, unitId);
    const lines = await this.rentLines
      .find({ landlordId, unitId })
      .sort({ year: 1, month: 1 });
    return {
      lines: lines.map((line) => presentRentLine(line, unit.label)),
    };
  }

  async addReceipt(
    landlordId: string,
    unitId: string,
    year: number,
    month: number,
    input: CreateReceiptDto,
  ) {
    assertYearMonth(year, month);
    const parsed = parseIsoDate(input.date);
    if (!parsed) {
      throw new BadRequestException('date must be a real calendar day');
    }
    if (parsed.year !== year || parsed.month !== month) {
      throw new BadRequestException(
        'Receipt date must fall in that calendar month',
      );
    }
    const unit = await this.units.requireUnit(landlordId, unitId);
    if (unit.occupancy !== 'occupied') {
      throw new BadRequestException('A vacant unit has no rent line');
    }
    const tenancy = await this.units.requireActiveTenancy(unit._id);
    const line = await this.ensureLine(tenancy, year, month);
    const updated = await this.rentLines.findOneAndUpdate(
      { _id: line._id, landlordId },
      {
        $push: {
          receipts: {
            amountRupees: input.amountRupees,
            date: input.date,
            method: input.method,
            reference: input.reference ?? null,
            recordedAt: this.clock.now(),
          },
        },
      },
      { new: true },
    );
    if (!updated) {
      throw new NotFoundException('Rent line not found');
    }
    return presentRentLine(updated, unit.label);
  }

  private async ensureLine(
    tenancy: TenancyDocument,
    year: number,
    month: number,
  ): Promise<RentLineDocument> {
    const existing = await this.rentLines.findOne({
      tenancyId: tenancy._id,
      year,
      month,
    });
    if (existing) {
      return existing;
    }
    try {
      return await this.rentLines.create({
        tenancyId: tenancy._id,
        unitId: tenancy.unitId,
        landlordId: tenancy.landlordId,
        year,
        month,
        amountDueRupees: tenancy.monthlyRentRupees,
        receipts: [],
        createdAt: this.clock.now(),
      });
    } catch (error) {
      if (isDuplicateKey(error)) {
        const raced = await this.rentLines.findOne({
          tenancyId: tenancy._id,
          year,
          month,
        });
        if (raced) {
          return raced;
        }
      }
      throw error;
    }
  }
}

function assertYearMonth(year: number, month: number): void {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new BadRequestException('year is out of range');
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new BadRequestException('month is out of range');
  }
}

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: number }).code === 11000
  );
}
