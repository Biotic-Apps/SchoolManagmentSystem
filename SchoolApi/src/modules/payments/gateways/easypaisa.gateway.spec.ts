import * as crypto from 'crypto';
import { EasypaisaGateway } from './easypaisa.gateway';

const KEY = 'test-hash-key';

function sign(body: Record<string, string>): string {
  return crypto
    .createHmac('sha256', KEY)
    .update(
      [body.amount, body.orderRefNum, body.responseCode, body.storeId].join(
        '&',
      ),
    )
    .digest('hex')
    .toUpperCase();
}

describe('EasypaisaGateway.verifyCallback (audit C3)', () => {
  const gateway = new EasypaisaGateway({} as never);
  const base = {
    amount: '5000.00',
    orderRefNum: 'INV-abc-1',
    responseCode: '0000',
    storeId: 'S1',
    customField1: 'inv1',
    transactionId: 'T1',
  };

  beforeAll(() => {
    process.env.EASYPAISA_STORE_ID = 'S1';
    process.env.EASYPAISA_HASH_KEY = KEY;
  });
  afterAll(() => {
    delete process.env.EASYPAISA_STORE_ID;
    delete process.env.EASYPAISA_HASH_KEY;
  });

  const verify = (body: Record<string, string>) =>
    gateway.verifyCallback({ headers: {}, query: {}, body });

  it('rejects an unsigned callback', async () => {
    await expect(verify(base)).resolves.toBeNull();
  });

  it('rejects a wrong signature', async () => {
    await expect(verify({ ...base, hashResp: 'BAD' })).resolves.toBeNull();
  });

  it('accepts a signed callback and keys it by the signed order reference', async () => {
    const result = await verify({ ...base, hashResp: sign(base) });
    expect(result).toMatchObject({
      amountMinor: 500000n,
      orderRef: 'INV-abc-1',
      reference: 'INV-abc-1',
    });
  });
});
