import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Clock } from '../clock/clock.service';
import { Landlord } from '../landlords/landlord.schema';
import { REPAIR_STATUSES, type ActorRole, type RepairStatus } from './constants';
import type { PhotoMetadataDto } from './dto/photo.dto';
import { presentRepair } from './presenters';
import { Repair, type RepairDocument } from './schemas';
import { UnitsService } from './units.service';

type PhotoInput = PhotoMetadataDto | undefined;

@Injectable()
export class RepairsService {
  constructor(
    @InjectModel(Repair.name) private readonly repairs: Model<Repair>,
    @InjectModel(Landlord.name) private readonly landlords: Model<Landlord>,
    private readonly units: UnitsService,
    private readonly clock: Clock,
  ) {}

  async createForLandlord(
    landlordId: string,
    unitId: string,
    input: { description: string; photo: PhotoMetadataDto },
  ) {
    const unit = await this.units.requireUnit(landlordId, unitId);
    const landlord = await this.requireLandlord(landlordId);
    return this.insert({
      unitId: unit._id,
      landlordId: unit.landlordId,
      unitLabel: unit.label,
      description: input.description,
      photo: input.photo,
      openedBy: 'landlord',
      actorName: landlord.name,
    });
  }

  async createForTenant(
    unitId: Types.ObjectId,
    landlordId: Types.ObjectId,
    unitLabel: string,
    actorName: string,
    input: { description: string; photo: PhotoMetadataDto },
  ) {
    return this.insert({
      unitId,
      landlordId,
      unitLabel,
      description: input.description,
      photo: input.photo,
      openedBy: 'tenant',
      actorName,
    });
  }

  async list(
    landlordId: string,
    query: { openWork?: boolean; unitId?: string },
  ) {
    if (query.unitId) {
      await this.units.requireUnit(landlordId, query.unitId);
    }
    const filter: Record<string, unknown> = { landlordId };
    if (query.unitId) {
      filter.unitId = query.unitId;
    }
    if (query.openWork) {
      filter.status = { $in: ['Open', 'In progress'] };
    }
    const repairs = await this.repairs.find(filter).sort({ createdAt: 1 });
    return { repairs: await this.withLabels(repairs) };
  }

  async listForUnit(unitId: Types.ObjectId) {
    const repairs = await this.repairs.find({ unitId }).sort({ createdAt: 1 });
    const label = await this.units.labelOf(unitId);
    return repairs.map((repair) => presentRepair(repair, label));
  }

  async getForLandlord(landlordId: string, repairId: string) {
    const repair = await this.repairs.findOne({ _id: repairId, landlordId });
    if (!repair) {
      throw new NotFoundException('Repair not found');
    }
    return presentRepair(repair, await this.units.labelOf(repair.unitId));
  }

  async getForUnit(unitId: Types.ObjectId, repairId: string) {
    const repair = await this.repairs.findOne({ _id: repairId, unitId });
    if (!repair) {
      throw new NotFoundException('Repair not found');
    }
    return presentRepair(repair, await this.units.labelOf(unitId));
  }

  async setStatus(
    landlordId: string,
    repairId: string,
    status: RepairStatus,
    photo: PhotoInput,
  ) {
    if (!REPAIR_STATUSES.includes(status)) {
      throw new BadRequestException(
        'Status must be Open, In progress, or Closed',
      );
    }
    const repair = await this.repairs.findOne({ _id: repairId, landlordId });
    if (!repair) {
      throw new NotFoundException('Repair not found');
    }
    if (repair.status === status) {
      throw new BadRequestException(`Status is already ${status}`);
    }
    const landlord = await this.requireLandlord(landlordId);
    const now = this.clock.now();
    repair.status = status;
    repair.statusHistory.push({
      status,
      actor: 'landlord',
      actorName: landlord.name,
      at: now,
      photo: photo ? toStoredPhoto(photo) : null,
    });
    repair.updatedAt = now;
    await repair.save();
    return presentRepair(repair, await this.units.labelOf(repair.unitId));
  }

  async addNoteForLandlord(
    landlordId: string,
    repairId: string,
    input: { text: string; photo?: PhotoMetadataDto },
  ) {
    const landlord = await this.requireLandlord(landlordId);
    return this.addNote(
      { _id: repairId, landlordId },
      {
        author: 'landlord',
        authorName: landlord.name,
        text: input.text,
        photo: input.photo,
      },
    );
  }

  async addNoteForTenant(
    unitId: Types.ObjectId,
    repairId: string,
    input: { text: string; photo?: PhotoMetadataDto; authorName: string },
  ) {
    return this.addNote(
      { _id: repairId, unitId },
      {
        author: 'tenant',
        authorName: input.authorName,
        text: input.text,
        photo: input.photo,
      },
    );
  }

  private async insert(input: {
    unitId: Types.ObjectId;
    landlordId: Types.ObjectId;
    unitLabel: string;
    description: string;
    photo: PhotoMetadataDto;
    openedBy: ActorRole;
    actorName: string;
  }) {
    const now = this.clock.now();
    const repair = await this.repairs.create({
      unitId: input.unitId,
      landlordId: input.landlordId,
      description: input.description,
      openingPhoto: toStoredPhoto(input.photo),
      openedBy: input.openedBy,
      openedByName: input.actorName,
      status: 'Open',
      statusHistory: [
        {
          status: 'Open',
          actor: input.openedBy,
          actorName: input.actorName,
          at: now,
          photo: null,
        },
      ],
      notes: [],
      createdAt: now,
      updatedAt: now,
    });
    return presentRepair(repair, input.unitLabel);
  }

  private async addNote(
    filter: Record<string, unknown>,
    input: {
      author: ActorRole;
      authorName: string;
      text: string;
      photo?: PhotoMetadataDto;
    },
  ) {
    const repair = await this.repairs.findOne(filter);
    if (!repair) {
      throw new NotFoundException('Repair not found');
    }
    const now = this.clock.now();
    repair.notes.push({
      author: input.author,
      authorName: input.authorName,
      text: input.text,
      photo: input.photo ? toStoredPhoto(input.photo) : null,
      at: now,
    });
    repair.updatedAt = now;
    repair.markModified('notes');
    await repair.save();
    return presentRepair(repair, await this.units.labelOf(repair.unitId));
  }

  private async withLabels(repairs: RepairDocument[]) {
    const labels = new Map<string, string>();
    const presented = [];
    for (const repair of repairs) {
      const key = repair.unitId.toString();
      let label = labels.get(key);
      if (label === undefined) {
        label = await this.units.labelOf(repair.unitId);
        labels.set(key, label);
      }
      presented.push(presentRepair(repair, label));
    }
    return presented;
  }

  private async requireLandlord(landlordId: string) {
    const landlord = await this.landlords.findById(landlordId);
    if (!landlord) {
      throw new NotFoundException('Landlord not found');
    }
    return landlord;
  }
}

function toStoredPhoto(photo: PhotoMetadataDto) {
  return {
    fileName: photo.fileName,
    contentType: photo.contentType,
    ...(photo.byteSize !== undefined ? { byteSize: photo.byteSize } : {}),
  };
}
