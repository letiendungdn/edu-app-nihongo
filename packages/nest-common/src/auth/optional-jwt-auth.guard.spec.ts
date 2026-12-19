import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

describe('OptionalJwtAuthGuard', () => {
  it('không có Bearer token thì xem như khách', () => {
    const guard = new OptionalJwtAuthGuard();
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: {},
        }),
      }),
    } as unknown as ExecutionContext;

    expect(guard.canActivate(context)).toBe(true);
  });

  it('Bearer token hết hạn hoặc sai thì trả 401 thay vì xem là khách', () => {
    const guard = new OptionalJwtAuthGuard();

    expect(() => guard.handleRequest(new Error('jwt expired'), null)).toThrow(
      UnauthorizedException,
    );
  });

  it('giữ user hợp lệ', () => {
    const guard = new OptionalJwtAuthGuard();
    const user = { id: 1, role: 'PRO' };

    expect(guard.handleRequest(null, user)).toBe(user);
  });
});
