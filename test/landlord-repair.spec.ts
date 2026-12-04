import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { Clock } from '../src/clock/clock.service';
import { configureApp } from '../src/configure-app';

const NOW = '2026-12-04T04:30:00.000Z';

class FixedClock extends Clock {
  override now(): Date {
    return new Date(NOW);
  }
}

type RepairBody = {
  id: string;
  unitId: string;
  unitLabel: string;
  description: string;
  openingPhoto: { fileName: string; contentType: string; byteSize: number | null };
  openedBy: string;
  openedByName: string;
  status: string;
  statusHistory: Array<{
    status: string;
    at: string;
    actor: string;
    actorName: string;
    photo: { fileName: string } | null;
  }>;
  notes: Array<{
    id: string;
    text: string;
    author: string;
    authorName: string;
    at: string;
    photo: { fileName: string } | null;
  }>;
};

type RentLineBody = {
  id: string;
  unitId: string;
  unitLabel: string;
  year: number;
  month: number;
  period: { startsOn: string; endsOn: string };
  amountDueRupees: number;
  amountReceivedRupees: number;
  unpaid: boolean;
  receipts: Array<{
    amountRupees: number;
    date: string;
    method: string;
    reference: string | null;
  }>;
};

describe('landlord repair API', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let token: string;
  let u1: string;
  let u2: string;
  let vacant: string;
  let tenantPath: string;
  let tenantRepair: RepairBody;
  let landlordOpenRepair: RepairBody;
  let vacantRepair: RepairBody;

  const photo = (fileName: string) => ({
    fileName,
    contentType: 'image/jpeg',
    byteSize: 2048,
  });

  const auth = () => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri();
    process.env.JWT_SECRET = 'test-jwt-secret';
    process.env.JWT_EXPIRES_IN = '1h';
    process.env.BCRYPT_ROUNDS = '4';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(Clock)
      .useValue(new FixedClock())
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  }, 180_000);

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  function server() {
    return request(app.getHttpServer());
  }

  it('logs in with the name and phone the web app sends', async () => {
    const first = await server()
      .post('/auth/login')
      .send({ name: 'sudhir', phone: '9359425854' })
      .expect(200);

    expect(first.body.accessToken).toEqual(expect.any(String));
    expect(first.body.landlord).toEqual({
      id: expect.any(String),
      name: 'sudhir',
      phone: '9359425854',
    });

    const again = await server()
      .post('/auth/login')
      .send({ name: 'sudhir', phone: '9359425854' })
      .expect(200);
    expect(again.body.landlord.id).toBe(first.body.landlord.id);
  });

  it('GET /health needs no login', async () => {
    const response = await server().get('/health').expect(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('TC-30 registers one landlord and rejects a second account with the same email', async () => {
    const created = await server()
      .post('/auth/register')
      .send({
        name: 'L',
        phone: '9800000000',
        email: 'l@example.com',
        password: 'correct-horse',
      })
      .expect(201);

    token = created.body.accessToken;
    expect(created.body.landlord).toEqual({
      id: expect.any(String),
      name: 'L',
      phone: '9800000000',
      email: 'l@example.com',
    });
    expect(created.body.landlord.passwordHash).toBeUndefined();

    await server()
      .post('/auth/register')
      .send({
        name: 'L',
        phone: '9800000000',
        email: 'l@example.com',
        password: 'correct-horse',
      })
      .expect(409);

    const loggedIn = await server()
      .post('/auth/login')
      .send({ email: 'l@example.com', password: 'correct-horse' })
      .expect(200);
    token = loggedIn.body.accessToken;

    await server().get('/units').expect(401);
  });

  it('TC-19 and TC-30 store the unit, default the due day to the 1st, then save day 10', async () => {
    const created = await server()
      .post('/units')
      .set(auth())
      .send({
        label: 'B-204, Andheri',
        occupancy: 'occupied',
        tenancy: {
          tenantName: 'Meera Shah',
          tenantPhone: '9811111111',
          monthlyRentRupees: 15000,
        },
      })
      .expect(201);

    u1 = created.body.id;
    expect(created.body.occupancy).toBe('occupied');
    expect(created.body.tenancy.monthlyRentRupees).toBe(15000);
    expect(created.body.tenancy.dueDay).toBe(1);
    expect(created.body.tenancy.leaseEndDate).toBeNull();
    tenantPath = created.body.tenancy.path;
    expect(tenantPath).toBe(`/tenant/${created.body.tenancy.token}`);

    const updated = await server()
      .put(`/units/${u1}/tenancy`)
      .set(auth())
      .send({
        tenantName: 'Meera Shah',
        tenantPhone: '9811111111',
        monthlyRentRupees: 15000,
        dueDay: 10,
        leaseEndDate: '2027-11-30',
      })
      .expect(200);

    expect(updated.body.tenancy.dueDay).toBe(10);
    expect(updated.body.tenancy.monthlyRentRupees).toBe(15000);
    expect(updated.body.tenancy.leaseEndDate).toBe('2027-11-30');
    expect(updated.body.tenancy.path).toBe(tenantPath);

    await server().post(`/units/${u1}/send-link`).set(auth()).expect(404);
  });

  it('TC-08 and TC-30 add the second occupied unit and a vacant unit with no link', async () => {
    const second = await server()
      .post('/units')
      .set(auth())
      .send({
        label: 'A-12, Andheri',
        occupancy: 'occupied',
        tenancy: {
          tenantName: 'Ravi Nair',
          tenantPhone: '9822222222',
          monthlyRentRupees: 12000,
          dueDay: 5,
        },
      })
      .expect(201);
    u2 = second.body.id;

    const empty = await server()
      .post('/units')
      .set(auth())
      .send({ label: 'C-3, Andheri', occupancy: 'vacant' })
      .expect(201);
    vacant = empty.body.id;
    expect(empty.body.tenancy).toBeNull();
    expect(empty.body.occupancy).toBe('vacant');

    await server().get(`/units/${vacant}/tenant-link`).set(auth()).expect(404);
    await server()
      .post('/units')
      .set(auth())
      .send({
        label: 'C-3, Andheri',
        occupancy: 'vacant',
        tenancy: {
          tenantName: 'Nobody',
          tenantPhone: '9833333333',
          monthlyRentRupees: 1000,
        },
      })
      .expect(400);
  });

  it('keeps another landlord out of this portfolio', async () => {
    const other = await server()
      .post('/auth/register')
      .send({
        name: 'Other',
        phone: '9844444444',
        email: 'other@example.com',
        password: 'correct-horse',
      })
      .expect(201);

    await server()
      .get(`/units/${u1}`)
      .set({ Authorization: `Bearer ${other.body.accessToken}` })
      .expect(404);

    const ownList = await server().get('/units').set(auth()).expect(200);
    expect(ownList.body.units.map((unit: { label: string }) => unit.label)).toEqual([
      'A-12, Andheri',
      'B-204, Andheri',
      'C-3, Andheri',
    ]);
  });

  it('TC-03 rejects a repair that has no photo', async () => {
    const before = await server().get('/repairs').set(auth()).expect(200);
    await server()
      .post(`${tenantPath}/repairs`)
      .send({ description: 'No water in the kitchen tap.' })
      .expect(400);
    const after = await server().get('/repairs').set(auth()).expect(200);
    expect(after.body.repairs).toHaveLength(before.body.repairs.length);
  });

  it('TC-02 and TC-04 file one Open repair with a photo from the tenant link', async () => {
    const created = await server()
      .post(`${tenantPath}/repairs`)
      .send({
        description: 'There is a smell from the drain and no water.',
        photo: photo('room.jpg'),
      })
      .expect(201);

    tenantRepair = created.body as RepairBody;
    expect(tenantRepair.status).toBe('Open');
    expect(tenantRepair.unitId).toBe(u1);
    expect(tenantRepair.unitLabel).toBe('B-204, Andheri');
    expect(tenantRepair.openedBy).toBe('tenant');
    expect(tenantRepair.openedByName).toBe('Meera Shah');
    expect(tenantRepair.openingPhoto).toEqual({
      fileName: 'room.jpg',
      contentType: 'image/jpeg',
      byteSize: 2048,
    });
    expect(tenantRepair.statusHistory).toEqual([
      {
        status: 'Open',
        at: NOW,
        actor: 'tenant',
        actorName: 'Meera Shah',
        photo: null,
      },
    ]);

    const listed = await server().get('/repairs').set(auth()).expect(200);
    expect(listed.body.repairs.map((repair: RepairBody) => repair.id)).toContain(
      tenantRepair.id,
    );
  });

  it('TC-07 and TC-09 show only this unit, with no rent and no second login', async () => {
    const u2Repair = await server()
      .post(`/units/${u2}/repairs`)
      .set(auth())
      .send({
        description: 'Bedroom window latch is loose.',
        photo: photo('window.jpg'),
      })
      .expect(201);

    const first = await server().get(tenantPath).expect(200);
    const second = await server().get(tenantPath).expect(200);
    expect(first.body.unit).toEqual({ id: u1, label: 'B-204, Andheri' });
    expect(first.body).not.toHaveProperty('rentLines');
    expect(first.body).not.toHaveProperty('tenancy');
    expect(first.body.repairs.map((repair: RepairBody) => repair.id)).toEqual([
      tenantRepair.id,
    ]);
    expect(second.body.repairs.map((repair: RepairBody) => repair.id)).toEqual([
      tenantRepair.id,
    ]);
    expect(JSON.stringify(first.body)).not.toContain(u2Repair.body.id);
    expect(JSON.stringify(first.body)).not.toContain(vacant);

    await server().post(`${tenantPath}/accounts`).expect(404);
    await server().post(`${tenantPath}/occupants`).expect(404);
  });

  it('TC-05 and TC-06 add a follow-up photo as a note and leave the status Open', async () => {
    const noted = await server()
      .post(`${tenantPath}/repairs/${tenantRepair.id}/notes`)
      .send({
        text: 'The smell is stronger in the evening.',
        photo: photo('follow-up.jpg'),
      })
      .expect(201);

    tenantRepair = noted.body as RepairBody;
    expect(tenantRepair.status).toBe('Open');
    expect(tenantRepair.openingPhoto.fileName).toBe('room.jpg');
    expect(tenantRepair.notes).toHaveLength(1);
    expect(tenantRepair.notes[0]).toMatchObject({
      text: 'The smell is stronger in the evening.',
      author: 'tenant',
      authorName: 'Meera Shah',
      at: NOW,
      photo: { fileName: 'follow-up.jpg' },
    });

    const listed = await server().get('/repairs').set(auth()).expect(200);
    const same = listed.body.repairs.filter(
      (repair: RepairBody) => repair.openingPhoto.fileName === 'room.jpg',
    );
    expect(same).toHaveLength(1);
  });

  it('TC-17 and TC-18 ignore tenant status changes and any status outside the three', async () => {
    await server()
      .patch(`${tenantPath}/repairs/${tenantRepair.id}/status`)
      .send({ status: 'Closed' })
      .expect(404);
    await server()
      .patch(`/repairs/${tenantRepair.id}/status`)
      .send({ status: 'In progress' })
      .expect(401);
    await server()
      .patch(`/repairs/${tenantRepair.id}/status`)
      .set(auth())
      .send({ status: 'Assigned' })
      .expect(400);
    await server()
      .patch(`/repairs/${tenantRepair.id}/status`)
      .set(auth())
      .send({ status: 'In progress', assignee: 'plumber' })
      .expect(400);

    const unchanged = await server()
      .get(`${tenantPath}/repairs/${tenantRepair.id}`)
      .expect(200);
    expect(unchanged.body.status).toBe('Open');
  });

  it('TC-11 records the landlord note and the move to In progress', async () => {
    const noted = await server()
      .post(`/repairs/${tenantRepair.id}/notes`)
      .set(auth())
      .send({ text: 'Plumber is coming tomorrow morning.' })
      .expect(201);
    expect(noted.body.status).toBe('Open');
    expect(noted.body.notes[1]).toMatchObject({
      author: 'landlord',
      authorName: 'L',
      at: NOW,
      text: 'Plumber is coming tomorrow morning.',
      photo: null,
    });

    const progressed = await server()
      .patch(`/repairs/${tenantRepair.id}/status`)
      .set(auth())
      .send({ status: 'In progress' })
      .expect(200);
    tenantRepair = progressed.body as RepairBody;
    expect(tenantRepair.status).toBe('In progress');
    expect(tenantRepair.statusHistory[1]).toEqual({
      status: 'In progress',
      at: NOW,
      actor: 'landlord',
      actorName: 'L',
      photo: null,
    });
  });

  it('TC-12, TC-13, and TC-14 close the repair and keep the record on the link', async () => {
    const closed = await server()
      .patch(`/repairs/${tenantRepair.id}/status`)
      .set(auth())
      .send({ status: 'Closed', photo: photo('finished.jpg') })
      .expect(200);
    tenantRepair = closed.body as RepairBody;
    expect(tenantRepair.status).toBe('Closed');
    expect(tenantRepair.statusHistory).toHaveLength(3);
    expect(tenantRepair.statusHistory[2]).toMatchObject({
      status: 'Closed',
      at: NOW,
      actor: 'landlord',
      actorName: 'L',
      photo: { fileName: 'finished.jpg' },
    });
    expect(tenantRepair.openingPhoto.fileName).toBe('room.jpg');
    expect(tenantRepair.notes).toHaveLength(2);

    const again = await server()
      .get(`/units/${u1}`)
      .set(auth())
      .expect(200);
    const stored = again.body.repairs.find(
      (repair: RepairBody) => repair.id === tenantRepair.id,
    );
    expect(stored.openingPhoto.fileName).toBe('room.jpg');
    expect(stored.notes).toHaveLength(2);
    expect(stored.statusHistory.map((event: { status: string }) => event.status)).toEqual([
      'Open',
      'In progress',
      'Closed',
    ]);
    expect(stored.statusHistory[2].photo.fileName).toBe('finished.jpg');

    const onTheLink = await server()
      .get(`${tenantPath}/repairs/${tenantRepair.id}`)
      .expect(200);
    expect(onTheLink.body.status).toBe('Closed');
    expect(onTheLink.body.notes.map((note: { text: string }) => note.text)).toEqual([
      'The smell is stronger in the evening.',
      'Plumber is coming tomorrow morning.',
    ]);
  });

  it('TC-15 lets the landlord open a repair on a vacant unit and on U1', async () => {
    const onVacant = await server()
      .post(`/units/${vacant}/repairs`)
      .set(auth())
      .send({
        description: 'Hall ceiling has a damp patch.',
        photo: photo('vacant-hall.jpg'),
      })
      .expect(201);
    vacantRepair = onVacant.body as RepairBody;
    expect(vacantRepair.status).toBe('Open');
    expect(vacantRepair.unitId).toBe(vacant);
    expect(vacantRepair.openedBy).toBe('landlord');
    expect(vacantRepair.openedByName).toBe('L');
    await server().get(`/units/${vacant}/tenant-link`).set(auth()).expect(404);

    const onU1 = await server()
      .post(`/units/${u1}/repairs`)
      .set(auth())
      .send({
        description: 'Main door lock is stiff.',
        photo: photo('lock.jpg'),
      })
      .expect(201);
    landlordOpenRepair = onU1.body as RepairBody;
    expect(landlordOpenRepair.status).toBe('Open');
    expect(landlordOpenRepair.openedBy).toBe('landlord');
  });

  it('TC-16 filters to repairs that are still Open or In progress', async () => {
    const progressed = await server()
      .patch(`/repairs/${vacantRepair.id}/status`)
      .set(auth())
      .send({ status: 'In progress' })
      .expect(200);
    expect(progressed.body.status).toBe('In progress');

    const filtered = await server()
      .get('/repairs')
      .query({ openWork: 'true' })
      .set(auth())
      .expect(200);
    const ids = filtered.body.repairs.map((repair: RepairBody) => repair.id);
    expect(ids).toContain(landlordOpenRepair.id);
    expect(ids).toContain(vacantRepair.id);
    expect(ids).not.toContain(tenantRepair.id);
    expect(
      filtered.body.repairs.every((repair: RepairBody) =>
        ['Open', 'In progress'].includes(repair.status),
      ),
    ).toBe(true);

    const unit = await server().get(`/units/${u1}`).set(auth()).expect(200);
    expect(unit.body.repairs.map((repair: RepairBody) => repair.id)).toContain(
      tenantRepair.id,
    );
  });

  it('TC-20 and TC-27 open December with occupied units unpaid and the vacant unit absent', async () => {
    const month = await server().get('/rent').set(auth()).expect(200);
    expect(month.body.year).toBe(2026);
    expect(month.body.month).toBe(12);

    const u1Line = lineFor(month.body.lines, u1);
    expect(u1Line.amountDueRupees).toBe(15000);
    expect(u1Line.amountReceivedRupees).toBe(0);
    expect(u1Line.unpaid).toBe(true);
    expect(u1Line.period).toEqual({
      startsOn: '2026-12-01',
      endsOn: '2026-12-31',
    });

    const u2Line = lineFor(month.body.lines, u2);
    expect(u2Line.amountDueRupees).toBe(12000);
    expect(u2Line.amountReceivedRupees).toBe(0);

    expect(month.body.lines.map((line: RentLineBody) => line.unitId)).not.toContain(
      vacant,
    );

    const unpaid = await server()
      .get('/rent')
      .query({ unpaid: 'true' })
      .set(auth())
      .expect(200);
    expect(unpaid.body.lines.map((line: RentLineBody) => line.unitId).sort()).toEqual(
      [u1, u2].sort(),
    );

    const vacantLines = await server()
      .get(`/units/${vacant}/rent-lines`)
      .set(auth())
      .expect(200);
    expect(vacantLines.body.lines).toEqual([]);
    await server()
      .post(`/units/${vacant}/rent/2026/12/receipts`)
      .set(auth())
      .send({ amountRupees: 1000, date: '2026-12-04', method: 'cash' })
      .expect(400);
  });

  it('TC-21, TC-25, and TC-33 record a full UPI note and do not collect money', async () => {
    await server()
      .post(`/units/${u1}/rent/2026/12/receipts`)
      .set(auth())
      .send({
        amountRupees: 15000,
        date: '2026-12-04',
        method: 'UPI',
        pay: true,
      })
      .expect(400);

    const saved = await server()
      .post(`/units/${u1}/rent/2026/12/receipts`)
      .set(auth())
      .send({
        amountRupees: 15000,
        date: '2026-12-04',
        method: 'UPI',
        reference: '   ',
      })
      .expect(201);

    expect(saved.body.amountDueRupees).toBe(15000);
    expect(saved.body.amountReceivedRupees).toBe(15000);
    expect(saved.body.unpaid).toBe(false);
    expect(saved.body.receipts).toEqual([
      {
        id: expect.any(String),
        amountRupees: 15000,
        date: '2026-12-04',
        method: 'UPI',
        reference: null,
      },
    ]);
    expect(saved.body.paymentStatus).toBeUndefined();
    expect(saved.body.gateway).toBeUndefined();
    expect(JSON.stringify(saved.body)).not.toMatch(/invoice|gst|tds|charged/i);

    const unpaid = await server()
      .get('/rent')
      .query({ unpaid: 'true' })
      .set(auth())
      .expect(200);
    const unpaidIds = unpaid.body.lines.map((line: RentLineBody) => line.unitId);
    expect(unpaidIds).not.toContain(u1);
    expect(unpaidIds).toContain(u2);
  });

  it('TC-22, TC-24, TC-26, and TC-39 add partial receipts on one December line', async () => {
    const partial = await server()
      .post(`/units/${u2}/rent/2026/12/receipts`)
      .set(auth())
      .send({ amountRupees: 5000, date: '2026-12-02', method: 'cash' })
      .expect(201);
    expect(partial.body.amountDueRupees).toBe(12000);
    expect(partial.body.amountReceivedRupees).toBe(5000);
    expect(partial.body.unpaid).toBe(true);
    expect(partial.body.lateFee).toBeUndefined();
    expect(partial.body.deposit).toBeUndefined();

    const rest = await server()
      .post(`/units/${u2}/rent/2026/12/receipts`)
      .set(auth())
      .send({
        amountRupees: 7000,
        date: '2026-12-18',
        method: 'bank',
        reference: 'UTR123',
      })
      .expect(201);
    expect(rest.body.amountReceivedRupees).toBe(12000);
    expect(rest.body.unpaid).toBe(false);
    expect(rest.body.receipts).toHaveLength(2);
    expect(rest.body.receipts[0]).toMatchObject({
      amountRupees: 5000,
      date: '2026-12-02',
      method: 'cash',
      reference: null,
    });
    expect(rest.body.receipts[1]).toMatchObject({
      amountRupees: 7000,
      date: '2026-12-18',
      method: 'bank',
      reference: 'UTR123',
    });

    const month = await server()
      .get('/rent')
      .query({ year: 2026, month: 12 })
      .set(auth())
      .expect(200);
    const linesForU2 = month.body.lines.filter(
      (line: RentLineBody) => line.unitId === u2,
    );
    expect(linesForU2).toHaveLength(1);

    const unpaid = await server()
      .get('/rent')
      .query({ unpaid: 'true' })
      .set(auth())
      .expect(200);
    expect(unpaid.body.lines).toEqual([]);
  });

  it('TC-23, TC-26, and TC-28 keep months separate and do not carry an overpayment', async () => {
    const november = await server()
      .post(`/units/${u1}/rent/2026/11/receipts`)
      .set(auth())
      .send({ amountRupees: 1000, date: '2026-11-15', method: 'other' })
      .expect(201);
    expect(november.body.month).toBe(11);
    expect(november.body.period).toEqual({
      startsOn: '2026-11-01',
      endsOn: '2026-11-30',
    });
    expect(november.body.receipts[0].method).toBe('other');

    const history = await server()
      .get(`/units/${u1}/rent-lines`)
      .set(auth())
      .expect(200);
    expect(history.body.lines.map((line: RentLineBody) => line.month)).toEqual([
      11, 12,
    ]);
    const december = history.body.lines[1] as RentLineBody;
    expect(december.amountReceivedRupees).toBe(15000);
    expect(december.period.startsOn).toBe('2026-12-01');

    const created = await server()
      .post('/units')
      .set(auth())
      .send({
        label: 'D-1, Andheri',
        occupancy: 'occupied',
        tenancy: {
          tenantName: 'Anita Das',
          tenantPhone: '9855555555',
          monthlyRentRupees: 15000,
          dueDay: 1,
        },
      })
      .expect(201);

    const overpaid = await server()
      .post(`/units/${created.body.id}/rent/2026/12/receipts`)
      .set(auth())
      .send({ amountRupees: 16000, date: '2026-12-04', method: 'UPI' })
      .expect(201);
    expect(overpaid.body.amountReceivedRupees).toBe(16000);
    expect(overpaid.body.unpaid).toBe(false);

    const january = await server()
      .get('/rent')
      .query({ year: 2027, month: 1 })
      .set(auth())
      .expect(200);
    const next = lineFor(january.body.lines, created.body.id);
    expect(next.amountDueRupees).toBe(15000);
    expect(next.amountReceivedRupees).toBe(0);
    const u1January = lineFor(january.body.lines, u1);
    expect(u1January.amountReceivedRupees).toBe(0);
    await server().post('/refunds').set(auth()).expect(404);

    const decemberPortfolio = await server()
      .get('/rent')
      .query({ year: 2026, month: 12 })
      .set(auth())
      .expect(200);
    const storedMethods = new Set<string>([
      ...decemberPortfolio.body.lines.flatMap((line: RentLineBody) =>
        line.receipts.map((receipt) => receipt.method),
      ),
      november.body.receipts[0].method,
    ]);
    expect([...storedMethods].sort()).toEqual(['UPI', 'bank', 'cash', 'other'].sort());
  });

  it('TC-29 refuses rent changes from the tenant link', async () => {
    const before = await server()
      .get(`/units/${u1}/rent-lines`)
      .set(auth())
      .expect(200);
    await server()
      .post(`/units/${u1}/rent/2026/12/receipts`)
      .send({ amountRupees: 1, date: '2026-12-04', method: 'cash' })
      .expect(401);
    await server().post(`${tenantPath}/rent`).send({ amountRupees: 1 }).expect(404);
    const after = await server()
      .get(`/units/${u1}/rent-lines`)
      .set(auth())
      .expect(200);
    expect(after.body).toEqual(before.body);
    const inbox = await server().get(tenantPath).expect(200);
    expect(inbox.body).not.toHaveProperty('rentLines');
  });

  it('TC-31 and TC-32 keep the closed repair and the rent lines on the unit', async () => {
    const record = await server().get(`/units/${u1}`).set(auth()).expect(200);
    expect(record.body.tenancy.leaseEndDate).toBe('2027-11-30');
    expect(record.body.tenancy.dueDay).toBe(10);
    expect(record.body.tenancy.leaseDocument).toBeUndefined();

    const repair = record.body.repairs.find(
      (item: RepairBody) => item.id === tenantRepair.id,
    );
    expect(repair.openingPhoto.fileName).toBe('room.jpg');
    expect(repair.notes.length).toBeGreaterThan(0);
    expect(repair.statusHistory.every((event: { at: string; actorName: string }) =>
      event.at === NOW && event.actorName.length > 0,
    )).toBe(true);

    const december = record.body.rentLines.find(
      (line: RentLineBody) => line.year === 2026 && line.month === 12,
    );
    expect(december.amountDueRupees).toBe(15000);
    expect(december.amountReceivedRupees).toBe(15000);
    expect(december.receipts[0]).toMatchObject({
      date: '2026-12-04',
      method: 'UPI',
    });

    const repairs = await server().get('/repairs').set(auth()).expect(200);
    const rent = await server().get('/rent').set(auth()).expect(200);
    expect(Array.isArray(repairs.body.repairs)).toBe(true);
    expect(Array.isArray(rent.body.lines)).toBe(true);
  });

  it('TC-34 through TC-40 do not expose payment, tax, lease, or the other excluded workflows', async () => {
    const absent = [
      '/payments',
      '/payment-intents',
      '/upi-intents',
      '/payouts',
      '/bank-connections',
      '/invoices',
      '/gst',
      '/tds',
      '/tax-receipts',
      '/filings',
      '/leases',
      '/lease-documents',
      '/reminders',
      '/deposits',
      '/late-fees',
      '/exports',
      '/tally',
      '/staff',
      '/messages',
      '/whatsapp',
      '/sms',
      '/push',
      '/vendors',
      '/societies',
      '/certificates',
    ];
    for (const path of absent) {
      await server().get(path).set(auth()).expect(404);
      await server().post(path).set(auth()).send({}).expect(404);
    }

    const link = await server().get(`/units/${u1}/tenant-link`).set(auth()).expect(200);
    expect(link.body.path).toBe(tenantPath);
  });

  it('rejects a receipt dated outside its calendar month', async () => {
    await server()
      .post(`/units/${u2}/rent/2026/12/receipts`)
      .set(auth())
      .send({ amountRupees: 100, date: '2026-11-30', method: 'cash' })
      .expect(400);
  });

  it('does not let the U1 link open a repair on U2', async () => {
    const u2Repair = (await server().get('/repairs').set(auth())).body.repairs.find(
      (repair: RepairBody) => repair.unitId === u2,
    );
    await server()
      .post(`${tenantPath}/repairs/${u2Repair.id}/notes`)
      .send({ text: 'This is the wrong unit.' })
      .expect(404);
  });
});

function lineFor(lines: RentLineBody[], unitId: string): RentLineBody {
  const line = lines.find((item) => item.unitId === unitId);
  if (!line) {
    throw new Error(`Missing rent line for ${unitId}`);
  }
  return line;
}
