import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { modelDefinitions, mongoUri } from './models';

@Module({
  imports: [
    MongooseModule.forRootAsync({ useFactory: () => ({
      uri: mongoUri(), autoIndex: false, serverSelectionTimeoutMS: 5000,
    }) }),
    MongooseModule.forFeature(modelDefinitions),
  ],
  exports: [MongooseModule],
})
export class DatabaseModule {}
