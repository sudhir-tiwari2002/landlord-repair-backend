import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { compare, hash } from 'bcryptjs';
import { Model } from 'mongoose';
import { presentLandlord } from '../portfolio/presenters';
import { Landlord, type LandlordDocument } from '../landlords/landlord.schema';
import type { LoginDto, RegisterDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(Landlord.name)
    private readonly landlords: Model<Landlord>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const passwordHash = await hash(dto.password, this.rounds());
    try {
      const landlord = await this.landlords.create({
        name: dto.name,
        phone: dto.phone,
        email: dto.email,
        passwordHash,
      });
      return this.session(landlord);
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new ConflictException('An account with this email already exists');
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    if (dto.phone) {
      if (!dto.name) {
        throw new BadRequestException('Enter your name.');
      }
      return this.loginWithPhone(dto.name, dto.phone);
    }
    if (dto.email && dto.password) {
      return this.loginWithEmail(dto.email, dto.password);
    }
    throw new BadRequestException('Enter your name and phone.');
  }

  private async loginWithPhone(name: string, phone: string) {
    let landlord = await this.landlords.findOne({ phone });
    if (!landlord) {
      landlord = await this.landlords.create({ name, phone });
    } else if (landlord.name !== name) {
      landlord.name = name;
      await landlord.save();
    }
    return this.session(landlord);
  }

  private async loginWithEmail(email: string, password: string) {
    const landlord = await this.landlords
      .findOne({ email })
      .select('+passwordHash');
    if (!landlord?.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const matches = await compare(password, landlord.passwordHash);
    if (!matches) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.session(landlord);
  }

  private session(landlord: LandlordDocument) {
    const accessToken = this.jwt.sign({
      sub: landlord._id.toString(),
      email: landlord.email ?? undefined,
      phone: landlord.phone,
    });
    return {
      accessToken,
      landlord: presentLandlord(landlord),
    };
  }

  private rounds(): number {
    const parsed = Number(this.config.get<string>('BCRYPT_ROUNDS', '10'));
    if (!Number.isInteger(parsed) || parsed < 4 || parsed > 15) {
      return 10;
    }
    return parsed;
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
