import { Injectable } from '@nestjs/common';
import { indiaDate, type IndiaDate } from '../common/dates';

@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }

  todayInIndia(): IndiaDate {
    return indiaDate(this.now());
  }
}
