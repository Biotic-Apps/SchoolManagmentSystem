import type { JobProcessorRegistry } from '../../jobs/job-processor.registry';
import type { ChannelRegistry } from '../channels/channel-registry';
import type { ChannelSwitches } from '../channel-switches';
import type { NotificationsRepository } from '../notifications.repository';
import type { RecipientSwitches } from './recipient-switches';
import { SendNotificationProcessor } from './send-notification.processor';

const ALL_ON: ChannelSwitches = {
  EMAIL: true,
  SMS: true,
  PUSH: true,
  WHATSAPP: true,
  IN_APP: true,
};

const recipient = (id: string) => ({
  id,
  email: null,
  phone: '+923001234567',
  devices: [],
});

const created = (userId: string) => ({
  id: `n-${userId}`,
  userId,
  deliveries: [
    { id: `d-${userId}-app`, channel: 'IN_APP', status: 'SENT' },
    { id: `d-${userId}-sms`, channel: 'SMS', status: 'PENDING' },
  ],
});

function setup(existing: Map<string, unknown>) {
  const repository = {
    recipients: jest.fn().mockResolvedValue([recipient('u1'), recipient('u2')]),
    pushMuted: jest.fn().mockResolvedValue(new Set()),
    byDedupeKeys: jest.fn().mockResolvedValue(existing),
    createWithDeliveries: jest
      .fn()
      .mockImplementation((userId: string) => Promise.resolve(created(userId))),
    markDelivery: jest.fn().mockResolvedValue(undefined),
  };
  const sms = { send: jest.fn().mockResolvedValue(undefined) };
  const switches = {
    forUsers: jest.fn().mockResolvedValue(
      new Map([
        ['u1', ALL_ON],
        ['u2', ALL_ON],
      ]),
    ),
  };
  const processor = new SendNotificationProcessor(
    {} as JobProcessorRegistry,
    repository as unknown as NotificationsRepository,
    { get: () => sms } as unknown as ChannelRegistry,
    switches as unknown as RecipientSwitches,
  );
  return { processor, repository, sms };
}

const input = {
  userIds: ['u1', 'u2'],
  category: 'RESULT',
  title: 'Results published',
  body: 'Term 1',
  channels: ['SMS' as const],
  dedupeKey: 'job-1',
};

describe('SendNotificationProcessor (retry safety, audit #3)', () => {
  it('stores each row with its "<job key>:<user>" dedupe key', async () => {
    const { processor, repository, sms } = setup(new Map());
    await processor.process(input);
    expect(repository.byDedupeKeys).toHaveBeenCalledWith([
      'job-1:u1',
      'job-1:u2',
    ]);
    expect(repository.createWithDeliveries).toHaveBeenCalledWith(
      'u1',
      input,
      ['SMS'],
      true,
      'job-1:u1',
    );
    expect(sms.send).toHaveBeenCalledTimes(2);
  });

  it('on retry does not re-create or re-send to a recipient already reached', async () => {
    const reached = created('u1');
    reached.deliveries[1].status = 'SENT';
    const { processor, repository, sms } = setup(
      new Map([['job-1:u1', reached]]),
    );
    await processor.process(input);
    expect(repository.createWithDeliveries).toHaveBeenCalledTimes(1);
    expect(repository.createWithDeliveries).toHaveBeenCalledWith(
      'u2',
      input,
      ['SMS'],
      true,
      'job-1:u2',
    );
    expect(sms.send).toHaveBeenCalledTimes(1);
    expect(sms.send).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u2' }),
    );
  });

  it('on retry still sends a delivery the failed try created but never attempted', async () => {
    const { processor, repository, sms } = setup(
      new Map([['job-1:u1', created('u1')]]),
    );
    await processor.process(input);
    expect(repository.createWithDeliveries).toHaveBeenCalledTimes(1);
    expect(sms.send).toHaveBeenCalledTimes(2);
  });
});
