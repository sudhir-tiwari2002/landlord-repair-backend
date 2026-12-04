import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export type AuthLandlord = {
  id: string;
  email: string;
};

export const CurrentLandlord = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthLandlord => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthLandlord }>();
    return request.user;
  },
);
