import type { Landlord } from '../landlords/landlord.schema';
import type { MonthPeriod } from './rent-math';
import { calendarMonthPeriod, isUnpaid, receivedTotal } from './rent-math';
import type {
  PhotoMetadata,
  RentLine,
  RentReceipt,
  Repair,
  RepairNote,
  StatusEvent,
  Tenancy,
  Unit,
} from './schemas';

type WithId = { _id: { toString(): string } };

function idOf(value: object): string {
  const record = value as { _id?: { toString(): string } };
  if (!record._id) {
    throw new Error('Missing document id');
  }
  return record._id.toString();
}

function presentPhoto(photo: PhotoMetadata | null | undefined) {
  if (!photo) {
    return null;
  }
  return {
    fileName: photo.fileName,
    contentType: photo.contentType,
    byteSize: photo.byteSize ?? null,
  };
}

export function presentLandlord(landlord: Landlord & WithId) {
  return {
    id: landlord._id.toString(),
    name: landlord.name,
    phone: landlord.phone,
    email: landlord.email,
  };
}

export function presentTenancy(tenancy: Tenancy & WithId) {
  return {
    id: tenancy._id.toString(),
    tenantName: tenancy.tenantName,
    tenantPhone: tenancy.tenantPhone,
    monthlyRentRupees: tenancy.monthlyRentRupees,
    dueDay: tenancy.dueDay,
    leaseEndDate: tenancy.leaseEndDate,
    token: tenancy.linkToken,
    path: `/tenant/${tenancy.linkToken}`,
  };
}

export function presentUnit(
  unit: Unit & WithId,
  tenancy: (Tenancy & WithId) | null,
) {
  return {
    id: unit._id.toString(),
    label: unit.label,
    occupancy: unit.occupancy,
    tenancy: tenancy ? presentTenancy(tenancy) : null,
  };
}

export function presentRepair(repair: Repair & WithId, unitLabel: string) {
  return {
    id: repair._id.toString(),
    unitId: repair.unitId.toString(),
    unitLabel,
    description: repair.description,
    openingPhoto: presentPhoto(repair.openingPhoto),
    openedBy: repair.openedBy,
    openedByName: repair.openedByName,
    status: repair.status,
    statusHistory: repair.statusHistory.map((event: StatusEvent) => ({
      status: event.status,
      at: event.at.toISOString(),
      actor: event.actor,
      actorName: event.actorName,
      photo: presentPhoto(event.photo),
    })),
    notes: repair.notes.map((note: RepairNote) => ({
      id: idOf(note),
      text: note.text,
      photo: presentPhoto(note.photo),
      author: note.author,
      authorName: note.authorName,
      at: note.at.toISOString(),
    })),
    createdAt: repair.createdAt.toISOString(),
    updatedAt: repair.updatedAt.toISOString(),
  };
}

export function presentRentLine(line: RentLine & WithId, unitLabel: string) {
  const amounts = line.receipts.map(
    (receipt: RentReceipt) => receipt.amountRupees,
  );
  const amountReceivedRupees = receivedTotal(amounts);
  const period: MonthPeriod = calendarMonthPeriod(line.year, line.month);
  return {
    id: line._id.toString(),
    unitId: line.unitId.toString(),
    unitLabel,
    tenancyId: line.tenancyId.toString(),
    year: line.year,
    month: line.month,
    period: { startsOn: period.startsOn, endsOn: period.endsOn },
    amountDueRupees: line.amountDueRupees,
    amountReceivedRupees,
    unpaid: isUnpaid(line.amountDueRupees, amountReceivedRupees),
    receipts: line.receipts.map((receipt: RentReceipt) => ({
      id: idOf(receipt),
      amountRupees: receipt.amountRupees,
      date: receipt.date,
      method: receipt.method,
      reference: receipt.reference ?? null,
    })),
  };
}
