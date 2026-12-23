import { ConflictError, NotFoundError } from '#lib/errors.ts';
import type {
  ActivationChange,
  ActivationRepositoryContract,
} from '#repositories/activation.repository.ts';
import { Service } from '#services/service.ts';

export class ActivationService extends Service {
  constructor(private readonly repository: ActivationRepositoryContract) {
    super();
  }

  async set(input: ActivationChange) {
    const result = await this.repository.change(input);
    switch (result) {
      case 'accepted':
        return { activation: input.activation };
      case 'missing':
        throw new NotFoundError('App not found.');
      case 'deleting':
        throw new ConflictError('Cannot change activation while the app is being deleted.');
      case 'manual':
        throw new ConflictError('This app has an operator-managed always-on grant.');
      case 'full':
        throw new ConflictError('No always-on slots available on this plan.');
      default:
        return result satisfies never;
    }
  }
}
