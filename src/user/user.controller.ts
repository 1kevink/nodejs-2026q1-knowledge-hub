import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiQuery } from '@nestjs/swagger';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UuidValidationPipe } from '../common/pipes/uuid-validation.pipe';
import { applyListQuery } from '../common/query-params';

@ApiTags('User')
@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'sortBy', required: false })
  @ApiQuery({ name: 'order', required: false, enum: ['asc', 'desc'] })
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sortBy') sortBy?: string,
    @Query('order') order?: string,
  ) {
    const items = await this.userService.findAll();
    return applyListQuery(items, { page, limit, sortBy, order });
  }

  @Get(':id')
  findById(@Param('id', UuidValidationPipe) id: string) {
    return this.userService.findById(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateUserDto) {
    return this.userService.create(dto);
  }

  @Put(':id')
  update(
    @Param('id', UuidValidationPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    const hasDefinedValue = Object.values(dto ?? {}).some(
      (value) => value !== undefined,
    );
    if (!hasDefinedValue) {
      throw new BadRequestException('Request body should not be empty');
    }

    if (dto.oldPassword && dto.newPassword) {
      return this.userService.updatePassword(id, {
        oldPassword: dto.oldPassword,
        newPassword: dto.newPassword,
      });
    }
    return this.userService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(@Param('id', UuidValidationPipe) id: string) {
    return this.userService.delete(id);
  }
}
