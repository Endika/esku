import { InMemoryCustomSignRepository } from '@infrastructure/persistence/InMemoryCustomSignRepository';
import { expect, it } from 'vitest';
import { ManageCustomSignsUseCase } from '../../../src/application/use-cases/ManageCustomSignsUseCase';

it('lists the taught signs and deletes one by id', async () => {
  const repository = new InMemoryCustomSignRepository();
  const sign = (id: string) => ({ id, text: id, prototypes: [], createdAtMs: 1 });
  await repository.save(sign('a'));
  await repository.save(sign('b'));
  const manage = new ManageCustomSignsUseCase(repository);

  await manage.delete('a');

  expect((await manage.list()).map((s) => s.id)).toEqual(['b']);
});
