import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({ timestamps: true })
export class Landlord {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, trim: true })
  phone: string;

  @Prop({ unique: true, sparse: true, lowercase: true, trim: true })
  email?: string;

  @Prop({ select: false })
  passwordHash?: string;
}

export type LandlordDocument = HydratedDocument<Landlord>;
export const LandlordSchema = SchemaFactory.createForClass(Landlord);
