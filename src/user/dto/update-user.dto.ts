import { IsEnum, IsOptional, IsString } from 'class-validator';
import { UserRole } from '../../common/enums';

export class UpdateUserDto {
  @IsString()
  @IsOptional()
  oldPassword?: string;

  @IsString()
  @IsOptional()
  newPassword?: string;

  @IsEnum(UserRole)
  @IsOptional()
  role?: UserRole;
}
