export const REPAIR_STATUSES = ['Open', 'In progress', 'Closed'] as const;
export type RepairStatus = (typeof REPAIR_STATUSES)[number];

export const ACTORS = ['tenant', 'landlord'] as const;
export type ActorRole = (typeof ACTORS)[number];

export const OCCUPANCY = ['occupied', 'vacant'] as const;
export type Occupancy = (typeof OCCUPANCY)[number];

export const PHOTO_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
] as const;
