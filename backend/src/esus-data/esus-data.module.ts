import { Module } from '@nestjs/common';
import { EsusDataClient } from './esus-data.client';
import { EsusDataController } from './esus-data.controller';
import { EsusDataService } from './esus-data.service';

@Module({
  controllers: [EsusDataController],
  providers: [EsusDataService, { provide: EsusDataClient, useFactory: () => new EsusDataClient() }],
})
export class EsusDataModule {}
