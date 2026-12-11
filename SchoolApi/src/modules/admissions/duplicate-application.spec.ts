import { isSameApplicant } from './duplicate-application';

const child = { firstName: 'Ayesha', lastName: 'Khan', dob: '2019-03-04' };
const guardians = [{ phone: '0300-0007701' }];

describe('isSameApplicant', () => {
  it('matches the same child and a guardian phone in another format', () => {
    expect(
      isSameApplicant(child, guardians, {
        child: { firstName: ' ayesha', lastName: 'KHAN', dob: '2019-03-04' },
        guardians: [{ phone: '+92 300 0007701' }],
      }),
    ).toBe(true);
  });

  it('keeps twins (another name) and other families (another phone) apart', () => {
    expect(
      isSameApplicant(child, guardians, {
        child: { ...child, firstName: 'Fatima' },
        guardians,
      }),
    ).toBe(false);
    expect(
      isSameApplicant(child, guardians, {
        child,
        guardians: [{ phone: '03211234567' }],
      }),
    ).toBe(false);
  });

  it('needs the same date of birth', () => {
    expect(
      isSameApplicant(child, guardians, {
        child: { ...child, dob: '2019-03-05' },
        guardians,
      }),
    ).toBe(false);
  });
});
