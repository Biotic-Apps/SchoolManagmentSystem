import type { AuditService } from '../../core/audit/audit.service';
import type { AuthUser } from '../../core/common/types/auth-user';
import type { FileRefService } from '../../core/files/file-ref.service';
import type { Scope } from '../../core/rbac/scope/scope';
import type { DocumentMapper } from './document.mapper';
import type { DocumentOwnerRegistry } from './document-owner.registry';
import type { DocumentsRepository } from './documents.repository';
import { DocumentsService } from './documents.service';

function setup(status: string, permissions: string[] = ['students.edit']) {
  const repository = {
    findById: jest.fn().mockResolvedValue({
      id: 'doc',
      ownerType: 'STUDENT',
      ownerId: 'student',
      docType: 'B_FORM',
      fileId: 'file',
      status,
      note: null,
    }),
    delete: jest.fn(),
  };
  const resolve = jest
    .fn()
    .mockResolvedValue({ schoolId: 'school', branchId: 'branch' });
  const owners = { get: () => ({ module: 'students', resolve }) };
  const audit = { stage: jest.fn() };
  const service = new DocumentsService(
    repository as unknown as DocumentsRepository,
    owners as unknown as DocumentOwnerRegistry,
    {} as FileRefService,
    {} as DocumentMapper,
    audit as unknown as AuditService,
  );
  const user = {
    id: 'u',
    permissions: new Set(permissions),
  } as unknown as AuthUser;
  return { service, repository, resolve, audit, user };
}

const scope = {} as Scope;

describe('DocumentsService.remove', () => {
  it('deletes a wrong upload and audits what it was', async () => {
    const { service, repository, resolve, audit, user } = setup('UPLOADED');
    await service.remove(user, scope, 'doc');
    expect(resolve).toHaveBeenCalledWith(scope, 'student', 'edit');
    expect(repository.delete).toHaveBeenCalledWith('doc');
    expect(audit.stage).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'document.delete', entityId: 'doc' }),
    );
  });

  it('keeps a verified document', async () => {
    const { service, repository, user } = setup('VERIFIED');
    await expect(service.remove(user, scope, 'doc')).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it('needs the owner module edit permission', async () => {
    const { service, repository, user } = setup('REJECTED', []);
    await expect(service.remove(user, scope, 'doc')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(repository.delete).not.toHaveBeenCalled();
  });
});
