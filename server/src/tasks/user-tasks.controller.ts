import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  UsePipes,
  ValidationPipe,
  BadRequestException,
} from '@nestjs/common';
import { ValidationError } from 'class-validator';
import { CreateUserTaskDto, UserTasksService } from './user-tasks.service';
import {
  RestoreUserTaskDto,
  UpdateUserTaskDto,
} from './user-task.dto';
import { FirebaseAuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthenticatedUser } from '../auth/firebase-admin.service';

function collectValidationMessages(errors: ValidationError[]): string[] {
  return errors.flatMap((error) => [
    ...Object.values(error.constraints ?? {}),
    ...collectValidationMessages(error.children ?? []),
  ]);
}

const taskValidationExceptionFactory = (errors: ValidationError[]) =>
  new BadRequestException({
    statusCode: 400,
    code: 'VALIDATION_FAILED',
    message: collectValidationMessages(errors),
  });

const userTaskValidationPipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
  exceptionFactory: taskValidationExceptionFactory,
});

@Controller('api/user/tasks')
@UseGuards(FirebaseAuthGuard)
export class UserTasksController {
  constructor(private readonly userTasksService: UserTasksService) {}

  @Get()
  async getUserTasks(@CurrentUser() user: AuthenticatedUser) {
    return this.userTasksService.getUserTasks(user);
  }

  @Get('deleted')
  async getPendingDeletions(@CurrentUser() user: AuthenticatedUser) {
    return this.userTasksService.getPendingDeletions(user);
  }

  @Post()
  async createUserTask(
    @Body() dto: CreateUserTaskDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.userTasksService.createUserTask(dto, user);
  }

  @Patch(':id')
  @UsePipes(userTaskValidationPipe)
  async updateUserTask(
    @Param('id') id: string,
    @Body() dto: UpdateUserTaskDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.userTasksService.updateUserTask(id, dto, user);
  }

  @Delete(':id')
  async deleteUserTask(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.userTasksService.deleteUserTask(id, user);
  }

  @Post(':id/restore')
  @UsePipes(userTaskValidationPipe)
  async restoreUserTask(
    @Param('id') id: string,
    @Body() dto: RestoreUserTaskDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.userTasksService.restoreUserTask(id, dto, user);
  }
}
