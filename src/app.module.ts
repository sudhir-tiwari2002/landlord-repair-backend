import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from './auth/auth.module';
import { ClockModule } from './clock/clock.module';
import { HealthController } from './health.controller';
import { MongoIndexesService } from './mongo-indexes.service';
import { PortfolioModule } from './portfolio/portfolio.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('MONGODB_URI'),
      }),
    }),
    ClockModule,
    AuthModule,
    PortfolioModule,
  ],
  controllers: [HealthController],
  providers: [MongoIndexesService],
})
export class AppModule {}
