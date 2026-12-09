import type { PrismaService } from '../../../core/prisma/prisma.service';
import type { SchoolLogoReader } from '../../guardians/login-slips/school-logo.reader';
import type { SkillCardReader } from '../skills/skill-card.reader';
import type { StandingsReader } from '../results/standings.reader';
import { ReportCardLoader } from './report-card.loader';

type Resolver = {
  resolveTemplate(
    templateId: string | undefined,
    branchId: string,
    schoolId: string,
  ): Promise<unknown>;
};

function setup(found: unknown) {
  const findFirst = jest.fn().mockResolvedValue(found);
  const loader = new ReportCardLoader(
    { reportCardTemplate: { findFirst } } as unknown as PrismaService,
    {} as StandingsReader,
    {} as SkillCardReader,
    {} as SchoolLogoReader,
  );
  return { resolver: loader as unknown as Resolver, findFirst };
}

describe('ReportCardLoader explicit template (audit S17)', () => {
  it("looks the template up within the card's school and branch", async () => {
    const { resolver, findFirst } = setup({ id: 't1' });
    await expect(resolver.resolveTemplate('t1', 'b1', 's1')).resolves.toEqual({
      id: 't1',
    });
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        id: 't1',
        schoolId: 's1',
        OR: [{ branchId: null }, { branchId: 'b1' }],
      },
    });
  });

  it("refuses another school's template", async () => {
    const { resolver } = setup(null);
    await expect(
      resolver.resolveTemplate('foreign', 'b1', 's1'),
    ).rejects.toThrow('Report card template');
  });
});
