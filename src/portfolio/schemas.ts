import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import type { ActorRole, Occupancy, RepairStatus } from './constants';

@Schema({ _id: false })
export class PhotoMetadata {
  @Prop({ required: true, trim: true })
  fileName: string;

  @Prop({ required: true })
  contentType: string;

  @Prop({ type: Number, required: false })
  byteSize?: number;
}

export const PhotoMetadataSchema = SchemaFactory.createForClass(PhotoMetadata);

@Schema({ timestamps: true })
export class Unit {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Landlord', required: true, index: true })
  landlordId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  label: string;

  @Prop({ required: true, enum: ['occupied', 'vacant'] })
  occupancy: Occupancy;
}

export type UnitDocument = HydratedDocument<Unit>;
export const UnitSchema = SchemaFactory.createForClass(Unit);

@Schema({ timestamps: true })
export class Tenancy {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Unit', required: true })
  unitId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Landlord', required: true, index: true })
  landlordId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  tenantName: string;

  @Prop({ required: true, trim: true })
  tenantPhone: string;

  @Prop({ required: true, min: 1 })
  monthlyRentRupees: number;

  @Prop({ required: true, min: 1, max: 31 })
  dueDay: number;

  @Prop({ type: String, default: null })
  leaseEndDate: string | null;

  @Prop({ required: true, unique: true })
  linkToken: string;

  @Prop({ type: Date, default: null })
  endedAt: Date | null;
}

export type TenancyDocument = HydratedDocument<Tenancy>;
export const TenancySchema = SchemaFactory.createForClass(Tenancy);
TenancySchema.index(
  { unitId: 1 },
  { unique: true, partialFilterExpression: { endedAt: null } },
);

@Schema({ _id: false })
export class StatusEvent {
  @Prop({ required: true, enum: ['Open', 'In progress', 'Closed'] })
  status: RepairStatus;

  @Prop({ required: true, enum: ['tenant', 'landlord'] })
  actor: ActorRole;

  @Prop({ required: true })
  actorName: string;

  @Prop({ required: true })
  at: Date;

  @Prop({ type: PhotoMetadataSchema, required: false })
  photo?: PhotoMetadata | null;
}

export const StatusEventSchema = SchemaFactory.createForClass(StatusEvent);

@Schema({ _id: true })
export class RepairNote {
  @Prop({ required: true, enum: ['tenant', 'landlord'] })
  author: ActorRole;

  @Prop({ required: true })
  authorName: string;

  @Prop({ required: true })
  text: string;

  @Prop({ type: PhotoMetadataSchema, required: false })
  photo?: PhotoMetadata | null;

  @Prop({ required: true })
  at: Date;
}

export const RepairNoteSchema = SchemaFactory.createForClass(RepairNote);

@Schema({ timestamps: false })
export class Repair {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Unit', required: true, index: true })
  unitId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Landlord', required: true, index: true })
  landlordId: Types.ObjectId;

  @Prop({ required: true })
  description: string;

  @Prop({ type: PhotoMetadataSchema, required: true })
  openingPhoto: PhotoMetadata;

  @Prop({ required: true, enum: ['tenant', 'landlord'] })
  openedBy: ActorRole;

  @Prop({ required: true })
  openedByName: string;

  @Prop({
    required: true,
    enum: ['Open', 'In progress', 'Closed'],
    index: true,
  })
  status: RepairStatus;

  @Prop({ type: [StatusEventSchema], default: [] })
  statusHistory: StatusEvent[];

  @Prop({ type: [RepairNoteSchema], default: [] })
  notes: RepairNote[];

  @Prop({ required: true })
  createdAt: Date;

  @Prop({ required: true })
  updatedAt: Date;
}

export type RepairDocument = HydratedDocument<Repair>;
export const RepairSchema = SchemaFactory.createForClass(Repair);

@Schema({ _id: true })
export class RentReceipt {
  @Prop({ required: true, min: 1 })
  amountRupees: number;

  @Prop({ required: true })
  date: string;

  @Prop({ required: true })
  method: string;

  @Prop({ type: String, default: null })
  reference: string | null;

  @Prop({ required: true })
  recordedAt: Date;
}

export const RentReceiptSchema = SchemaFactory.createForClass(RentReceipt);

@Schema({ timestamps: false })
export class RentLine {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Tenancy', required: true })
  tenancyId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Unit', required: true, index: true })
  unitId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Landlord', required: true, index: true })
  landlordId: Types.ObjectId;

  @Prop({ required: true })
  year: number;

  @Prop({ required: true, min: 1, max: 12 })
  month: number;

  @Prop({ required: true, min: 1 })
  amountDueRupees: number;

  @Prop({ type: [RentReceiptSchema], default: [] })
  receipts: RentReceipt[];

  @Prop({ required: true })
  createdAt: Date;
}

export type RentLineDocument = HydratedDocument<RentLine>;
export const RentLineSchema = SchemaFactory.createForClass(RentLine);
RentLineSchema.index({ tenancyId: 1, year: 1, month: 1 }, { unique: true });
